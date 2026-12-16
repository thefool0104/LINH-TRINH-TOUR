/* ==========================================================================
   sync.js — Optional Supabase Cloud Sync (Auth + RLS + Storage photos)
   Zero external SDKs; uses standard fetch() over HTTPS with token refresh,
   offline resilience, per-record updatedAt merge, and deletion tombstones.
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});
  const CFG_KEY = "nhat_ky_hdv_supabase_cfg_v1";
  const SESSION_KEY = "nhat_ky_hdv_supabase_session_v1";
  const UPLOADED_PHOTOS_KEY = "nhat_ky_hdv_uploaded_photos_v1";
  const TABLE = "hdv_sync_state";
  const BUCKET = "hdv-photos";

  let status = {
    state: "idle", // idle | syncing | synced | error | offline
    lastSyncAt: "",
    message: "",
    pendingPhotos: 0
  };
  let statusListeners = [];
  let autoSyncTimer = null;
  let inFlight = false;

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        url: String(parsed.url || "").trim().replace(/\/+$/, ""),
        anonKey: String(parsed.anonKey || "").trim(),
        email: String(parsed.email || "").trim(),
        autoSync: parsed.autoSync !== false
      };
    } catch (_) {
      return { url: "", anonKey: "", email: "", autoSync: true };
    }
  }

  function saveConfig(cfg) {
    const clean = {
      url: String(cfg.url || "").trim().replace(/\/+$/, ""),
      anonKey: String(cfg.anonKey || "").trim(),
      email: String(cfg.email || "").trim(),
      autoSync: cfg.autoSync !== false
    };
    try { localStorage.setItem(CFG_KEY, JSON.stringify(clean)); } catch (_) {}
    emitStatus();
    return clean;
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveSession(session) {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    emitStatus();
  }

  function loadUploadedSet() {
    try {
      const raw = localStorage.getItem(UPLOADED_PHOTOS_KEY);
      return new Set(raw ? JSON.parse(raw) : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveUploadedSet(set) {
    try { localStorage.setItem(UPLOADED_PHOTOS_KEY, JSON.stringify(Array.from(set))); } catch (_) {}
  }

  function clearUploadedSet() {
    try { localStorage.removeItem(UPLOADED_PHOTOS_KEY); } catch (_) {}
  }

  function markPhotoDirty(photoId) {
    if (!photoId) return;
    const set = loadUploadedSet();
    if (set.delete(photoId)) saveUploadedSet(set);
    scheduleAutoSync();
  }

  function isConfigured() {
    const c = loadConfig();
    return Boolean(c.url && c.anonKey && /^https?:\/\//i.test(c.url));
  }

  function isSignedIn() {
    const s = loadSession();
    return Boolean(isConfigured() && s && s.access_token && s.user && s.user.id);
  }

  function getStatus() {
    return Object.assign({}, status, {
      configured: isConfigured(),
      signedIn: isSignedIn(),
      online: navigator.onLine !== false
    });
  }

  function setStatus(patch) {
    status = Object.assign({}, status, patch);
    emitStatus();
  }

  function onStatus(fn) {
    statusListeners.push(fn);
  }

  function emitStatus() {
    const snap = getStatus();
    for (const fn of statusListeners) {
      try { fn(snap); } catch (_) {}
    }
  }

  function encodeQuickCode() {
    const c = loadConfig();
    if (!c.url || !c.anonKey) return "";
    const json = JSON.stringify({ url: c.url, anonKey: c.anonKey, email: c.email || "" });
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return "NKSYNC:" + btoa(bin);
  }

  function decodeQuickCode(raw) {
    const str = String(raw || "").trim();
    if (!str.startsWith("NKSYNC:")) return null;
    try {
      const bin = atob(str.slice(7).trim());
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      if (!obj || !obj.url || !obj.anonKey) return null;
      return {
        url: String(obj.url).trim().replace(/\/+$/, ""),
        anonKey: String(obj.anonKey).trim(),
        email: String(obj.email || "").trim()
      };
    } catch (_) {
      return null;
    }
  }

  async function apiJson(path, opts) {
    const cfg = loadConfig();
    if (!cfg.url || !cfg.anonKey) throw new Error("Chưa nhập Project URL hoặc Anon Key.");
    const headers = Object.assign({
      apikey: cfg.anonKey,
      "Content-Type": "application/json"
    }, (opts && opts.headers) || {});
    const res = await fetch(cfg.url + path, Object.assign({}, opts, { headers }));
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    if (!res.ok) {
      const msg = (data && (data.msg || data.error_description || data.message || data.error)) || `HTTP ${res.status}`;
      const err = new Error(String(msg));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function normalizeSession(raw) {
    if (!raw || !raw.access_token || !raw.user) return null;
    const expiresIn = Number(raw.expires_in) || 3600;
    return {
      access_token: raw.access_token,
      refresh_token: raw.refresh_token || "",
      expires_at: raw.expires_at ? (Number(raw.expires_at) > 1e12 ? Number(raw.expires_at) : Number(raw.expires_at) * 1000) : (Date.now() + expiresIn * 1000),
      user: {
        id: raw.user.id,
        email: raw.user.email || ""
      }
    };
  }

  async function signUp(email, password) {
    const data = await apiJson("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password })
    });
    const cfg = loadConfig();
    cfg.email = email.trim();
    saveConfig(cfg);
    if (data && data.access_token && data.user) {
      saveSession(normalizeSession(data));
      return { needsConfirm: false };
    }
    return { needsConfirm: true };
  }

  async function signIn(email, password) {
    const data = await apiJson("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim(), password })
    });
    const sess = normalizeSession(data);
    if (!sess) throw new Error("Đăng nhập thất bại (không nhận được phiên).");
    const cfg = loadConfig();
    cfg.email = email.trim();
    saveConfig(cfg);
    saveSession(sess);
    return sess;
  }

  async function signOut() {
    const sess = loadSession();
    if (sess && sess.access_token && isConfigured()) {
      try {
        await apiJson("/auth/v1/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${sess.access_token}` }
        });
      } catch (_) {}
    }
    clearTimeout(autoSyncTimer);
    saveSession(null);
    setStatus({ state: "idle", message: "Đã đăng xuất đồng bộ." });
  }

  async function getValidSession() {
    const sess = loadSession();
    if (!sess || !sess.access_token) return null;
    if (sess.expires_at && Date.now() < sess.expires_at - 60000) {
      return sess;
    }
    if (!sess.refresh_token) return sess;
    try {
      const data = await apiJson("/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        body: JSON.stringify({ refresh_token: sess.refresh_token })
      });
      const next = normalizeSession(data);
      if (next) {
        saveSession(next);
        return next;
      }
    } catch (err) {
      if (err.status === 400 || err.status === 401) {
        saveSession(null);
        setStatus({ state: "error", message: "Phiên đăng nhập hết hạn, vui lòng đăng nhập lại." });
        return null;
      }
    }
    return sess;
  }

  /* ---------- Per-Record Merge with Deletion Tombstones ---------- */
  function ensureDeleted(s) {
    const d = (s && s.deletedIds) || {};
    return {
      tours: Array.isArray(d.tours) ? d.tours : [],
      places: Array.isArray(d.places) ? d.places : [],
      contacts: Array.isArray(d.contacts) ? d.contacts : []
    };
  }

  function mergeById(localArr, remoteArr, deletedSet) {
    const map = new Map();
    const put = (item) => {
      if (!item || !item.id || deletedSet.has(item.id)) return;
      const prev = map.get(item.id);
      if (!prev) {
        map.set(item.id, NK.h.cloneDeep(item));
      } else {
        const pt = String(prev.updatedAt || prev.createdAt || "");
        const it = String(item.updatedAt || item.createdAt || "");
        if (it >= pt) {
          map.set(item.id, NK.h.cloneDeep(item));
        }
      }
    };
    (remoteArr || []).forEach(put);
    (localArr || []).forEach(put);
    return Array.from(map.values()).sort((a, b) =>
      String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""))
    );
  }

  function mergeStates(local, remote) {
    if (!remote || typeof remote !== "object") return NK.h.cloneDeep(local);
    if (!local || typeof local !== "object") return NK.h.cloneDeep(remote);

    const ld = ensureDeleted(local);
    const rd = ensureDeleted(remote);
    const mergeTsMap = (a, b) => {
      const out = Object.assign({}, a || {});
      Object.entries(b || {}).forEach(([k, v]) => {
        if (v && (!out[k] || String(v) > String(out[k]))) out[k] = String(v);
      });
      return out;
    };
    const deletedAt = mergeTsMap(remote.deletedAt, local.deletedAt);
    const restoredAt = mergeTsMap(remote.restoredAt, local.restoredAt);
    const buildDelSet = (la, ra) => {
      const s = new Set([...la, ...ra]);
      for (const id of Array.from(s)) {
        const rt = restoredAt[id] || "";
        const dt = deletedAt[id] || "";
        if (rt && rt > dt) s.delete(id);
      }
      return s;
    };
    const delTours = buildDelSet(ld.tours, rd.tours);
    const delPlaces = buildDelSet(ld.places, rd.places);
    const delContacts = buildDelSet(ld.contacts, rd.contacts);

    const tours = mergeById(local.tours, remote.tours, delTours);
    const places = mergeById(local.places, remote.places, delPlaces);
    const trustedContacts = mergeById(local.trustedContacts, remote.trustedContacts, delContacts);

    const nowIso = new Date().toISOString();
    const liveIds = new Set([...tours.map((x) => x.id), ...places.map((x) => x.id)]);
    const trashMap = new Map();
    [...(remote.trash || []), ...(local.trash || [])].forEach((item) => {
      if (!item || !item.id || liveIds.has(item.id)) return;
      if (item.expiresAt && item.expiresAt <= nowIso) return;
      const prev = trashMap.get(item.id);
      if (!prev || String(item.deletedAt || "") >= String(prev.deletedAt || "")) {
        trashMap.set(item.id, NK.h.cloneDeep(item));
      }
    });
    const trash = Array.from(trashMap.values()).sort((a, b) =>
      String(b.deletedAt || "").localeCompare(String(a.deletedAt || ""))
    ).slice(0, 60);

    // Checklist template: merge or prefer newer explicit templateUpdatedAt
    let checklistTemplate;
    const lt = String(local.templateUpdatedAt || "");
    const rt = String(remote.templateUpdatedAt || "");
    if (lt && rt && lt !== rt) {
      checklistTemplate = NK.h.cloneDeep(lt > rt ? local.checklistTemplate : remote.checklistTemplate);
    } else if (lt && !rt) {
      checklistTemplate = NK.h.cloneDeep(local.checklistTemplate);
    } else if (rt && !lt) {
      checklistTemplate = NK.h.cloneDeep(remote.checklistTemplate);
    } else {
      checklistTemplate = { pre: [], during: [], post: [] };
      ["pre", "during", "post"].forEach((k) => {
        checklistTemplate[k] = NK.db.mergeChecklistItems(
          (remote.checklistTemplate && remote.checklistTemplate[k]) || [],
          (local.checklistTemplate && local.checklistTemplate[k]) || []
        );
      });
    }

    let activeTourId = local.activeTourId;
    if (!tours.some((t) => t.id === activeTourId)) {
      activeTourId = tours.some((t) => t.id === remote.activeTourId)
        ? remote.activeTourId
        : (tours[0] ? tours[0].id : null);
    }

    return {
      version: Math.max(Number(local.version) || 1, Number(remote.version) || 1),
      checklistSeedV2: Boolean(local.checklistSeedV2 || remote.checklistSeedV2),
      activeTourId,
      theme: local.theme || remote.theme || "light",
      largeText: Boolean(local.largeText !== undefined ? local.largeText : remote.largeText),
      lastBackupAt: String(local.lastBackupAt || "") >= String(remote.lastBackupAt || "") ? (local.lastBackupAt || "") : (remote.lastBackupAt || ""),
      vipGuests: mergeById(local.vipGuests || [], remote.vipGuests || [], new Set()),
      souvenirPrices: mergeById(local.souvenirPrices || [], remote.souvenirPrices || [], new Set()),
      templateUpdatedAt: lt >= rt ? lt : rt,
      checklistTemplate,
      customRates: Object.assign({}, (remote && remote.customRates) || {}, (local && local.customRates) || {}),
      tours,
      places,
      trustedContacts,
      trash,
      deletedAt,
      restoredAt,
      deletedIds: {
        tours: Array.from(delTours).slice(-200),
        places: Array.from(delPlaces).slice(-300),
        contacts: Array.from(delContacts).slice(-200)
      },
      syncedAt: new Date().toISOString()
    };
  }

  /* ---------- Photo Binary Conversion & Storage Sync ---------- */
  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl).split(",");
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
    const bin = atob(parts[1] || "");
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(new Error("Không đọc được ảnh từ đám mây."));
      r.readAsDataURL(blob);
    });
  }

  function sanitizePhotoId(id) {
    return String(id || "").replace(/[^a-zA-Z0-9_-]/g, "");
  }

  async function uploadPhoto(sess, cfg, photoId, dataUrl) {
    const safeId = sanitizePhotoId(photoId);
    if (!safeId) return;
    const blob = dataUrlToBlob(dataUrl);
    const path = `/storage/v1/object/${BUCKET}/${encodeURIComponent(sess.user.id)}/${encodeURIComponent(safeId)}.jpg`;
    const res = await fetch(cfg.url + path, {
      method: "POST",
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${sess.access_token}`,
        "Content-Type": blob.type || "image/jpeg",
        "x-upsert": "true"
      },
      body: blob
    });
    if (!res.ok) {
      throw new Error(`Lỗi tải ảnh ${safeId} (HTTP ${res.status})`);
    }
  }

  async function downloadPhoto(sess, cfg, photoId) {
    const safeId = sanitizePhotoId(photoId);
    if (!safeId) return null;
    const path = `/storage/v1/object/${BUCKET}/${encodeURIComponent(sess.user.id)}/${encodeURIComponent(safeId)}.jpg`;
    const res = await fetch(cfg.url + path, {
      method: "GET",
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${sess.access_token}`
      }
    });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    const blob = await res.blob();
    return blobToDataUrl(blob);
  }

  async function syncPhotos(sess, cfg, appState) {
    const allIds = NK.store.collectAllPhotoIds(appState);
    if (!allIds.length) return { uploaded: 0, downloaded: 0 };
    const uploadedSet = loadUploadedSet();
    let uploaded = 0;
    let downloaded = 0;

    for (const id of allIds) {
      const localData = await NK.db.getPhoto(id);
      if (localData) {
        if (!uploadedSet.has(id)) {
          try {
            await uploadPhoto(sess, cfg, id, localData);
            uploadedSet.add(id);
            uploaded++;
          } catch (_) {
            // Keep unuploaded to retry next sync
          }
        }
      } else {
        try {
          const remoteData = await downloadPhoto(sess, cfg, id);
          if (remoteData) {
            await NK.db.savePhoto(id, remoteData);
            uploadedSet.add(id);
            downloaded++;
          }
        } catch (_) {}
      }
    }
    saveUploadedSet(uploadedSet);
    return { uploaded, downloaded };
  }

  /* ---------- Main Sync Operations ---------- */
  async function fetchRemoteRow(sess) {
    const rows = await apiJson(
      `/rest/v1/${TABLE}?user_id=eq.${encodeURIComponent(sess.user.id)}&select=state,updated_at`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${sess.access_token}` }
      }
    );
    return Array.isArray(rows) && rows[0] ? rows[0] : null;
  }

  async function upsertRemoteRow(sess, stateObj) {
    await apiJson(`/rest/v1/${TABLE}?on_conflict=user_id`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sess.access_token}`,
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify({
        user_id: sess.user.id,
        state: stateObj,
        updated_at: new Date().toISOString()
      })
    });
  }

  /**
   * mode: "merge" (default) | "push" (overwrite remote) | "pull" (overwrite local)
   */
  async function syncNow(mode, silent) {
    const m = mode || "merge";
    if (!isSignedIn()) {
      if (!silent) NK.h.toast("Chưa đăng nhập đồng bộ đám mây.");
      return { ok: false };
    }
    if (navigator.onLine === false) {
      setStatus({ state: "offline", message: "Đang offline — sẽ tự đồng bộ khi có mạng." });
      if (!silent) NK.h.toast("Đang không có mạng. Dữ liệu vẫn được lưu an toàn trên máy.");
      return { ok: false };
    }
    if (inFlight) return { ok: false };
    inFlight = true;
    setStatus({ state: "syncing", message: "Đang đồng bộ..." });

    try {
      const sess = await getValidSession();
      if (!sess) {
        inFlight = false;
        return { ok: false };
      }
      const cfg = loadConfig();
      const local = NK.store.getState();
      let finalState = local;

      if (m === "push") {
        clearUploadedSet();
        await syncPhotos(sess, cfg, local);
        await upsertRemoteRow(sess, local);
        finalState = local;
      } else if (m === "pull") {
        const remoteRow = await fetchRemoteRow(sess);
        if (!remoteRow || !remoteRow.state) {
          throw new Error("Trên đám mây chưa có dữ liệu nào.");
        }
        finalState = remoteRow.state;
        NK.db.migrateStateIfNeeded(finalState);
        NK.store.setState(finalState, true);
        await NK.db.saveState(finalState);
        await syncPhotos(sess, cfg, finalState);
        NK.db.hydratePhotoElements(document);
      } else {
        const remoteRow = await fetchRemoteRow(sess);
        if (remoteRow && remoteRow.state) {
          // If local is still pristine untouched sample state, prefer remote directly!
          if (local && local.isSample && (remoteRow.state.tours || []).length > 0 && !remoteRow.state.isSample) {
            finalState = remoteRow.state;
          } else {
            finalState = mergeStates(local, remoteRow.state);
          }
          NK.db.migrateStateIfNeeded(finalState);
          const beforeStr = JSON.stringify(local);
          const afterStr = JSON.stringify(finalState);
          if (beforeStr !== afterStr) {
            NK.store.setState(finalState, true);
            await NK.db.saveState(finalState);
          }
        }
        await upsertRemoteRow(sess, finalState);
        const phRes = await syncPhotos(sess, cfg, finalState);
        if (phRes.downloaded > 0) {
          NK.db.hydratePhotoElements(document);
        }
      }

      const nowIso = new Date().toISOString();
      pendingChanges = 0;
      setStatus({ state: "synced", lastSyncAt: nowIso, pendingChanges: 0, message: `Đã đồng bộ lúc ${NK.h.fmtDateTime(nowIso)}` });
      if (!silent) {
        NK.h.toast(m === "push" ? "Đã đẩy toàn bộ dữ liệu lên đám mây."
          : m === "pull" ? "Đã tải toàn bộ dữ liệu từ đám mây về máy."
          : "Đồng bộ đám mây thành công!");
      }
      inFlight = false;
      return { ok: true };
    } catch (err) {
      const msg = err && err.message ? err.message : "Lỗi đồng bộ.";
      setStatus({ state: "error", message: msg });
      if (!silent) NK.h.toast("Đồng bộ lỗi: " + msg, 4500);
      inFlight = false;
      return { ok: false, error: msg };
    }
  }

  let pendingChanges = 0;

  function scheduleAutoSync() {
    if (!isSignedIn()) return;
    pendingChanges++;
    setStatus({ pendingChanges });
    const cfg = loadConfig();
    if (!cfg.autoSync) return;
    clearTimeout(autoSyncTimer);
    autoSyncTimer = setTimeout(() => {
      if (navigator.onLine !== false) syncNow("merge", true);
    }, 3000);
  }

  global.addEventListener("online", () => {
    emitStatus();
    if (isSignedIn() && loadConfig().autoSync) {
      setTimeout(() => syncNow("merge", true), 1200);
    }
  });

  global.addEventListener("offline", () => {
    setStatus({ state: "offline", message: "Đang offline — dữ liệu lưu cục bộ." });
  });

  NK.sync = {
    loadConfig,
    saveConfig,
    loadSession,
    isConfigured,
    isSignedIn,
    getStatus,
    onStatus,
    encodeQuickCode,
    decodeQuickCode,
    signUp,
    signIn,
    signOut,
    mergeStates,
    syncNow,
    scheduleAutoSync,
    markPhotoDirty
  };
})(window);
