/* ==========================================================================
   main.js — Bootstrapping, event delegation, voice input, timer & SW setup
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});
  let timerInterval = null;
  let activeRecognition = null;

  /* ---------- Theme ---------- */
  function applyTheme(theme) {
    const t = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#101214" : "#1E3A5F");
    const useEl = document.querySelector("#theme-icon use");
    if (useEl) useEl.setAttribute("href", t === "dark" ? "#i-sun" : "#i-moon");
  }

  /* ---------- Timer ---------- */
  function startTimer(minutes, label) {
    const sec = Math.max(1, Math.round(Number(minutes) * 60));
    const t = NK.ui.timer;
    t.remainingSec = sec;
    t.totalSec = sec;
    t.running = true;
    t.label = (label || t.label || "Tập trung đoàn").trim();
    t.endAt = Date.now() + sec * 1000;
    ensureTimerLoop();
    updateTimerBanner();
    NK.store.notify();
    NK.h.toast(`Đã hẹn giờ ${minutes} phút (${t.label}).`);
  }

  function toggleTimer() {
    const t = NK.ui.timer;
    if (t.remainingSec <= 0) return;
    if (t.running) {
      t.remainingSec = Math.max(0, Math.ceil((t.endAt - Date.now()) / 1000));
      t.running = false;
    } else {
      t.running = true;
      t.endAt = Date.now() + t.remainingSec * 1000;
      ensureTimerLoop();
    }
    updateTimerBanner();
    NK.store.notify();
  }

  function stopTimer() {
    const t = NK.ui.timer;
    t.remainingSec = 0;
    t.totalSec = 0;
    t.running = false;
    t.endAt = 0;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    updateTimerBanner();
    NK.store.notify();
  }

  function ensureTimerLoop() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
      const t = NK.ui.timer;
      if (!t.running) return;
      const rem = Math.ceil((t.endAt - Date.now()) / 1000);
      if (rem <= 0) {
        t.remainingSec = 0;
        t.running = false;
        updateTimerBanner();
        NK.h.toast(`Hết giờ hẹn: ${t.label}!`, 6000);
        try {
          if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 300]);
        } catch (_) {}
        if (NK.ui.tab === "today") renderApp();
      } else {
        t.remainingSec = rem;
        updateTimerBanner();
      }
    }, 1000);
  }

  function updateTimerBanner() {
    const el = document.getElementById("timer-banner");
    if (!el) return;
    const t = NK.ui.timer;
    if (!t.running && t.remainingSec <= 0) {
      el.classList.add("hidden");
      document.body.classList.remove("has-timer");
      return;
    }
    document.body.classList.add("has-timer");
    el.classList.remove("hidden");
    const isUrgent = t.remainingSec <= 300;
    const isWarn = !isUrgent && t.remainingSec <= 900;
    el.classList.toggle("urgent", isUrgent);
    el.classList.toggle("warn", isWarn);
    const pct = t.totalSec > 0 ? Math.max(0, Math.min(100, Math.round((t.remainingSec / t.totalSec) * 100))) : 0;
    el.innerHTML = `
      <span>${NK.h.esc(t.label)}: <strong class="num">${NK.h.fmtCountdown(t.remainingSec)}</strong></span>
      <button type="button" class="timer-banner-btn" data-action="timer-toggle">${t.running ? "Tạm dừng" : "Tiếp tục"}</button>
      <button type="button" class="timer-banner-btn" data-action="timer-stop">Tắt</button>
      ${t.totalSec > 0 ? `<div class="timer-progress"><div class="timer-progress-fill" style="width:${pct}%;"></div></div>` : ""}
    `;
  }

  /* ---------- Voice Input for Expenses ---------- */
  function toggleVoiceExpense() {
    const btn = document.getElementById("btn-exp-voice");
    const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!SR) {
      NK.h.toast("Trình duyệt này chưa hỗ trợ ghi âm trực tiếp — hãy bấm micro trên bàn phím điện thoại.");
      const smart = document.getElementById("exp-smart");
      if (smart) smart.focus();
      return;
    }
    if (activeRecognition) {
      try { activeRecognition.stop(); } catch (_) {}
      activeRecognition = null;
      if (btn) btn.classList.remove("listening");
      return;
    }
    const rec = new SR();
    rec.lang = "vi-VN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    activeRecognition = rec;
    if (btn) btn.classList.add("listening");
    NK.h.toast("Đang nghe... hãy nói VD: \"Nước suối 150 tệ\"");

    rec.onresult = (event) => {
      const transcript = event.results[0] && event.results[0][0] ? event.results[0][0].transcript : "";
      const smart = document.getElementById("exp-smart");
      if (smart && transcript) {
        smart.value = transcript;
        applySmartExpenseToInputs(transcript);
      }
    };
    rec.onerror = () => {
      NK.h.toast("Không nhận được giọng nói, vui lòng thử lại hoặc gõ tay.");
    };
    rec.onend = () => {
      activeRecognition = null;
      const b = document.getElementById("btn-exp-voice");
      if (b) b.classList.remove("listening");
    };
    try { rec.start(); } catch (_) {
      activeRecognition = null;
      if (btn) btn.classList.remove("listening");
    }
  }

  function applySmartExpenseToInputs(text) {
    const tour = NK.store.getActiveTour();
    const defCur = (tour && tour.finance.primaryForeign) || "VND";
    const parsed = NK.h.parseSmartExpense(text, defCur, NK.store.getTourCurrencies(tour));
    const amtEl = document.getElementById("exp-amount");
    const curEl = document.getElementById("exp-currency");
    const noteEl = document.getElementById("exp-note");
    if (amtEl && parsed.amount > 0) amtEl.value = parsed.amount;
    if (curEl && parsed.currency) curEl.value = parsed.currency;
    if (noteEl) noteEl.value = parsed.note;
  }

  /* ---------- Render App ---------- */
  function renderApp() {
    const state = NK.store.getState();
    if (!state) return;
    applyTheme(state.theme);

    const tour = NK.store.getActiveTour();
    const titleEl = document.getElementById("topbar-tour-title");
    if (titleEl) {
      titleEl.textContent = tour ? tour.title : "Chưa có tour — Tạo mới";
    }

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === NK.ui.tab);
    });

    const main = document.getElementById("app-main");
    if (!main) return;

    const tab = NK.ui.tab;
    let html = "";
    if (tab === "today") html = NK.views.renderToday();
    else if (tab === "itinerary") html = NK.views.renderItinerary();
    else if (tab === "ops") html = NK.views.renderOps();
    else if (tab === "finance") html = NK.views.renderFinance();
    else if (tab === "vault") html = NK.views.renderVault();

    const banners = [];
    if (NK.ui.readOnlyLock) {
      banners.push(`<div class="readonly-banner"><span>${NK.h.icon("i-lock", "icon-sm")} Đang bật <strong>Chế độ Chỉ xem</strong> (đã ẩn các nút xóa/đổi lịch để tránh bấm nhầm).</span><button type="button" class="btn btn-xs btn-primary" data-action="unlock-read-only">Mở khóa</button></div>`);
    }
    if (tour && tour.stickyAlert) {
      banners.push(`<div class="sticky-alert-bar"><span>${NK.h.icon("i-alert", "icon-sm")} ${NK.h.esc(tour.stickyAlert)}</span><button type="button" class="btn btn-xs btn-ghost muted" data-action="dismiss-sticky-alert" title="Ẩn thanh ghim này">×</button></div>`);
    }
    main.innerHTML = banners.join("") + html;
    document.documentElement.classList.toggle("large-text", Boolean(state.largeText));
    document.body.classList.toggle("read-only-mode", Boolean(NK.ui.readOnlyLock));
    const lockBtn = document.getElementById("btn-lock");
    const lockUse = document.querySelector("#lock-icon use");
    if (lockBtn) lockBtn.classList.toggle("locked", Boolean(NK.ui.readOnlyLock));
    if (lockUse) lockUse.setAttribute("href", NK.ui.readOnlyLock ? "#i-lock" : "#i-unlock");
    NK.db.hydratePhotoElements(main);
    updateTimerBanner();
    updateSyncIndicator();
    updateHistoryButtons();
    if (tab === "vault" && NK.ui.vaultSub === "stats") {
      refreshStorageStats();
    }
  }

  function updateHistoryButtons() {
    if (!NK.store || !NK.store.getHistoryCounts) return;
    const c = NK.store.getHistoryCounts();
    const uBtn = document.getElementById("btn-undo");
    const rBtn = document.getElementById("btn-redo");
    if (uBtn) {
      uBtn.disabled = c.undo === 0;
      uBtn.title = c.undo ? `Hoàn tác: ${c.undoLabel} (Ctrl/Cmd + Z)` : "Hoàn tác (chưa có thao tác)";
    }
    if (rBtn) {
      rBtn.classList.toggle("hidden", c.redo === 0);
      rBtn.disabled = c.redo === 0;
      rBtn.title = c.redo ? `Làm lại: ${c.redoLabel} (Ctrl/Cmd + Shift + Z)` : "Làm lại";
    }
  }

  function performUndo() {
    const label = NK.store && NK.store.undo ? NK.store.undo() : null;
    updateHistoryButtons();
    if (label) {
      NK.h.toast(`Đã hoàn tác: ${label}.`);
    }
  }

  function performRedo() {
    const label = NK.store && NK.store.redo ? NK.store.redo() : null;
    updateHistoryButtons();
    if (label) {
      NK.h.toast(`Đã làm lại: ${label}.`);
    }
  }

  function toastUndo(msg) {
    NK.h.toast(msg, { duration: 9000, actionLabel: "Hoàn tác", onAction: performUndo });
  }

  function updateDualClock() {
    const el = document.getElementById("dual-clock-text");
    if (!el || !NK.store || !NK.h) return;
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    el.textContent = NK.h.formatDualClock(NK.h.getTourTzOffset(tour));
  }

  async function refreshStorageStats() {
    const el = document.getElementById("storage-stats-line");
    if (!el || !NK.db || !NK.db.getStorageStats) return;
    const state = NK.store.getState();
    const stats = await NK.db.getStorageStats(state);
    if (!el.isConnected) return;
    const quotaTxt = stats.quotaBytes ? ` / ${NK.h.formatBytes(stats.quotaBytes)}` : "";
    el.textContent = `Đang lưu: ${(state.tours || []).length} tour · ${(state.places || []).length} điểm Kho · ${stats.photoCount} ảnh · ~${NK.h.formatBytes(stats.totalBytes)}${quotaTxt}`;
  }

  function toggleVoiceQuickNote() {
    const btn = document.getElementById("btn-qn-voice");
    const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!SR) {
      NK.h.toast("Trình duyệt chưa hỗ trợ ghi âm trực tiếp — hãy dùng micro trên bàn phím.");
      return;
    }
    if (activeRecognition) {
      try { activeRecognition.stop(); } catch (_) {}
      activeRecognition = null;
      if (btn) btn.classList.remove("listening");
      return;
    }
    const rec = new SR();
    rec.lang = "vi-VN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    activeRecognition = rec;
    if (btn) btn.classList.add("listening");
    NK.h.toast("Đang nghe... hãy nói nội dung ghi chú nhanh.");
    rec.onresult = (event) => {
      const tr = event.results[0] && event.results[0][0] ? event.results[0][0].transcript : "";
      const ta = document.getElementById("qn-textarea");
      if (ta && tr) ta.value = ta.value ? `${ta.value.trim()} ${tr}` : tr;
    };
    rec.onerror = () => NK.h.toast("Không nhận được giọng nói, vui lòng thử lại.");
    rec.onend = () => {
      activeRecognition = null;
      const b = document.getElementById("btn-qn-voice");
      if (b) b.classList.remove("listening");
    };
    try { rec.start(); } catch (_) {
      activeRecognition = null;
      if (btn) btn.classList.remove("listening");
    }
  }

  function downloadDataUrlPng(filename, dataUrl) {
    if (!dataUrl) {
      NK.h.toast("Không tạo được ảnh PNG.");
      return;
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function refreshPhotoElementsById(photoId, dataUrl) {
    const safe = (typeof CSS !== "undefined" && CSS.escape) ? CSS.escape(photoId) : String(photoId).replace(/"/g, '\\"');
    document.querySelectorAll(`img[data-photo-id="${safe}"]`).forEach((img) => {
      img.src = dataUrl;
      img.dataset.loaded = photoId;
    });
  }

  function exportStopAsIcs(tour, dayIndex, stop) {
    if (!tour || !stop) return;
    const h = NK.h;
    const baseIso = tour.departureDate ? h.addDaysIso(tour.departureDate, dayIndex || 0) : h.todayIso();
    const m = String(stop.time || "").match(/(\d{1,2}):(\d{2})/);
    const hh = m ? parseInt(m[1], 10) : 8;
    const mm = m ? parseInt(m[2], 10) : 0;
    const parts = String(baseIso).split("-").map(Number);
    const tz = h.getTourTzOffset(tour);
    const utcMs = Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1, hh, mm, 0) - tz * 3600000;
    const isFlight = stop.type === "flight";
    const descParts = [
      tour.title,
      stop.flightNo ? `Chuyến bay: ${stop.flightNo}` : "",
      stop.terminal ? `Nhà ga: ${stop.terminal}` : "",
      stop.flightGate ? `Gate: ${stop.flightGate}` : "",
      stop.flightBelt ? `Belt: ${stop.flightBelt}` : "",
      stop.summary || stop.notes || ""
    ].filter(Boolean);
    const ics = h.generateIcs({
      title: isFlight && stop.flightNo ? `Bay ${stop.flightNo} — ${stop.title}` : (stop.title || "Lịch tour"),
      startDate: new Date(utcMs),
      durationMin: isFlight ? 120 : 60,
      location: stop.localAddress || stop.address || stop.terminal || "",
      description: descParts.join("\n"),
      alarms: isFlight ? [180, 60] : [15]
    });
    if (!ics) {
      h.toast("Không tạo được file lịch (.ics).");
      return;
    }
    h.downloadFile(`Lich_${h.slugify(stop.flightNo || stop.title || "tour")}_${baseIso}.ics`, ics, "text/calendar;charset=utf-8");
    h.toast(`Đã tải file lịch (.ics) — mở bằng Lịch điện thoại để tự báo thức!`);
  }

  function updateSyncIndicator(snap) {
    const dot = document.getElementById("sync-dot");
    const btn = document.getElementById("btn-sync-now");
    if (!dot || !btn || !NK.sync) return;
    const st = snap || NK.sync.getStatus();
    dot.className = "sync-dot";
    if (!st.signedIn) {
      dot.classList.add("hidden");
      btn.title = "Đồng bộ đám mây (chưa kết nối — bấm để thiết lập)";
    } else if (st.state === "syncing") {
      dot.classList.add("syncing");
      btn.title = "Đang đồng bộ đám mây...";
    } else if (st.state === "error") {
      dot.classList.add("err");
      btn.title = "Lỗi đồng bộ: " + (st.message || "");
    } else if (!st.online) {
      dot.classList.add("off");
      btn.title = `Đang offline — chờ gửi: ${st.pendingChanges || 0} thay đổi`;
    } else {
      dot.classList.add("ok");
      const pend = st.pendingChanges ? ` · Chờ gửi: ${st.pendingChanges}` : "";
      btn.title = `${st.message || "Đã kết nối đồng bộ"}${pend} — bấm để đồng bộ ngay`;
    }
    const card = document.getElementById("sync-settings-card");
    if (card && NK.views && NK.views.renderSyncCardInner && !card.contains(document.activeElement)) {
      card.innerHTML = NK.views.renderSyncCardInner();
    }
  }

  /* ---------- Photo Upload Helpers ---------- */
  async function handleFilesToPhotoIds(files, defaultCaption) {
    const list = Array.from(files || []);
    const out = [];
    for (const file of list) {
      if (!file.type || !file.type.startsWith("image/")) continue;
      try {
        const { dataUrl } = await NK.h.compressImage(file, 1280, 0.72);
        const id = NK.h.uid("ph");
        await NK.db.savePhoto(id, dataUrl);
        out.push({
          id,
          caption: defaultCaption || "",
          createdAt: new Date().toISOString()
        });
      } catch (e) {
        NK.h.toast("Không xử lý được 1 ảnh: " + e.message);
      }
    }
    return out;
  }

  /* ---------- Create Tour Helper ---------- */
  function finishCreateTour(newTour) {
    const matched = NK.store.enrichTourFromPlaces(newTour);
    NK.store.mutate((s) => {
      s.tours.unshift(newTour);
      s.activeTourId = newTour.id;
    });
    NK.ui.tab = "itinerary";
    NK.ui.reorderMode = false;
    NK.modals.closeModal();
    renderApp();
    NK.h.toast(matched > 0
      ? `Đã tạo tour mới và tự nạp ghi chú cũ cho ${matched} điểm từ Kho cá nhân!`
      : "Đã tạo tour mới thành công.");
  }

  /* ---------- Click Delegation ---------- */
  document.addEventListener("click", async (e) => {
    if (e.target.closest("a[href]")) return;
    const el = e.target.closest("[data-action]");
    if (!el) return;

    const action = el.getAttribute("data-action");
    // Ignore actions that are exclusively form/change/input triggers
    if (["add-task-form", "set-group-count-form", "update-group-field", "update-equip-field",
      "update-tip-config", "update-opt-pax", "update-cash", "update-finance-field", "update-rate",
      "add-expense-form", "add-currency-form", "cur-toggle-bag", "kb-search", "kb-city", "kb-pref", "update-post-review", "contact-city",
      "upload-quick-doc", "rename-quick-doc", "upload-expense-photo", "import-full-backup",
      "move-stop-day", "ed-upload-photos", "ed-photo-caption", "ed-save-form", "tc-submit-form",
      "tc-submit-paste", "tc-submit-json", "tc-json-file", "te-submit", "save-day-form",
      "save-contacts-form", "save-flights-form", "zalo-change-day", "save-quick-note-form", "timer-custom-form", "save-option-form", "save-edit-expense-form",
      "apply-swap-days-form", "confirm-clone-tour-form", "save-incident-form", "save-contact-form",
      "confirm-move-day", "toggle-task", "toggle-group-boarded", "toggle-group-tip",
      "toggle-opt-join", "toggle-opt-paid", "toggle-quick-note", "toggle-expense-advance",
      "upload-bus-photo", "update-group-photo", "toggle-held-item", "toggle-deposit",
      "toggle-large-text", "add-held-item-form", "add-deposit-form",
      "toggle-quick-sweep", "toggle-group-flag", "update-tour-note", "update-daily-cash-note",
      "add-souvenir-form", "add-vip-form", "add-exchange-log-form",
      "sync-auth-form", "sync-toggle-auto"].includes(action)) {
      if (action === "move-stop-day") e.stopPropagation();
      return;
    }
    if (action === "toggle-group-photo-done" && el.tagName === "INPUT") return;

    if (NK.ui.readOnlyLock && (action.startsWith("delete-") || ["trash-delete", "trash-empty", "reset-all-data", "ed-delete", "cur-delete", "toggle-reorder", "open-shift-day-modal", "open-swap-days-modal", "open-edit-expense", "add-day", "open-add-stop", "reset-boarding", "recalc-tip-amounts", "cleanup-old-photos"].includes(action))) {
      NK.h.toast("Đang bật Chế độ Chỉ xem — bấm ổ khóa để mở!");
      return;
    }

    // Prevent clicking nested button or backdrop children from accidentally firing parent actions
    const isBackdropClose = ["close-modal", "close-secondary-modal", "close-lightbox", "cancel-move-day"].includes(action);
    if (isBackdropClose) {
      if (e.target !== el && !el.classList.contains("icon-btn") && !el.classList.contains("btn")) return;
    } else if (action === "open-stop" && e.target.closest(".stop-reorder-bar")) {
      return;
    } else if (el.tagName === "BUTTON" || el.tagName === "A") {
      e.stopPropagation();
    }

    const store = NK.store;
    const ui = NK.ui;
    const modals = NK.modals;
    const h = NK.h;
    const tour = store.getActiveTour();

    switch (action) {
      case "go-tab":
        ui.tab = el.getAttribute("data-tab") || "today";
        ui.reorderMode = false;
        renderApp();
        window.scrollTo({ top: 0, behavior: "instant" });
        break;

      case "go-groups-board":
        ui.tab = "ops";
        ui.opsSub = "groups";
        ui.headcountByGroup = true;
        renderApp();
        break;

      case "go-ops-checklist": {
        const stg = el.getAttribute("data-stage") || "";
        ui.tab = "ops";
        ui.opsSub = "checklist";
        renderApp();
        if (stg) {
          setTimeout(() => {
            const target = document.getElementById("checklist-stage-" + stg);
            if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 50);
        }
        break;
      }

      case "go-vault-summary":
        ui.tab = "vault";
        ui.vaultSub = "summary";
        renderApp();
        window.scrollTo({ top: 0, behavior: "instant" });
        break;

      case "app-force-update": {
        h.toast("Đang xóa bộ nhớ đệm giao diện và tải bản mới nhất...");
        try {
          if ("serviceWorker" in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
          }
          if (global.caches && global.caches.keys) {
            const keys = await global.caches.keys();
            await Promise.all(keys.map((k) => global.caches.delete(k)));
          }
        } catch (_) {}
        const cleanUrl = location.href.split("#")[0].split("?")[0];
        setTimeout(() => {
          location.replace(cleanUrl + (location.protocol === "file:" ? "" : "?r=" + Date.now()));
        }, 250);
        break;
      }

      case "select-day":
        if (!tour) return;
        store.mutate(() => { tour.activeDayIndex = Number(el.getAttribute("data-day")) || 0; });
        break;

      case "add-day":
        if (!tour) return;
        store.mutate(() => {
          const n = tour.days.length + 1;
          tour.days.push({ id: h.uid("day"), title: `Ngày ${n}`, subtitle: "", dayAlert: "", stops: [] });
          tour.activeDayIndex = n - 1;
        });
        h.toast(`Đã thêm Ngày ${tour.days.length}.`);
        break;

      case "timer-until-stop": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day")) || 0;
        const st = tour.days[dIdx] && tour.days[dIdx].stops.find((x) => x.id === el.getAttribute("data-stop"));
        if (!st || !st.time) return;
        const targetMins = h.parseFirstTimeMins(st.time);
        if (targetMins === null) return;
        const tz = h.getTourTzOffset(tour);
        const nowHm = h.formatHmFromDate(new Date(), tz);
        const nowMins = h.parseFirstTimeMins(nowHm) || 0;
        let diff = targetMins - nowMins;
        if (diff <= 0) diff += 1440;
        if (diff > 720) {
          h.toast(`Giờ ${st.time} cách hiện tại hơn 12 tiếng — mở "Khác" nếu muốn đặt thủ công.`);
          return;
        }
        startTimer(diff, `${st.time} · ${st.title}`);
        break;
      }
      case "reset-quick-sweep":
        if (!tour) return;
        store.mutate(() => { tour.quickSweep = []; });
        h.toast("Đã bỏ tích Quét 5 giây — sẵn sàng cho chặng sau.");
        break;
      case "jump-current-stop": {
        if (!tour) return;
        let foundDay = -1;
        let foundId = "";
        tour.days.forEach((d, di) => {
          if (foundId) return;
          const cur = (d.stops || []).find((s) => s.status === "current");
          if (cur) { foundDay = di; foundId = cur.id; }
        });
        if (!foundId) {
          const sched = h.getTourScheduleStatus(tour);
          const di = (sched.phase === "active" && sched.currentDayIndex >= 0) ? sched.currentDayIndex : tour.activeDayIndex;
          const pend = (tour.days[di] && tour.days[di].stops || []).find((s) => s.type !== "transit" && s.status !== "done" && s.status !== "moved");
          foundDay = di;
          foundId = pend ? pend.id : "";
        }
        if (foundDay >= 0 && foundDay !== tour.activeDayIndex) {
          store.mutate(() => { tour.activeDayIndex = foundDay; });
        }
        if (foundId) {
          setTimeout(() => {
            const node = document.getElementById(`stop-card-${foundId}`);
            if (node && node.scrollIntoView) node.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 60);
        }
        break;
      }
      case "save-boarding-round": {
        if (!tour) return;
        const label = prompt("Tên chặng điểm danh (VD: Lên xe sáng / Qua an ninh / Về KS):", "Lên xe");
        if (label === null) return;
        const active = store.getActivePax(tour);
        const split = store.getSplitPax(tour);
        const boarded = (tour.groups || []).filter((g) => g.boarded && !g.splitOff).reduce((s, g) => s + (Number(g.pax) || 0), 0);
        store.mutate(() => {
          tour.boardingHistory = Array.isArray(tour.boardingHistory) ? tour.boardingHistory : [];
          tour.boardingHistory.unshift({ id: h.uid("bh"), at: new Date().toISOString(), label: label.trim() || "Lên xe", boarded, active, split });
          if (tour.boardingHistory.length > 30) tour.boardingHistory.length = 30;
        });
        h.toast(`Đã lưu chặng: ${boarded}/${active} khách.`);
        break;
      }
      case "toggle-group-tag": {
        if (!tour) return;
        const g = (tour.groups || []).find((x) => x.id === el.getAttribute("data-id"));
        const val = el.getAttribute("data-val") || "";
        if (!g || !val) return;
        store.mutate(() => {
          const arr = Array.isArray(g.tags) ? g.tags.slice() : [];
          const i = arr.indexOf(val);
          if (i >= 0) arr.splice(i, 1); else arr.push(val);
          g.tags = arr;
        });
        break;
      }
      case "adj-water": {
        if (!tour) return;
        const delta = Number(el.getAttribute("data-delta")) || 0;
        store.mutate(() => { tour.waterCount = Math.max(0, (Number(tour.waterCount) || 0) + delta); });
        break;
      }
      case "open-split-calc-modal":
        modals.openSplitCalcModal();
        break;
      case "sc-copy": {
        const box = document.getElementById("sc-result");
        if (box && box.dataset.copy) await h.copyText(box.dataset.copy, "Đã copy kết quả chia tiền!");
        break;
      }
      case "open-exchange-log-modal":
        modals.openExchangeLogModal();
        break;
      case "apply-avg-rate": {
        if (!tour) return;
        const cur = el.getAttribute("data-cur");
        const rate = Number(el.getAttribute("data-rate")) || 0;
        if (!cur || !(rate > 0)) return;
        store.pushUndo(`Áp tỷ giá bình quân ${cur}`);
        store.mutate(() => {
          tour.finance.rates = tour.finance.rates || {};
          tour.finance.rates[cur] = rate;
          tour.finance.ratesUpdatedAt = new Date().toISOString();
        });
        toastUndo(`Đã áp tỷ giá bình quân: 1 ${cur} = ${h.fmtNum(rate)} ₫.`);
        break;
      }
      case "delete-exchange-log": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa đợt đổi tiền");
        store.mutate(() => { tour.exchangeLogs = (tour.exchangeLogs || []).filter((x) => x.id !== id); });
        modals.openExchangeLogModal();
        toastUndo("Đã xóa đợt đổi tiền.");
        break;
      }
      case "delete-souvenir": {
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa giá đặc sản");
        store.mutate((s) => { s.souvenirPrices = (s.souvenirPrices || []).filter((x) => x.id !== id); });
        toastUndo("Đã xóa mục giá đặc sản.");
        break;
      }
      case "delete-vip": {
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa khách quen VIP");
        store.mutate((s) => { s.vipGuests = (s.vipGuests || []).filter((x) => x.id !== id); });
        toastUndo("Đã xóa khỏi danh sách khách quen.");
        break;
      }
      case "copy-tour-lessons": {
        if (!tour) return;
        const list = store.collectTourLessons(tour);
        const txt = [`RÚT KINH NGHIỆM — ${tour.title}`, "", ...list.map((l, i) => `${i + 1}. [${l.source}] ${l.text}`)].join("\n");
        await h.copyText(txt, "Đã copy tóm tắt rút kinh nghiệm!");
        break;
      }
      case "toggle-incident-reported": {
        if (!tour) return;
        const inc = (tour.incidents || []).find((x) => x.id === el.getAttribute("data-id"));
        if (!inc) return;
        store.mutate(() => { inc.reportedAt = inc.reportedAt ? "" : new Date().toISOString(); });
        break;
      }
      case "toggle-log-reported": {
        if (!tour) return;
        const lg = (tour.changeLog || []).find((x) => x.id === el.getAttribute("data-id"));
        if (!lg) return;
        store.mutate(() => { lg.reportedAt = lg.reportedAt ? "" : new Date().toISOString(); });
        modals.openDiffModal();
        break;
      }
      case "zalo-tpl": {
        if (!tour) return;
        const kind = el.getAttribute("data-kind") || "brief";
        document.querySelectorAll('[data-action="zalo-tpl"]').forEach((b) => b.classList.toggle("selected", b.getAttribute("data-kind") === kind));
        const sel = document.querySelector('[data-action="zalo-change-day"]');
        const di = sel ? Number(sel.value) || 0 : 0;
        const ta = document.getElementById("zalo-text");
        if (ta) ta.value = h.generateZaloTemplate(kind, tour, di);
        break;
      }
      case "gs-set-scope": {
        ui.searchScope = el.getAttribute("data-scope") || "all";
        document.querySelectorAll('[data-action="gs-set-scope"]').forEach((b) => b.classList.toggle("selected", b.getAttribute("data-scope") === ui.searchScope));
        const inp = document.getElementById("global-search-input");
        if (inp && inp.value.trim()) modals.renderGlobalSearchResults(inp.value);
        break;
      }
      case "inc-fill-tpl": {
        const key = el.getAttribute("data-key");
        const tpl = (NK.INCIDENT_TEMPLATES || []).find((x) => x.key === key);
        if (!tpl) return;
        const w = document.getElementById("inc-what");
        const a = document.getElementById("inc-action");
        const nowHm = h.formatHmFromDate(new Date());
        if (w) w.value = `[${nowHm}] ${tpl.what}`;
        if (a && !a.value.trim()) a.value = tpl.action;
        break;
      }
      case "unlock-read-only":
        ui.readOnlyLock = false;
        renderApp();
        h.toast("Đã mở khóa chỉnh sửa.");
        break;
      case "dismiss-sticky-alert":
        if (!tour) return;
        store.pushUndo("Ẩn thanh ghim vàng");
        store.mutate(() => { tour.stickyAlert = ""; });
        toastUndo("Đã ẩn thanh ghim vàng.");
        break;
      case "copy-text-val": {
        const v = el.getAttribute("data-val") || "";
        if (v) await h.copyText(v, `Đã copy: ${v}`);
        break;
      }
      case "swap-to-planb": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day")) || 0;
        const sid = el.getAttribute("data-stop");
        store.pushUndo("Đổi sang Plan B");
        let ok = false;
        store.mutate(() => { ok = store.swapStopToPlanB(tour, dIdx, sid); });
        if (ok) toastUndo("Đã hoán đổi sang Plan B (đã ghi vào Gốc / Thực tế).");
        else store.popUndoSilent();
        break;
      }
      case "ed-swap-planb": {
        const ctx = modals.getEditorCtx();
        if (!ctx || !tour) return;
        modals.syncDraftFromForm();
        if (!ctx.draft.planB || !ctx.draft.planB.trim()) return;
        const old = ctx.draft.title || "";
        ctx.draft.title = ctx.draft.planB.trim();
        ctx.draft.planB = old;
        ctx.draft.isPlanB = !ctx.draft.isPlanB;
        modals.renderStopEditor();
        h.toast("Đã đổi tên sang Plan B — bấm Lưu thay đổi để áp dụng.");
        break;
      }
      case "ed-pick-from-kb":
        modals.syncDraftFromForm();
        modals.openPickPlaceModal();
        break;
      case "pick-place-apply": {
        const ctx = modals.getEditorCtx();
        const pl = (store.getState().places || []).find((x) => x.id === el.getAttribute("data-id"));
        if (!ctx || !pl) return;
        ctx.draft.type = pl.type || ctx.draft.type;
        ctx.draft.title = pl.title || "";
        ctx.draft.localName = pl.localName || "";
        store.applyPlaceToStop(ctx.draft, pl, true);
        modals.closeModal(true);
        modals.renderStopEditor();
        h.toast(`Đã nạp "${pl.title}" từ Kho cá nhân!`);
        break;
      }
      case "toggle-group-photo-done": {
        if (!tour) return;
        store.mutate(() => {
          tour.groupPhotoPlan = Object.assign({ dayIndex: 0, note: "", done: false }, tour.groupPhotoPlan || {});
          tour.groupPhotoPlan.done = !tour.groupPhotoPlan.done;
        });
        h.toast(tour.groupPhotoPlan.done ? "Đã đánh dấu chụp xong ảnh đoàn!" : "Đã bỏ đánh dấu chụp ảnh đoàn.");
        break;
      }
      case "open-signboard-modal":
        modals.openSignboardModal();
        break;
      case "sb-fill": {
        const inp = document.getElementById("sb-title");
        if (inp) { inp.value = el.getAttribute("data-val") || ""; inp.focus(); }
        break;
      }
      case "show-signboard-fullscreen": {
        const title = String((document.getElementById("sb-title") || {}).value || "").trim();
        if (!title) { h.toast("Vui lòng nhập nội dung chính."); return; }
        const time = String((document.getElementById("sb-time") || {}).value || "").trim();
        const sub = String((document.getElementById("sb-sub") || {}).value || "").trim();
        modals.closeModal();
        modals.openFullscreenSignboard(title, sub, time);
        break;
      }
      case "export-signboard-png": {
        const title = String((document.getElementById("sb-title") || {}).value || "").trim();
        if (!title) { h.toast("Vui lòng nhập nội dung chính."); return; }
        const time = String((document.getElementById("sb-time") || {}).value || "").trim();
        const sub = String((document.getElementById("sb-sub") || {}).value || "").trim();
        const url = h.generateNoticeCardPng({
          header: "THÔNG BÁO ĐOÀN",
          tourTitle: tour ? tour.title : "",
          title,
          time,
          subtitle: sub,
          busPlate: tour && tour.contacts ? tour.contacts.busPlate : ""
        });
        downloadDataUrlPng(`Bang-thong-bao_${h.slugify(title).slice(0, 30)}.png`, url);
        h.toast("Đã tải ảnh PNG chữ to!");
        break;
      }
      case "export-zalo-png": {
        if (!tour) return;
        const ta = document.getElementById("zalo-text");
        const sel = document.querySelector('[data-action="zalo-change-day"]');
        const dayTitle = sel && tour.days[Number(sel.value)] ? tour.days[Number(sel.value)].title : "Lịch trình";
        const body = ta ? ta.value.trim() : "";
        const url = h.generateNoticeCardPng({
          header: "LỊCH TRÌNH ĐOÀN",
          tourTitle: tour.title,
          title: dayTitle,
          subtitle: body,
          leftAlignBody: true,
          busPlate: tour.contacts ? tour.contacts.busPlate : ""
        });
        downloadDataUrlPng(`Lich-trinh_${h.slugify(dayTitle).slice(0, 30)}.png`, url);
        h.toast("Đã tải ảnh PNG lịch trình gửi Zalo!");
        break;
      }
      case "qn-to-incident": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        const refresh = el.getAttribute("data-refresh-modal");
        const n = (tour.quickNotes || []).find((x) => x.id === id);
        if (!n) return;
        store.pushUndo("Chuyển ghi chú thành Sự cố");
        store.mutate(() => {
          tour.incidents = tour.incidents || [];
          tour.incidents.unshift({
            id: h.uid("inc"),
            dayIndex: tour.activeDayIndex || 0,
            date: h.todayIso(),
            what: n.text,
            action: "",
            lesson: "",
            photos: [],
            createdAt: n.createdAt || new Date().toISOString()
          });
          n.done = true;
        });
        if (refresh === "qn") modals.openQuickNoteModal();
        toastUndo("Đã chuyển ghi chú thành Sự cố!");
        break;
      }
      case "voice-quick-note":
        toggleVoiceQuickNote();
        break;
      case "open-compact-itinerary":
        modals.openCompactItineraryModal(Number(el.getAttribute("data-day")) || 0, false);
        break;
      case "compact-itin-mode":
        modals.openCompactItineraryModal(Number(el.getAttribute("data-day")) || 0, el.getAttribute("data-all") === "1");
        break;
      case "copy-boarding-status":
        if (tour) await h.copyText(store.formatBoardingStatusCopy(tour), "Đã copy tình trạng điểm danh!");
        break;
      case "delete-held-item": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa mục đồ giữ hộ");
        store.mutate(() => { tour.heldItems = (tour.heldItems || []).filter((x) => x.id !== id); });
        toastUndo("Đã xóa mục đồ giữ hộ.");
        break;
      }
      case "copy-tip-option-summary":
        if (tour) await h.copyText(store.formatTipOptionSummaryCopy(tour), "Đã copy đối chiếu Tip & Option!");
        break;
      case "set-expense-tag": {
        const v = el.getAttribute("data-val") || "";
        ui.expenseTag = ui.expenseTag === v ? "" : v;
        document.querySelectorAll('[data-action="set-expense-tag"]').forEach((b) => b.classList.toggle("selected", b.getAttribute("data-val") === ui.expenseTag));
        break;
      }
      case "toggle-expense-reimbursed": {
        if (!tour) return;
        const exp = (tour.finance.expenses || []).find((x) => x.id === el.getAttribute("data-id"));
        if (!exp) return;
        store.pushUndo("Đổi trạng thái hoàn tiền CTy");
        store.mutate(() => { exp.reimbursed = !exp.reimbursed; });
        toastUndo(exp.reimbursed ? "Đã đánh dấu công ty hoàn tiền." : "Chuyển về Cần hoàn CTy.");
        break;
      }
      case "delete-deposit": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa khoản tiền cọc");
        store.mutate(() => { tour.deposits = (tour.deposits || []).filter((x) => x.id !== id); });
        toastUndo("Đã xóa khoản tiền cọc.");
        break;
      }
      case "go-ops-tips":
        ui.tab = "ops";
        ui.opsSub = "tips";
        renderApp();
        break;
      case "open-shift-day-modal":
        modals.openShiftDayModal(Number(el.getAttribute("data-day")) || 0);
        break;
      case "apply-shift-day": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day")) || 0;
        const delta = Number(el.getAttribute("data-delta")) || 0;
        const pendingEl = document.getElementById("shift-pending-only");
        const pendingOnly = pendingEl ? pendingEl.checked : true;
        store.pushUndo(`Dời giờ ${delta > 0 ? "+" : ""}${delta}p Ngày ${dIdx + 1}`);
        let moved = 0;
        store.mutate(() => { moved = store.shiftDayTimes(tour, dIdx, delta, pendingOnly); });
        modals.closeModal();
        if (moved > 0) {
          toastUndo(`Đã dời giờ ${delta > 0 ? "+" : ""}${delta} phút cho ${moved} điểm.`);
        } else {
          store.popUndoSilent();
          updateHistoryButtons();
          h.toast("Không có điểm nào có giờ HH:MM để dời.");
        }
        break;
      }
      case "open-swap-days-modal":
        modals.openSwapDaysModal(Number(el.getAttribute("data-day")) || 0);
        break;
      case "copy-map-link": {
        if (!tour) return;
        const d = tour.days[Number(el.getAttribute("data-day"))];
        const st = d && d.stops.find((x) => x.id === el.getAttribute("data-stop"));
        if (st) await h.copyText(h.formatMapLinksCopy(st), "Đã copy link bản đồ gửi nhóm Zalo!");
        break;
      }
      case "copy-place-map-link": {
        const pl = (store.getState().places || []).find((x) => x.id === el.getAttribute("data-id"));
        if (pl) await h.copyText(h.formatMapLinksCopy(pl), "Đã copy link bản đồ!");
        break;
      }
      case "export-stop-ics": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day")) || 0;
        const st = tour.days[dIdx] && tour.days[dIdx].stops.find((x) => x.id === el.getAttribute("data-stop"));
        if (st) exportStopAsIcs(tour, dIdx, st);
        break;
      }
      case "export-timer-ics": {
        const formEl = document.getElementById("timer-form");
        const mins = Math.max(1, Number(formEl && formEl.querySelector('[name="minutes"]').value) || 45);
        const label = String((formEl && formEl.querySelector('[name="label"]').value) || "Tập trung đoàn").trim();
        const start = new Date(Date.now() + mins * 60000);
        const ics = h.generateIcs({
          title: label,
          startDate: start,
          durationMin: 15,
          description: tour ? `Nhắc tập trung — ${tour.title}` : "Nhắc tập trung đoàn",
          alarms: [10, 0]
        });
        if (ics) {
          h.downloadFile(`Hen-khach_${h.slugify(label)}.ics`, ics, "text/calendar;charset=utf-8");
          h.toast(`Đã tải file lịch (.ics) hẹn lúc ${h.formatHmFromDate(start)}!`);
        }
        break;
      }
      case "shop-timer-start": {
        if (!tour) return;
        const d = tour.days[Number(el.getAttribute("data-day"))];
        const st = d && d.stops.find((x) => x.id === el.getAttribute("data-stop"));
        if (!st) return;
        store.mutate(() => { st.shopStartIso = new Date().toISOString(); });
        h.toast(`Đã bắt đầu đếm giờ shopping (${Math.max(10, Number(st.shopMinMins) || 60)} phút).`);
        break;
      }
      case "shop-timer-clear": {
        if (!tour) return;
        const d = tour.days[Number(el.getAttribute("data-day"))];
        const st = d && d.stops.find((x) => x.id === el.getAttribute("data-stop"));
        if (!st) return;
        store.mutate(() => { st.shopStartIso = ""; });
        break;
      }
      case "open-edit-day":
        modals.openEditDayModal(Number(el.getAttribute("data-day")) || 0);
        break;

      case "delete-day": {
        if (!tour || tour.days.length <= 1) return;
        const idx = Number(el.getAttribute("data-day"));
        const dTitle = tour.days[idx] ? tour.days[idx].title : `Ngày ${idx + 1}`;
        if (!confirm(`Xóa "${dTitle}" và toàn bộ các điểm trong ngày này?`)) return;
        store.pushUndo(`Xóa ${dTitle}`);
        store.mutate(() => {
          tour.days.splice(idx, 1);
          if (tour.activeDayIndex >= tour.days.length) tour.activeDayIndex = tour.days.length - 1;
        });
        modals.closeModal();
        toastUndo(`Đã xóa ${dTitle}.`);
        break;
      }

      case "toggle-reorder":
        ui.reorderMode = !ui.reorderMode;
        renderApp();
        break;

      case "move-stop": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day"));
        const sIdx = Number(el.getAttribute("data-index"));
        const dir = Number(el.getAttribute("data-dir"));
        store.pushUndo("Đổi thứ tự điểm");
        let ok = false;
        store.mutate(() => { ok = store.moveStopInDay(tour, dIdx, sIdx, dir); });
        if (!ok) {
          store.popUndoSilent();
          updateHistoryButtons();
        }
        break;
      }

      case "fill-mv-reason": {
        const inp = document.getElementById("mv-reason-input");
        if (inp) inp.value = el.getAttribute("data-val") || "";
        break;
      }

      case "cancel-move-day":
        modals.closeModal(true);
        renderApp(); // Restore select dropdown value
        break;

      case "toggle-itin-panel": {
        const p = el.getAttribute("data-panel");
        ui.itineraryPanel = ui.itineraryPanel === p ? "" : p;
        renderApp();
        break;
      }

      case "open-stop": {
        const dIdx = Number(el.getAttribute("data-day"));
        const sId = el.getAttribute("data-stop");
        modals.openStopEditor("stop", dIdx, sId);
        break;
      }

      case "open-add-stop": {
        const dIdx = Number(el.getAttribute("data-day"));
        modals.openStopEditor("stop", dIdx, null, "sight");
        break;
      }

      case "cycle-stop-status": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day"));
        const sId = el.getAttribute("data-stop");
        const day = tour.days[dIdx];
        const stop = day && day.stops.find((x) => x.id === sId);
        if (!stop) return;
        store.mutate(() => {
          if (stop.status === "pending" || !stop.status) {
            stop.status = "current";
            if (!stop.actualStartTime) stop.actualStartTime = h.nowTimeStr();
          } else if (stop.status === "current") {
            stop.status = "done";
            if (!stop.actualStartTime) stop.actualStartTime = h.nowTimeStr();
            stop.actualEndTime = h.nowTimeStr();
          } else {
            stop.status = "pending";
          }
          stop.updatedAt = new Date().toISOString();
        });
        break;
      }

      case "show-address-card": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day"));
        const sId = el.getAttribute("data-stop");
        const stop = tour.days[dIdx] && tour.days[dIdx].stops.find((x) => x.id === sId);
        if (stop) modals.openAddressCard(stop);
        break;
      }

      case "quick-pin-stop": {
        if (!tour) return;
        const dIdx = Number(el.getAttribute("data-day"));
        const sId = el.getAttribute("data-stop");
        const stop = tour.days[dIdx] && tour.days[dIdx].stops.find((x) => x.id === sId);
        if (!stop) return;
        if (!navigator.geolocation) {
          h.toast("Thiết bị không hỗ trợ định vị GPS.");
          return;
        }
        const defaultLabel = stop.type === "hotel" ? "Cửa khách sạn" : (h.getStopPins(stop).length ? `Vị trí ${h.getStopPins(stop).length + 1}` : "Vị trí ghim nhanh");
        h.toast("Đang lấy tọa độ GPS...");
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const newPin = {
              id: h.uid("pin"),
              label: defaultLabel,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              savedAt: new Date().toISOString()
            };
            store.mutate(() => {
              const existing = h.getStopPins(stop).map((p) => ({
                id: p.legacy ? h.uid("pin") : p.id,
                label: p.label,
                lat: p.lat,
                lng: p.lng,
                savedAt: p.savedAt
              }));
              existing.push(newPin);
              stop.gpsPins = existing;
              stop.gps = existing[0];
              stop.updatedAt = new Date().toISOString();
              if (stop.type !== "transit") {
                store.syncStopToPlace(stop, tour.route || tour.title);
              }
            });
            h.toast(`Đã ghim "${stop.title}" (${newPin.lat.toFixed(5)}, ${newPin.lng.toFixed(5)})!`);
          },
          () => h.toast("Không lấy được GPS — hãy bật quyền vị trí cho trình duyệt."),
          { enableHighAccuracy: true, timeout: 12000 }
        );
        break;
      }

      /* --- Quick Tools --- */
      case "timer-start":
        startTimer(Number(el.getAttribute("data-min")) || 30);
        break;
      case "timer-toggle":
        toggleTimer();
        break;
      case "timer-stop":
        stopTimer();
        modals.closeModal();
        break;
      case "open-timer-modal":
        modals.openTimerModal();
        break;
      case "adj-headcount": {
        if (!tour) return;
        const delta = Number(el.getAttribute("data-delta")) || 0;
        store.mutate(() => {
          ui.headcountByGroup = false;
          tour.headcountManual = Math.max(0, (Number(tour.headcountManual) || 0) + delta);
        });
        break;
      }
      case "adj-luggage": {
        if (!tour) return;
        const delta = Number(el.getAttribute("data-delta")) || 0;
        store.mutate(() => {
          tour.luggageCount = Math.max(0, (Number(tour.luggageCount) || 0) + delta);
        });
        break;
      }

      /* --- Quick Notes --- */
      case "open-quick-note":
        modals.openQuickNoteModal();
        break;
      case "delete-quick-note": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        const refresh = el.getAttribute("data-refresh-modal");
        store.pushUndo("Xóa ghi chú nóng");
        store.mutate(() => {
          tour.quickNotes = (tour.quickNotes || []).filter((n) => n.id !== id);
        });
        if (refresh === "qn") modals.openQuickNoteModal();
        toastUndo("Đã xóa ghi chú nóng.");
        break;
      }

      /* --- Tour Manager / Create / Clone / Delete --- */
      case "open-tour-manager":
        modals.openTourManager();
        break;
      case "open-tour-create":
        modals.openTourCreateModal("form");
        break;
      case "tc-set-tab":
        modals.setTourCreateTab(el.getAttribute("data-tab"));
        break;
      case "open-tour-edit":
        modals.openTourEditModal(el.getAttribute("data-id"));
        break;
      case "switch-tour": {
        const id = el.getAttribute("data-id");
        store.mutate((s) => {
          s.activeTourId = id;
          const target = s.tours.find((x) => x.id === id);
          if (target) {
            const sched = h.getTourScheduleStatus(target);
            if (sched.phase === "active" && sched.currentDayIndex >= 0 && sched.currentDayIndex < target.days.length) {
              target.activeDayIndex = sched.currentDayIndex;
            }
          }
        });
        ui.reorderMode = false;
        modals.closeAllModals();
        ui.tab = "today";
        renderApp();
        break;
      }
      case "clone-tour": {
        const id = el.getAttribute("data-id");
        modals.openCloneTourModal(id);
        break;
      }
      case "delete-tour": {
        const id = el.getAttribute("data-id");
        const src = store.getState().tours.find((x) => x.id === id);
        if (!src) return;
        if (!confirm(`Xóa tour "${src.title}"? (Sẽ được giữ tạm 30 ngày trong Thùng rác.)`)) return;
        store.pushUndo(`Xóa tour ${src.title}`);
        store.mutate((s) => {
          store.moveToTrash("tour", src);
          store.recordDeleted("tours", id);
          s.tours = s.tours.filter((x) => x.id !== id);
          if (s.activeTourId === id) s.activeTourId = s.tours[0] ? s.tours[0].id : null;
        });
        modals.openTourManager();
        toastUndo(`Đã chuyển "${src.title}" vào Thùng rác.`);
        break;
      }
      case "load-sample-tour": {
        const sample = NK.db.createSampleState();
        const t = sample.tours[0];
        store.mutate((s) => {
          s.tours.unshift(t);
          s.activeTourId = t.id;
          for (const pl of sample.places) {
            if (!store.findMatchingPlace(pl)) s.places.push(pl);
          }
        });
        ui.tab = "today";
        renderApp();
        h.toast("Đã tải tour mẫu.");
        break;
      }

      /* --- Contacts / Flights / QuickDocs / Diff / Zalo --- */
      case "open-edit-contacts":
        modals.openEditContactsModal();
        break;
      case "open-edit-flights":
        modals.openEditFlightsModal();
        break;
      case "delete-quick-doc": {
        if (!tour) return;
        const pid = el.getAttribute("data-photo-id");
        store.pushUndo("Xóa ảnh tài liệu nóng");
        store.mutate(() => { tour.quickDocs = (tour.quickDocs || []).filter((p) => p.id !== pid); });
        toastUndo("Đã xóa ảnh tài liệu nóng.");
        break;
      }
      case "open-diff-modal":
        modals.openDiffModal();
        break;
      case "reset-orig-snapshot":
        if (!tour) return;
        if (!confirm("Đặt lịch trình hiện tại làm bản gốc để đối chiếu từ bây giờ?")) return;
        store.mutate(() => {
          tour.originalDays = tour.days.map((d) => ({
            id: d.id, title: d.title, stops: d.stops.map((s) => ({ id: s.id, title: s.title, type: s.type, time: s.time }))
          }));
          tour.changeLog = [];
        });
        modals.openDiffModal();
        h.toast("Đã cập nhật bản gốc.");
        break;
      case "open-zalo-brief":
        modals.openZaloBriefModal(Number(el.getAttribute("data-day")) || 0);
        break;
      case "copy-zalo-text": {
        const ta = document.getElementById("zalo-text");
        if (ta) await h.copyText(ta.value, "Đã copy tin nhắn — dán thẳng vào nhóm Zalo!");
        break;
      }

      /* --- Stop / Place Editor Actions --- */
      case "ed-set-type": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        ctx.draft.type = el.getAttribute("data-val");
        if (ctx.mode === "stop") {
          ctx.syncToKb = ctx.draft.type !== "transit";
        }
        modals.renderStopEditor();
        break;
      }
      case "ed-toggle-arr": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        const f = el.getAttribute("data-field");
        const val = el.getAttribute("data-val");
        const arr = Array.isArray(ctx.draft[f]) ? ctx.draft[f].slice() : [];
        const i = arr.indexOf(val);
        if (i >= 0) arr.splice(i, 1);
        else {
          if (f === "docs" && val === "Không cần") arr.length = 0;
          else if (f === "docs") {
            const ni = arr.indexOf("Không cần");
            if (ni >= 0) arr.splice(ni, 1);
          }
          arr.push(val);
        }
        ctx.draft[f] = arr;
        modals.renderStopEditor();
        break;
      }
      case "ed-set-val": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        ctx.draft[el.getAttribute("data-field")] = el.getAttribute("data-val");
        modals.renderStopEditor();
        break;
      }
      case "ed-set-rating": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        ctx.draft.rating = Number(el.getAttribute("data-val")) || 0;
        modals.renderStopEditor();
        break;
      }
      case "ed-trigger-camera": {
        const ctx = modals.getEditorCtx();
        if (ctx) ctx.pendingPhotoCaption = "";
        const inp = document.getElementById("ed-camera-input");
        if (inp) inp.click();
        break;
      }
      case "ed-trigger-gallery": {
        const ctx = modals.getEditorCtx();
        if (ctx) ctx.pendingPhotoCaption = "";
        const inp = document.getElementById("ed-gallery-input");
        if (inp) inp.click();
        break;
      }
      case "ed-capture-labeled": {
        const ctx = modals.getEditorCtx();
        if (ctx) ctx.pendingPhotoCaption = el.getAttribute("data-caption") || "";
        const inp = document.getElementById("ed-camera-input");
        if (inp) inp.click();
        break;
      }
      case "ed-del-photo": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        const pid = el.getAttribute("data-photo-id");
        ctx.draft.photos = (ctx.draft.photos || []).filter((p) => p.id !== pid);
        modals.renderStopEditor();
        break;
      }
      case "ed-pin-label-chip": {
        const inp = document.getElementById("ed-pin-label");
        if (inp) inp.value = el.getAttribute("data-val") || "";
        break;
      }
      case "ed-pin-gps": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        if (!navigator.geolocation) {
          h.toast("Thiết bị không hỗ trợ định vị GPS.");
          return;
        }
        const label = ((document.getElementById("ed-pin-label") || {}).value || "").trim() || "Vị trí đã ghim";
        h.toast("Đang lấy tọa độ GPS...");
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            modals.syncDraftFromForm();
            const existing = h.getStopPins(ctx.draft).map((p) => ({
              id: p.legacy ? h.uid("pin") : p.id,
              label: p.label,
              lat: p.lat,
              lng: p.lng,
              savedAt: p.savedAt
            }));
            existing.push({
              id: h.uid("pin"),
              label,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              savedAt: new Date().toISOString()
            });
            ctx.draft.gpsPins = existing;
            ctx.draft.gps = existing[0];
            modals.renderStopEditor();
            h.toast(`Đã thêm ghim "${label}" (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}).`);
          },
          () => h.toast("Không lấy được GPS — hãy kiểm tra quyền vị trí."),
          { enableHighAccuracy: true, timeout: 12000 }
        );
        break;
      }
      case "ed-pin-paste": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        const raw = ((document.getElementById("ed-pin-paste") || {}).value || "").trim();
        const label = ((document.getElementById("ed-pin-label") || {}).value || "").trim() || "Vị trí đã ghim";
        const parsed = h.parseCoordsOrMapLink(raw);
        if (!parsed) {
          h.toast("Không nhận ra tọa độ. Hãy dán dạng 39.9163, 116.3972 hoặc link Google Maps/Amap có tọa độ.");
          return;
        }
        if (parsed.shortLink) {
          h.toast("Link rút gọn không chứa sẵn tọa độ — hãy mở link trên trình duyệt rồi copy link đầy đủ (có @...) hoặc tọa độ.", 4500);
          return;
        }
        modals.syncDraftFromForm();
        const existing = h.getStopPins(ctx.draft).map((p) => ({
          id: p.legacy ? h.uid("pin") : p.id,
          label: p.label,
          lat: p.lat,
          lng: p.lng,
          savedAt: p.savedAt
        }));
        existing.push({
          id: h.uid("pin"),
          label,
          lat: parsed.lat,
          lng: parsed.lng,
          savedAt: new Date().toISOString()
        });
        ctx.draft.gpsPins = existing;
        ctx.draft.gps = existing[0];
        modals.renderStopEditor();
        h.toast(`Đã thêm ghim "${label}" (${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}).`);
        break;
      }
      case "ed-del-pin": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        const pid = el.getAttribute("data-pin-id");
        if (pid === "__legacy_gps__") {
          ctx.draft.gps = null;
        } else {
          ctx.draft.gpsPins = (ctx.draft.gpsPins || []).filter((p) => p.id !== pid);
          ctx.draft.gps = ctx.draft.gpsPins[0] || null;
        }
        modals.renderStopEditor();
        break;
      }
      case "ed-apply-kb": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        const pid = el.getAttribute("data-place-id");
        const place = store.getState().places.find((p) => p.id === pid);
        if (place) {
          store.applyPlaceToStop(ctx.draft, place, false);
          modals.renderStopEditor();
          h.toast("Đã nạp ghi chú & ảnh cũ từ Kho cá nhân.");
        }
        break;
      }
      case "ed-show-address-card": {
        modals.syncDraftFromForm();
        const ctx = modals.getEditorCtx();
        if (ctx) modals.openAddressCard(ctx.draft);
        break;
      }
      case "ed-copy-stop": {
        modals.syncDraftFromForm();
        const ctx = modals.getEditorCtx();
        if (ctx) await h.copyText(store.formatStopCopy(ctx.draft), "Đã copy thông tin điểm!");
        break;
      }
      case "ed-copy-map-link": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        await h.copyText(h.formatMapLinksCopy(ctx.draft), "Đã copy link bản đồ gửi nhóm Zalo!");
        break;
      }
      case "ed-export-ics": {
        const ctx = modals.getEditorCtx();
        if (!ctx || !tour) return;
        modals.syncDraftFromForm();
        exportStopAsIcs(tour, ctx.dayIndex, ctx.draft);
        break;
      }
      case "ed-toggle-shopping": {
        const ctx = modals.getEditorCtx();
        if (!ctx) return;
        modals.syncDraftFromForm();
        const tags = Array.isArray(ctx.draft.tags) ? ctx.draft.tags.slice() : [];
        const has = tags.some((x) => /shopping/i.test(x));
        ctx.draft.tags = has ? tags.filter((x) => !/shopping/i.test(x)) : [...tags, "Shopping bắt buộc"];
        modals.renderStopEditor();
        break;
      }
      case "ed-delete": {
        const ctx = modals.getEditorCtx();
        if (!ctx || ctx.isNew) return;
        if (!confirm(ctx.mode === "place" ? `Xóa "${ctx.draft.title}"? (Sẽ giữ tạm 30 ngày trong Thùng rác.)` : `Xóa "${ctx.draft.title}"?`)) return;
        store.pushUndo(`Xóa ${ctx.draft.title || "điểm"}`);
        if (ctx.mode === "place") {
          const orig = (store.getState().places || []).find((p) => p.id === ctx.draft.id) || ctx.draft;
          store.mutate((s) => {
            store.moveToTrash("place", orig);
            store.recordDeleted("places", ctx.draft.id);
            s.places = s.places.filter((p) => p.id !== ctx.draft.id);
          });
        } else if (tour) {
          store.mutate(() => {
            const d = tour.days[ctx.dayIndex];
            if (d) d.stops = d.stops.filter((x) => x.id !== ctx.draft.id);
          });
        }
        modals.closeModal();
        toastUndo(ctx.mode === "place" ? `Đã chuyển "${ctx.draft.title}" vào Thùng rác.` : `Đã xóa "${ctx.draft.title}".`);
        break;
      }

      /* --- Ops: Checklist --- */
      case "set-ops-sub":
        ui.opsSub = el.getAttribute("data-sub");
        renderApp();
        break;
      case "move-task": {
        if (!tour) return;
        const stg = el.getAttribute("data-stage");
        const idx = Number(el.getAttribute("data-index"));
        const dir = Number(el.getAttribute("data-dir"));
        const arr = tour.checklists[stg];
        if (!arr || idx + dir < 0 || idx + dir >= arr.length) return;
        store.mutate(() => {
          const [it] = arr.splice(idx, 1);
          arr.splice(idx + dir, 0, it);
        });
        break;
      }
      case "edit-task": {
        if (!tour) return;
        const stg = el.getAttribute("data-stage");
        const id = el.getAttribute("data-id");
        const item = (tour.checklists[stg] || []).find((x) => x.id === id);
        if (!item) return;
        const next = prompt("Sửa nội dung đầu việc:", item.text);
        if (next === null || !next.trim()) return;
        store.mutate(() => { item.text = next.trim(); });
        break;
      }
      case "delete-task": {
        if (!tour) return;
        const stg = el.getAttribute("data-stage");
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa đầu việc checklist");
        store.mutate(() => {
          tour.checklists[stg] = (tour.checklists[stg] || []).filter((x) => x.id !== id);
        });
        toastUndo("Đã xóa đầu việc.");
        break;
      }
      case "pin-task-template": {
        if (!tour) return;
        const stg = el.getAttribute("data-stage");
        const id = el.getAttribute("data-id");
        const item = (tour.checklists[stg] || []).find((x) => x.id === id);
        if (!item) return;
        let added = false;
        store.mutate((s) => {
          s.checklistTemplate = s.checklistTemplate || NK.db.defaultChecklistTemplate();
          const arr = Array.isArray(s.checklistTemplate[stg]) ? s.checklistTemplate[stg].slice() : [];
          const k = h.normalizeKey(item.text);
          const idx = arr.findIndex((t) => h.normalizeKey(t) === k);
          if (idx >= 0) {
            arr.splice(idx, 1);
            added = false;
          } else {
            arr.push(item.text);
            added = true;
          }
          s.checklistTemplate[stg] = arr;
          s.templateUpdatedAt = new Date().toISOString();
        });
        h.toast(added ? `Đã lưu "${item.text}" vào mẫu hệ thống!` : `Đã bỏ "${item.text}" khỏi mẫu hệ thống.`);
        break;
      }
      case "save-stage-template": {
        if (!tour) return;
        const stg = el.getAttribute("data-stage");
        const names = { pre: "Trước tour", during: "Trong tour", post: "Sau tour" };
        store.mutate((s) => {
          s.checklistTemplate = s.checklistTemplate || NK.db.defaultChecklistTemplate();
          s.checklistTemplate[stg] = (tour.checklists[stg] || []).map((x) => x.text);
          s.templateUpdatedAt = new Date().toISOString();
        });
        h.toast(`Đã lưu danh sách "${names[stg] || stg}" làm mẫu hệ thống!`);
        break;
      }
      case "save-checklist-template": {
        if (!tour) return;
        store.mutate((s) => {
          s.checklistTemplate = {
            pre: (tour.checklists.pre || []).map((x) => x.text),
            during: (tour.checklists.during || []).map((x) => x.text),
            post: (tour.checklists.post || []).map((x) => x.text)
          };
          s.templateUpdatedAt = new Date().toISOString();
        });
        h.toast("Đã lưu toàn bộ 3 giai đoạn làm mẫu hệ thống cho các tour sau!");
        break;
      }
      case "merge-checklist-template": {
        if (!tour) return;
        let addedCount = 0;
        store.mutate((s) => {
          const tpl = s.checklistTemplate || NK.db.defaultChecklistTemplate();
          ["pre", "during", "post"].forEach((k) => {
            const cur = tour.checklists[k] || [];
            const before = cur.length;
            const incoming = (tpl[k] || []).map((text) => ({ id: h.uid("tk"), text, done: false }));
            tour.checklists[k] = NK.db.mergeChecklistItems(cur, incoming);
            addedCount += tour.checklists[k].length - before;
          });
        });
        h.toast(addedCount > 0 ? `Đã bổ sung ${addedCount} mục mới từ mẫu hệ thống vào tour này.` : "Tour này đã có đủ toàn bộ mục trong mẫu hệ thống.");
        break;
      }
      case "apply-checklist-template": {
        if (!tour) return;
        if (!confirm("Thay thế toàn bộ checklist hiện tại của tour này bằng mẫu hệ thống? (Các dấu tick cũ sẽ bị xóa.)")) return;
        store.mutate((s) => {
          const tpl = s.checklistTemplate || NK.db.defaultChecklistTemplate();
          const mk = (arr) => (arr || []).map((text) => ({ id: h.uid("tk"), text, done: false }));
          tour.checklists = { pre: mk(tpl.pre), during: mk(tpl.during), post: mk(tpl.post) };
        });
        h.toast("Đã thay bằng mẫu hệ thống.");
        break;
      }

      /* --- Ops: Groups & Equipment --- */
      case "add-one-group": {
        if (!tour) return;
        store.mutate(() => {
          const n = tour.groups.length + 1;
          const rate = Number(tour.tipConfig && tour.tipConfig.ratePerPax) || 0;
          tour.groups.push({ id: h.uid("grp"), name: `Nhóm ${n}`, pax: 2, rooms: "", phone: "", note: "", boarded: false, tipPaid: false, tipAmount: 2 * rate, tipNote: "" });
        });
        break;
      }
      case "set-group-check-mode":
        ui.groupCheckMode = el.getAttribute("data-mode") || "board";
        renderApp();
        break;
      case "toggle-group-split": {
        if (!tour) return;
        const g = (tour.groups || []).find((x) => x.id === el.getAttribute("data-id"));
        if (!g) return;
        store.mutate(() => { g.splitOff = !g.splitOff; });
        h.toast(g.splitOff ? `Đã đánh dấu "${g.name}" tách đoàn (trừ khỏi sĩ số lên xe).` : `"${g.name}" đã quay lại đoàn.`);
        break;
      }
      case "clear-all-split": {
        if (!tour) return;
        store.pushUndo("Bỏ đánh dấu tách đoàn");
        store.mutate(() => { (tour.groups || []).forEach((g) => { g.splitOff = false; }); });
        toastUndo("Đã đưa tất cả nhóm quay lại sĩ số đoàn.");
        break;
      }
      case "copy-group-due": {
        if (!tour) return;
        const gid = el.getAttribute("data-id");
        const col = store.getGroupCollections(tour).find((c) => c.group.id === gid);
        if (!col) return;
        if (!col.hasDue) {
          h.toast("Nhóm này đã đóng đủ.");
          return;
        }
        const txt = [
          `Tổng các khoản cần thu — ${col.group.name}:`,
          ...col.items.map((x) => `• ${x}`),
          `Tổng cộng: ${store.formatCurMap(col.dueByCur)}${col.dueVnd > 0 ? ` (≈ ${h.fmtMoney(col.dueVnd, "VND")})` : ""}`
        ].join("\n");
        await h.copyText(txt, `Đã copy bảng thu cho ${col.group.name}!`);
        break;
      }
      case "delete-group": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        const g = (tour.groups || []).find((x) => x.id === id);
        store.pushUndo(`Xóa ${g ? g.name : "nhóm"}`);
        store.mutate(() => { tour.groups = tour.groups.filter((x) => x.id !== id); });
        toastUndo(`Đã xóa ${g ? g.name : "nhóm"}.`);
        break;
      }
      case "toggle-board-mode":
        ui.headcountByGroup = !ui.headcountByGroup;
        renderApp();
        break;
      case "reset-boarding": {
        if (!tour) return;
        const mode = ui.groupCheckMode || "board";
        const field = mode === "roomCard" ? "roomCardDone" : mode === "passport" ? "passportHeld" : "boarded";
        const lbl = mode === "roomCard" ? "thẻ phòng" : mode === "passport" ? "hộ chiếu" : "điểm danh lên xe";
        store.pushUndo(`Bỏ tick hết ${lbl}`);
        store.mutate(() => { tour.groups.forEach((g) => { g[field] = false; }); });
        toastUndo(`Đã bỏ tick hết mục ${lbl}.`);
        break;
      }
      case "toggle-special-guests":
        ui.specialGuestsOnly = !ui.specialGuestsOnly;
        renderApp();
        break;
      case "adj-equip": {
        if (!tour) return;
        const f = el.getAttribute("data-field");
        const delta = Number(el.getAttribute("data-delta")) || 0;
        store.mutate(() => {
          tour.equipment[f] = Math.max(0, (Number(tour.equipment[f]) || 0) + delta);
        });
        break;
      }

      /* --- Ops: Tips & Options --- */
      case "recalc-tip-amounts": {
        if (!tour) return;
        const rate = Number(tour.tipConfig && tour.tipConfig.ratePerPax) || 0;
        store.pushUndo("Tính lại mức Tip toàn đoàn");
        store.mutate(() => {
          tour.groups.forEach((g) => { g.tipAmount = (Number(g.pax) || 0) * rate; });
        });
        toastUndo("Đã tính lại số tiền Tip theo số khách từng nhóm.");
        break;
      }
      case "open-add-option":
        modals.openAddOptionModal();
        break;
      case "open-currency-modal":
        if (!tour) return;
        modals.openCurrencyModal(el.getAttribute("data-secondary") === "1");
        break;
      case "cur-preset-chip": {
        const val = String(el.getAttribute("data-val") || "").toUpperCase();
        const codeEl = document.getElementById("cur-new-code");
        const rateEl = document.getElementById("cur-new-rate");
        if (codeEl && val) codeEl.value = val;
        if (rateEl) { rateEl.focus(); rateEl.select(); }
        break;
      }
      case "cur-delete": {
        if (!tour) return;
        const cur = String(el.getAttribute("data-cur") || "").toUpperCase();
        const isSec = el.getAttribute("data-secondary") === "1";
        const pf = (tour.finance && tour.finance.primaryForeign) || "RMB";
        if (!cur || cur === "VND" || cur === "USD" || cur === pf || (NK.DEFAULT_CURRENCIES || []).includes(cur)) return;
        store.pushUndo(`Xóa loại tiền ${cur}`);
        store.mutate((s) => {
          if (tour.finance && tour.finance.rates) delete tour.finance.rates[cur];
          if (tour.finance && Array.isArray(tour.finance.bagCurrencies)) {
            tour.finance.bagCurrencies = tour.finance.bagCurrencies.filter((c) => c !== cur);
          }
          if (s.customRates && typeof s.customRates === "object") {
            delete s.customRates[cur];
          }
        });
        const optSel = document.getElementById("opt-currency-select");
        if (optSel) {
          const prev = optSel.value;
          const list = store.getTourCurrencies(tour);
          const next = list.includes(prev) ? prev : pf;
          optSel.innerHTML = list.map((c) => `<option value="${h.esc(c)}" ${c === next ? "selected" : ""}>${h.esc(c)}</option>`).join("");
        }
        modals.openCurrencyModal(isSec);
        const stillUsed = store.getTourCurrencies(tour).includes(cur);
        toastUndo(stillUsed
          ? `Đã bỏ tỷ giá mặc định của ${cur} (vẫn hiện vì có khoản đang dùng).`
          : `Đã xóa loại tiền ${cur}.`);
        break;
      }
      case "delete-option": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        if (!confirm("Xóa Option Tour này?")) return;
        store.pushUndo("Xóa Option Tour");
        store.mutate(() => { tour.options = tour.options.filter((o) => o.id !== id); });
        toastUndo("Đã xóa Option Tour.");
        break;
      }

      /* --- Finance --- */
      case "toggle-settled":
        if (!tour) return;
        store.mutate(() => { tour.finance.settled = !tour.finance.settled; });
        if (tour.finance.settled) {
          h.toast("Đã đánh dấu Đã quyết toán.", {
            duration: 8000,
            actionLabel: "Sao lưu tour",
            onAction: () => {
              const btn = document.createElement("button");
              btn.setAttribute("data-action", "export-tour-json");
              btn.setAttribute("data-id", tour.id);
              document.body.appendChild(btn);
              btn.click();
              btn.remove();
            }
          });
        } else {
          h.toast("Đã chuyển về Chưa quyết toán.");
        }
        break;
      case "set-expense-cat": {
        ui.expenseCat = el.getAttribute("data-cat");
        document.querySelectorAll('[data-action="set-expense-cat"]').forEach((btn) => {
          const c = btn.getAttribute("data-cat");
          btn.classList.toggle("selected", c === ui.expenseCat && c !== "income");
          btn.classList.toggle("selected-success", c === ui.expenseCat && c === "income");
        });
        break;
      }
      case "voice-expense":
        toggleVoiceExpense();
        break;
      case "clear-expense-photo":
        ui.pendingExpensePhotoId = null;
        renderApp();
        break;
      case "set-expense-filter":
        ui.expenseFilter = el.getAttribute("data-filter");
        renderApp();
        break;
      case "toggle-expense-day-filter":
        ui.expenseDayFilter = ui.expenseDayFilter === "all" ? "active" : "all";
        renderApp();
        break;
      case "set-expense-pay": {
        ui.expensePayMethod = el.getAttribute("data-val") === "digital" ? "digital" : "cash";
        document.querySelectorAll('[data-action="set-expense-pay"]').forEach((btn) => {
          btn.classList.toggle("selected", btn.getAttribute("data-val") === ui.expensePayMethod);
        });
        break;
      }
      case "toggle-advance-settled": {
        if (!tour) return;
        const exp = (tour.finance.expenses || []).find((x) => x.id === el.getAttribute("data-id"));
        if (!exp) return;
        store.pushUndo("Đổi trạng thái ứng hộ");
        store.mutate(() => { exp.advanceSettled = !exp.advanceSettled; });
        toastUndo(exp.advanceSettled ? `Đã thu lại khoản ứng hộ "${exp.note}".` : `Chuyển "${exp.note}" về Chờ thu.`);
        break;
      }
      case "open-edit-expense":
        modals.openEditExpenseModal(el.getAttribute("data-id"));
        break;
      case "pull-tip-option-income": {
        if (!tour) return;
        NK.ui.financeDetailsOpen = true;
        const inc = store.getTipOptionIncome(tour);
        store.pushUndo("Lấy thu nhập từ Tip & Option");
        store.mutate(() => {
          tour.finance.incomeTipVnd = inc.tipVnd;
          tour.finance.incomeOtherVnd = inc.optionVnd;
        });
        toastUndo(`Đã cập nhật Tip (${h.fmtMoney(inc.tipVnd, "VND")}) & Option (${h.fmtMoney(inc.optionVnd, "VND")}).`);
        break;
      }
      case "export-expenses-csv": {
        if (!tour) return;
        const csv = store.generateExpensesCsv(tour);
        h.downloadFile(`Chi-tieu_${h.slugify(tour.title)}_${tour.departureDate || h.todayIso()}.csv`, csv, "text/csv;charset=utf-8");
        h.toast("Đã xuất sổ chi tiêu (.csv) — mở trực tiếp bằng Excel / Google Sheets!");
        break;
      }
      case "delete-expense": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        const exp = (tour.finance.expenses || []).find((x) => x.id === id);
        store.pushUndo(`Xóa khoản ${exp ? exp.note : "chi tiêu"}`);
        store.mutate(() => { tour.finance.expenses = tour.finance.expenses.filter((x) => x.id !== id); });
        toastUndo(`Đã xóa khoản "${exp ? exp.note : "chi tiêu"}".`);
        break;
      }
      case "copy-tour-expenses":
        if (!tour) return;
        await h.copyText(store.formatTourExpensesCopy(tour), "Đã copy danh sách Chi cho Đoàn (không lẫn tiền cá nhân)!");
        break;

      /* --- Vault --- */
      case "set-vault-sub":
        ui.vaultSub = el.getAttribute("data-sub");
        renderApp();
        break;
      case "kb-type":
        ui.kbTypeFilter = el.getAttribute("data-val");
        renderApp();
        break;
      case "kb-toggle-routes":
        ui.kbViewMode = ui.kbViewMode === "routes" ? "list" : "routes";
        renderApp();
        break;
      case "open-add-place":
        modals.openStopEditor("place", 0, null, "sight");
        break;
      case "open-place":
        modals.openStopEditor("place", 0, el.getAttribute("data-id"));
        break;
      case "copy-place": {
        const p = store.getState().places.find((x) => x.id === el.getAttribute("data-id"));
        if (p) await h.copyText(store.formatStopCopy(p), "Đã copy thông tin địa điểm!");
        break;
      }
      case "open-add-incident":
        modals.openAddIncidentModal();
        break;
      case "copy-incident": {
        if (!tour) return;
        const inc = (tour.incidents || []).find((x) => x.id === el.getAttribute("data-id"));
        if (inc) await h.copyText(store.formatIncidentCopy(inc, tour), "Đã copy nội dung sự cố!");
        break;
      }
      case "delete-incident": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa sự cố");
        store.mutate(() => { tour.incidents = (tour.incidents || []).filter((x) => x.id !== id); });
        toastUndo("Đã xóa sự cố.");
        break;
      }
      case "set-vehicle-rating":
        if (!tour) return;
        store.mutate(() => { tour.postReview.vehicleRating = Number(el.getAttribute("data-val")) || 0; });
        break;
      case "copy-tour-md":
        if (!tour) return;
        await h.copyText(store.generateTourMarkdown(tour), "Đã copy toàn bộ bản tổng hợp tour!");
        break;
      case "export-tour-json": {
        const tid = el.getAttribute("data-id");
        const target = (tid ? store.getState().tours.find((x) => x.id === tid) : tour) || tour;
        if (!target) return;
        const pIds = store.collectTourPhotoIds(target);
        if (pIds.length) h.toast(`Đang đóng gói ${pIds.length} ảnh...`);
        const photos = await NK.db.getAllPhotos(pIds);
        const payload = {
          format: "nhat-ky-hdv-tour-v1",
          exportedAt: new Date().toISOString(),
          tour: target,
          photos
        };
        h.downloadFile(
          `Ho-so-tour_${h.slugify(target.title)}_${target.departureDate || h.todayIso()}.json`,
          JSON.stringify(payload),
          "application/json"
        );
        store.mutate((s) => { s.lastBackupAt = new Date().toISOString(); }, true);
        h.toast(`Đã xuất hồ sơ riêng tour "${target.title}" (.json, ${pIds.length} ảnh).`);
        break;
      }
      case "export-tour-html": {
        const tid = el.getAttribute("data-id");
        const target = (tid ? store.getState().tours.find((x) => x.id === tid) : tour) || tour;
        if (!target) return;
        const pIds = store.collectTourPhotoIds(target);
        if (pIds.length) h.toast(`Đang nhúng ${pIds.length} ảnh vào file HTML...`);
        const photos = await NK.db.getAllPhotos(pIds);
        const htmlDoc = store.generateTourHtml(target, photos);
        h.downloadFile(
          `Nhat-ky_${h.slugify(target.title)}_${target.departureDate || h.todayIso()}.html`,
          htmlDoc,
          "text/html;charset=utf-8"
        );
        h.toast(`Đã xuất file đọc HTML kèm ${pIds.length} ảnh — nhấp đúp để mở đọc hoặc in PDF!`);
        break;
      }
      case "export-tour-md":
        if (!tour) return;
        h.downloadFile(
          `Nhat-ky_${h.slugify(tour.title)}_${tour.departureDate || h.todayIso()}.md`,
          store.generateTourMarkdown(tour),
          "text/markdown;charset=utf-8"
        );
        h.toast("Đã tải file Markdown (.md).");
        break;
      case "photo-scope":
        ui.photoScope = el.getAttribute("data-val");
        renderApp();
        break;
      case "photo-filter":
        ui.photoFilter = el.getAttribute("data-val");
        renderApp();
        break;
      case "open-add-contact":
        modals.openAddContactModal();
        break;
      case "delete-contact": {
        const id = el.getAttribute("data-id");
        store.pushUndo("Xóa đầu mối danh bạ");
        store.mutate((s) => {
          store.recordDeleted("contacts", id);
          s.trustedContacts = (s.trustedContacts || []).filter((c) => c.id !== id);
        });
        toastUndo("Đã xóa khỏi danh bạ tin cậy.");
        break;
      }
      case "restore-pre-import": {
        const rec = await NK.db.loadPreImportBackup();
        if (!rec || !rec.state) {
          h.toast("Không tìm thấy bản dự phòng trước khi nhập.");
          return;
        }
        if (!confirm(`Khôi phục toàn bộ dữ liệu về thời điểm ${h.fmtDateTime(rec.savedAt)} (trước lần nhập JSON gần nhất)?`)) return;
        store.pushUndo("Khôi phục bản trước khi nhập");
        const next = h.cloneDeep(rec.state);
        NK.db.migrateStateIfNeeded(next);
        store.setState(next);
        await store.saveNow();
        toastUndo("Đã khôi phục bản dự phòng trước khi nhập!");
        break;
      }
      case "cleanup-old-photos": {
        const s = store.getState();
        const endedIds = new Set(store.collectEndedOrphanPhotoIds(s));
        const liveIds = new Set(store.collectAllPhotoIds(s));
        const storedIds = await NK.db.listAllPhotoIds();
        storedIds.forEach((pid) => { if (!liveIds.has(pid)) endedIds.add(pid); });
        const list = Array.from(endedIds);
        if (!list.length) {
          h.toast("Không có ảnh thừa hoặc ảnh tour đã quyết toán nào cần dọn.");
          return;
        }
        if (!confirm(`Xóa cục bộ ${list.length} ảnh thừa / ảnh chỉ thuộc tour đã kết thúc và đã quyết toán? (Không ảnh hưởng tour đang mở, tour sắp đi hay Kho cá nhân.)`)) return;
        for (const pid of list) await NK.db.deletePhoto(pid);
        await refreshStorageStats();
        h.toast(`Đã dọn ${list.length} ảnh khỏi bộ nhớ máy.`);
        break;
      }
      case "trash-restore": {
        const id = el.getAttribute("data-id");
        store.pushUndo("Khôi phục từ Thùng rác");
        let restored = null;
        store.mutate(() => { restored = store.restoreFromTrash(id); });
        if (restored) toastUndo(`Đã khôi phục "${restored.label}".`);
        break;
      }
      case "trash-delete": {
        const id = el.getAttribute("data-id");
        if (!confirm("Xóa vĩnh viễn mục này khỏi Thùng rác?")) return;
        store.pushUndo("Xóa vĩnh viễn mục thùng rác");
        store.mutate(() => { store.deleteFromTrash(id); });
        toastUndo("Đã xóa khỏi Thùng rác.");
        break;
      }
      case "trash-empty": {
        if (!confirm("Dọn sạch toàn bộ Thùng rác?")) return;
        store.pushUndo("Dọn sạch Thùng rác");
        store.mutate((s) => { s.trash = []; });
        toastUndo("Đã dọn sạch Thùng rác.");
        break;
      }
      case "annotate-photo": {
        const pid = el.getAttribute("data-photo-id");
        const cap = el.getAttribute("data-caption") || "";
        if (pid) await modals.openPhotoAnnotateModal(pid, cap);
        break;
      }
      case "ann-tool":
        modals.setAnnotateTool(el.getAttribute("data-tool") || "circle");
        break;
      case "ann-color":
        modals.setAnnotateColor(el.getAttribute("data-color") || "#EF4444");
        break;
      case "ann-undo":
        modals.undoAnnotateStroke();
        break;
      case "ann-save": {
        const actx = modals.getAnnotateCtx();
        if (!actx || !actx.canvas) return;
        const { photoId, prevDataUrl, canvas } = actx;
        const nextUrl = canvas.toDataURL("image/jpeg", 0.80);
        await NK.db.savePhoto(photoId, nextUrl);
        if (NK.sync && NK.sync.markPhotoDirty) NK.sync.markPhotoDirty(photoId);
        refreshPhotoElementsById(photoId, nextUrl);
        modals.closeModal(true);
        h.toast("Đã lưu ảnh đánh dấu!", {
          duration: 9000,
          actionLabel: "Hoàn tác",
          onAction: async () => {
            await NK.db.savePhoto(photoId, prevDataUrl);
            if (NK.sync && NK.sync.markPhotoDirty) NK.sync.markPhotoDirty(photoId);
            refreshPhotoElementsById(photoId, prevDataUrl);
            h.toast("Đã hoàn tác nét vẽ trên ảnh.");
          }
        });
        break;
      }
      /* --- Cloud Sync Actions --- */
      case "sync-paste-code": {
        const inp = document.getElementById("sync-quick-code");
        const decoded = NK.sync.decodeQuickCode(inp ? inp.value : "");
        if (!decoded) {
          h.toast("Mã cấu hình không hợp lệ (phải bắt đầu bằng NKSYNC:...).");
          return;
        }
        NK.sync.saveConfig(Object.assign(NK.sync.loadConfig(), decoded));
        const uEl = document.getElementById("sync-url");
        const kEl = document.getElementById("sync-key");
        const eEl = document.getElementById("sync-email");
        const pEl = document.getElementById("sync-pass");
        if (uEl) uEl.value = decoded.url;
        if (kEl) kEl.value = decoded.anonKey;
        if (eEl) eEl.value = decoded.email;
        if (pEl) pEl.focus();
        h.toast("Đã áp dụng cấu hình — hãy nhập mật khẩu rồi bấm Đăng nhập!");
        break;
      }
      case "sync-save-cfg": {
        const url = (document.getElementById("sync-url") || {}).value || "";
        const anonKey = (document.getElementById("sync-key") || {}).value || "";
        const email = (document.getElementById("sync-email") || {}).value || "";
        NK.sync.saveConfig(Object.assign(NK.sync.loadConfig(), { url, anonKey, email }));
        h.toast("Đã lưu Project URL & Anon Key.");
        break;
      }
      case "sync-sign-in":
      case "sync-sign-up": {
        const url = ((document.getElementById("sync-url") || {}).value || "").trim();
        const anonKey = ((document.getElementById("sync-key") || {}).value || "").trim();
        const email = ((document.getElementById("sync-email") || {}).value || "").trim();
        const password = (document.getElementById("sync-pass") || {}).value || "";
        if (!url || !anonKey || !email || password.length < 6) {
          h.toast("Vui lòng nhập đủ Project URL, Anon Key, Email và Mật khẩu (≥ 6 ký tự).");
          return;
        }
        NK.sync.saveConfig(Object.assign(NK.sync.loadConfig(), { url, anonKey, email }));
        try {
          if (action === "sync-sign-up") {
            const res = await NK.sync.signUp(email, password);
            if (res.needsConfirm) {
              h.toast("Đã gửi email xác nhận! Hãy mở hòm thư bấm xác nhận rồi quay lại đăng nhập.", 6000);
              return;
            }
            h.toast("Đã tạo tài khoản thành công! Đang đồng bộ...");
          } else {
            await NK.sync.signIn(email, password);
            h.toast("Đăng nhập thành công! Đang đồng bộ...");
          }
          renderApp();
          await NK.sync.syncNow("merge", false);
        } catch (err) {
          h.toast("Lỗi: " + (err && err.message ? err.message : "Không thể kết nối"), 5000);
        }
        break;
      }
      case "sync-now":
        await NK.sync.syncNow("merge", false);
        break;
      case "sync-push-force":
        if (!confirm("Đẩy toàn bộ dữ liệu trên máy này lên đám mây và GHI ĐÈ bản trên mây?")) return;
        await NK.sync.syncNow("push", false);
        break;
      case "sync-pull-force":
        if (!confirm("Tải toàn bộ dữ liệu từ đám mây về và GHI ĐÈ dữ liệu trên máy này?")) return;
        await NK.sync.syncNow("pull", false);
        break;
      case "sync-copy-code": {
        const code = NK.sync.encodeQuickCode();
        if (!code) {
          h.toast("Chưa có URL/Key để copy.");
          return;
        }
        await h.copyText(code, "Đã copy mã cấu hình (KHÔNG kèm mật khẩu) — dán vào điện thoại!");
        break;
      }
      case "sync-sign-out":
        if (!confirm("Đăng xuất đồng bộ đám mây trên máy này? (Dữ liệu đã lưu trên máy vẫn giữ nguyên.)")) return;
        await NK.sync.signOut();
        renderApp();
        h.toast("Đã đăng xuất.");
        break;
      case "export-full-backup": {
        const s = store.getState();
        const incPhotos = document.getElementById("backup-include-photos");
        const include = !incPhotos || incPhotos.checked;
        let photos = {};
        if (include) {
          h.toast("Đang đóng gói ảnh sao lưu...");
          photos = await NK.db.getAllPhotos(store.collectAllPhotoIds(s));
        }
        const payload = {
          format: "nhat-ky-hdv-backup-v1",
          exportedAt: new Date().toISOString(),
          state: s,
          photos
        };
        h.downloadFile(`Sao-luu_Nhat-ky-HDV_${h.todayIso()}.json`, JSON.stringify(payload), "application/json");
        store.mutate((st) => { st.lastBackupAt = new Date().toISOString(); }, true);
        h.toast("Đã xuất file sao lưu đầy đủ (.json).");
        break;
      }
      case "reset-all-data": {
        if (!confirm("CẢNH BÁO: Xóa sạch toàn bộ tour, kho điểm và chi tiêu trên máy này? Hãy chắc chắn bạn đã xuất file sao lưu trước.")) return;
        const fresh = {
          version: 1,
          checklistSeedV2: true,
          activeTourId: null,
          theme: store.getState().theme || "light",
          checklistTemplate: NK.db.defaultChecklistTemplate(),
          tours: [],
          places: [],
          trustedContacts: []
        };
        store.setState(fresh);
        await store.saveNow();
        ui.tab = "today";
        renderApp();
        h.toast("Đã xóa sạch dữ liệu.");
        break;
      }

      /* --- Global Search navigation --- */
      case "gs-open-place": {
        const id = el.getAttribute("data-id");
        modals.closeModal();
        modals.openStopEditor("place", 0, id);
        break;
      }
      case "gs-open-stop": {
        const tid = el.getAttribute("data-tour");
        const di = Number(el.getAttribute("data-day")) || 0;
        const sid = el.getAttribute("data-stop");
        store.mutate((s) => {
          s.activeTourId = tid;
          const t = s.tours.find((x) => x.id === tid);
          if (t) t.activeDayIndex = di;
        });
        modals.closeModal();
        ui.tab = "itinerary";
        renderApp();
        modals.openStopEditor("stop", di, sid);
        break;
      }
      case "gs-go-tab": {
        const tid = el.getAttribute("data-tour");
        const tab = el.getAttribute("data-tab");
        const sub = el.getAttribute("data-sub");
        if (tid) store.mutate((s) => { s.activeTourId = tid; });
        ui.tab = tab;
        if (tab === "ops" && sub) ui.opsSub = sub;
        if (tab === "vault" && sub) ui.vaultSub = sub;
        modals.closeModal();
        renderApp();
        break;
      }

      /* --- Lightbox & Modal Close --- */
      case "open-lightbox":
        modals.openLightbox(el.getAttribute("data-photo-id"), el.getAttribute("data-caption"));
        break;
      case "close-lightbox":
        modals.closeLightbox();
        break;
      case "close-modal":
        modals.closeModal(false);
        break;
      case "close-secondary-modal":
        modals.closeModal(true);
        break;
    }
  });

  /* ---------- Change & Input Delegation ---------- */
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.id === "exp-smart") {
      applySmartExpenseToInputs(el.value);
      return;
    }
    const action = el.getAttribute("data-action");
    if (!action) return;
    const store = NK.store;
    const tour = store.getActiveTour();

    if (action === "kb-search") {
      NK.ui.kbQuery = el.value;
      const pos = el.selectionStart;
      renderApp();
      const next = document.querySelector('[data-action="kb-search"]');
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
    } else if (action === "update-post-review" && tour) {
      store.mutate(() => { tour.postReview[el.getAttribute("data-field")] = el.value; }, true);
      const box = document.querySelector(".summary-box");
      if (box) box.textContent = store.generateTourMarkdown(tour);
    } else if (action === "update-group-field" && tour) {
      const g = tour.groups.find((x) => x.id === el.getAttribute("data-id"));
      const f = el.getAttribute("data-field");
      if (g) {
        store.mutate(() => {
          g[f] = (f === "pax" || f === "tipAmount") ? (Number(el.value) || 0) : el.value;
        }, true);
      }
    } else if (action === "update-tour-note" && tour) {
      const f = el.getAttribute("data-field");
      store.mutate(() => { tour[f] = el.value; }, true);
    } else if (action === "update-daily-cash-note" && tour) {
      const di = Number(el.getAttribute("data-day")) || 0;
      store.mutate(() => {
        tour.dailyCashNotes = tour.dailyCashNotes || {};
        tour.dailyCashNotes[di] = el.value;
      }, true);
    } else if (action === "update-group-photo" && tour) {
      const f = el.getAttribute("data-field");
      store.mutate(() => {
        tour.groupPhotoPlan = Object.assign({ dayIndex: 0, note: "", done: false }, tour.groupPhotoPlan || {});
        tour.groupPhotoPlan[f] = f === "dayIndex" ? (Number(el.value) || 0) : el.value;
      }, true);
    } else if (action === "update-equip-field" && tour) {
      store.mutate(() => { tour.equipment[el.getAttribute("data-field")] = el.value; }, true);
    } else if (action === "rename-quick-doc" && tour) {
      const p = (tour.quickDocs || []).find((x) => x.id === el.getAttribute("data-photo-id"));
      if (p) store.mutate(() => { p.caption = el.value; }, true);
    } else if (action === "ed-photo-caption") {
      const ctx = NK.modals.getEditorCtx();
      if (ctx) {
        const p = (ctx.draft.photos || []).find((x) => x.id === el.getAttribute("data-photo-id"));
        if (p) p.caption = el.value;
      }
    }
  });

  document.addEventListener("change", async (e) => {
    const el = e.target;
    if (el && (el.id === "exp-amount" || (el.name === "amount" && el.closest("#edit-exp-form")))) {
      if (/[+\-*/×÷()]/.test(String(el.value || ""))) {
        const calc = NK.h.evalSimpleAmount(el.value);
        if (calc > 0) el.value = String(calc);
      }
      return;
    }
    const action = el.getAttribute("data-action");
    if (!action) return;
    const store = NK.store;
    const h = NK.h;
    const tour = store.getActiveTour();

    switch (action) {
      case "sync-toggle-auto":
        NK.sync.saveConfig(Object.assign(NK.sync.loadConfig(), { autoSync: el.checked }));
        h.toast(el.checked ? "Đã bật tự động đồng bộ." : "Đã tắt tự động đồng bộ (chỉ đồng bộ khi bấm tay).");
        break;
      case "toggle-task": {
        if (!tour) return;
        const stg = el.getAttribute("data-stage");
        const id = el.getAttribute("data-id");
        const item = (tour.checklists[stg] || []).find((x) => x.id === id);
        if (item) store.mutate(() => { item.done = el.checked; });
        break;
      }
      case "toggle-quick-note": {
        if (!tour) return;
        const id = el.getAttribute("data-id");
        const refresh = el.getAttribute("data-refresh-modal");
        const n = (tour.quickNotes || []).find((x) => x.id === id);
        if (n) store.mutate(() => { n.done = el.checked; });
        if (refresh === "qn") NK.modals.openQuickNoteModal();
        break;
      }
      case "toggle-group-boarded": {
        if (!tour) return;
        const g = tour.groups.find((x) => x.id === el.getAttribute("data-id"));
        const mode = NK.ui.groupCheckMode || "board";
        const field = mode === "roomCard" ? "roomCardDone" : mode === "passport" ? "passportHeld" : "boarded";
        if (g) store.mutate(() => { g[field] = el.checked; });
        break;
      }
      case "toggle-expense-advance": {
        const smartVal = (document.getElementById("exp-smart") || {}).value || "";
        const amtVal = (document.getElementById("exp-amount") || {}).value || "";
        const curVal = (document.getElementById("exp-currency") || {}).value || "";
        const noteVal = (document.getElementById("exp-note") || {}).value || "";
        NK.ui.expenseIsAdvance = Boolean(el.checked);
        renderApp();
        const sEl = document.getElementById("exp-smart"); if (sEl) sEl.value = smartVal;
        const aEl = document.getElementById("exp-amount"); if (aEl) aEl.value = amtVal;
        const cEl = document.getElementById("exp-currency"); if (cEl && curVal) cEl.value = curVal;
        const nEl = document.getElementById("exp-note"); if (nEl) nEl.value = noteVal;
        break;
      }
      case "toggle-group-tip": {
        if (!tour) return;
        const g = tour.groups.find((x) => x.id === el.getAttribute("data-id"));
        if (g) store.mutate(() => { g.tipPaid = el.checked; });
        break;
      }
      case "update-group-field": {
        const f = el.getAttribute("data-field");
        if (el.tagName === "SELECT" && tour) {
          const g = tour.groups.find((x) => x.id === el.getAttribute("data-id"));
          if (g) store.mutate(() => { g[f] = el.value; }, true);
        }
        // Re-render on blur/change for numeric totals (pax, tipAmount)
        if (f === "pax" || f === "tipAmount") renderApp();
        break;
      }
      case "upload-bus-photo": {
        const file = el.files && el.files[0];
        if (!file || !tour) return;
        try {
          const { dataUrl } = await h.compressImage(file, 1280, 0.72);
          const pid = h.uid("ph");
          await NK.db.savePhoto(pid, dataUrl);
          store.mutate(() => { tour.contacts.busPhotoId = pid; });
          h.toast("Đã lưu ảnh biển số / vị trí bãi xe!");
        } catch (err) {
          h.toast("Không lưu được ảnh: " + err.message);
        }
        el.value = "";
        break;
      }
      case "update-group-photo": {
        if (!tour) return;
        const f = el.getAttribute("data-field");
        store.mutate(() => {
          tour.groupPhotoPlan = Object.assign({ dayIndex: 0, note: "", done: false }, tour.groupPhotoPlan || {});
          tour.groupPhotoPlan[f] = f === "dayIndex" ? (Number(el.value) || 0) : el.value;
        });
        break;
      }
      case "toggle-group-photo-done": {
        if (!tour) return;
        store.mutate(() => {
          tour.groupPhotoPlan = Object.assign({ dayIndex: 0, note: "", done: false }, tour.groupPhotoPlan || {});
          tour.groupPhotoPlan.done = Boolean(el.checked);
        });
        break;
      }
      case "toggle-held-item": {
        if (!tour) return;
        const it = (tour.heldItems || []).find((x) => x.id === el.getAttribute("data-id"));
        if (it) store.mutate(() => { it.done = Boolean(el.checked); });
        break;
      }
      case "toggle-deposit": {
        if (!tour) return;
        const dep = (tour.deposits || []).find((x) => x.id === el.getAttribute("data-id"));
        if (dep) store.mutate(() => { dep.returned = Boolean(el.checked); });
        break;
      }
      case "toggle-quick-sweep": {
        if (!tour) return;
        const idx = Number(el.getAttribute("data-index"));
        store.mutate(() => {
          const arr = Array.isArray(tour.quickSweep) ? tour.quickSweep.slice() : [];
          const i = arr.indexOf(idx);
          if (el.checked && i < 0) arr.push(idx);
          if (!el.checked && i >= 0) arr.splice(i, 1);
          tour.quickSweep = arr;
        });
        break;
      }
      case "toggle-group-flag": {
        if (!tour) return;
        const g = (tour.groups || []).find((x) => x.id === el.getAttribute("data-id"));
        const f = el.getAttribute("data-field");
        if (g && f) store.mutate(() => { g[f] = Boolean(el.checked); });
        break;
      }
      case "toggle-large-text":
        store.mutate((s) => { s.largeText = Boolean(el.checked); });
        break;
      case "update-tip-config": {
        if (!tour) return;
        const f = el.getAttribute("data-field");
        store.mutate(() => {
          tour.tipConfig[f] = f === "currency" ? el.value : (Number(el.value) || 0);
        });
        break;
      }
      case "toggle-opt-join": {
        if (!tour) return;
        const opt = tour.options.find((o) => o.id === el.getAttribute("data-opt"));
        const gid = el.getAttribute("data-group");
        const grp = tour.groups.find((g) => g.id === gid);
        if (!opt) return;
        store.mutate(() => {
          opt.entries = opt.entries || {};
          const cur = opt.entries[gid] || { joined: false, pax: (grp && grp.pax) || 0, paid: false };
          cur.joined = el.checked;
          if (cur.joined && !cur.pax && grp) cur.pax = grp.pax;
          opt.entries[gid] = cur;
        });
        break;
      }
      case "update-opt-pax": {
        if (!tour) return;
        const opt = tour.options.find((o) => o.id === el.getAttribute("data-opt"));
        const gid = el.getAttribute("data-group");
        if (opt && opt.entries && opt.entries[gid]) {
          store.mutate(() => { opt.entries[gid].pax = Math.max(0, Number(el.value) || 0); });
        }
        break;
      }
      case "toggle-opt-paid": {
        if (!tour) return;
        const opt = tour.options.find((o) => o.id === el.getAttribute("data-opt"));
        const gid = el.getAttribute("data-group");
        if (opt && opt.entries && opt.entries[gid]) {
          store.mutate(() => { opt.entries[gid].paid = el.checked; });
        }
        break;
      }
      case "update-cash": {
        if (!tour) return;
        NK.ui.financeDetailsOpen = true;
        const bag = el.getAttribute("data-bag");
        const cur = el.getAttribute("data-cur");
        store.mutate(() => {
          tour.finance[bag] = tour.finance[bag] || {};
          tour.finance[bag][cur] = Math.max(0, Number(el.value) || 0);
        });
        break;
      }
      case "update-finance-field": {
        if (!tour) return;
        NK.ui.financeDetailsOpen = true;
        const f = el.getAttribute("data-field");
        store.mutate(() => {
          tour.finance[f] = f === "primaryForeign" ? el.value : (Number(el.value) || 0);
        });
        break;
      }
      case "update-rate": {
        if (!tour) return;
        NK.ui.financeDetailsOpen = true;
        const cur = el.getAttribute("data-cur");
        store.mutate(() => {
          tour.finance.rates = tour.finance.rates || {};
          tour.finance.rates[cur] = Math.max(0, Number(el.value) || 0);
          tour.finance.ratesUpdatedAt = new Date().toISOString();
        });
        break;
      }
      case "cur-toggle-bag": {
        if (!tour) return;
        const cur = String(el.getAttribute("data-cur") || "").toUpperCase();
        const pf = (tour.finance && tour.finance.primaryForeign) || "RMB";
        if (!cur || cur === "VND" || cur === "USD" || cur === pf) return;
        const checked = Boolean(el.checked);
        store.mutate(() => {
          const list = Array.isArray(tour.finance.bagCurrencies) ? tour.finance.bagCurrencies.slice() : [];
          const has = list.includes(cur);
          if (checked && !has) list.push(cur);
          if (!checked && has) {
            tour.finance.bagCurrencies = list.filter((c) => c !== cur);
          } else {
            tour.finance.bagCurrencies = list;
          }
        });
        break;
      }
      case "kb-city":
        NK.ui.kbCityFilter = el.value;
        renderApp();
        break;
      case "kb-pref":
        NK.ui.kbPrefFilter = el.value;
        renderApp();
        break;
      case "contact-city":
        NK.ui.contactCityFilter = el.value;
        renderApp();
        break;
      case "move-stop-day": {
        const fromDay = Number(el.getAttribute("data-day"));
        const sIdx = Number(el.getAttribute("data-index"));
        const toDay = Number(el.value);
        if (fromDay !== toDay) NK.modals.openMoveDayReasonModal(fromDay, sIdx, toDay);
        break;
      }
      case "zalo-change-day": {
        const ta = document.getElementById("zalo-text");
        if (ta && tour) ta.value = store.generateZaloBrief(tour, Number(el.value) || 0);
        break;
      }
      case "upload-quick-doc": {
        if (!tour || !el.files.length) return;
        const added = await handleFilesToPhotoIds(el.files, "");
        store.mutate(() => {
          tour.quickDocs = (tour.quickDocs || []).concat(added);
        });
        el.value = "";
        h.toast(`Đã thêm ${added.length} ảnh tài liệu nóng.`);
        break;
      }
      case "upload-expense-photo": {
        if (!el.files.length) return;
        const added = await handleFilesToPhotoIds([el.files[0]], "Hóa đơn");
        if (added[0]) {
          const snap = {
            smart: (document.getElementById("exp-smart") || {}).value || "",
            amount: (document.getElementById("exp-amount") || {}).value || "",
            currency: (document.getElementById("exp-currency") || {}).value || "",
            note: (document.getElementById("exp-note") || {}).value || ""
          };
          NK.ui.pendingExpensePhotoId = added[0].id;
          renderApp();
          if (document.getElementById("exp-smart")) document.getElementById("exp-smart").value = snap.smart;
          if (document.getElementById("exp-amount")) document.getElementById("exp-amount").value = snap.amount;
          if (document.getElementById("exp-currency") && snap.currency) document.getElementById("exp-currency").value = snap.currency;
          if (document.getElementById("exp-note")) document.getElementById("exp-note").value = snap.note;
          h.toast("Đã gắn ảnh hóa đơn.");
        }
        el.value = "";
        break;
      }
      case "ed-upload-photos": {
        const ctx = NK.modals.getEditorCtx();
        if (!ctx || !el.files.length) return;
        NK.modals.syncDraftFromForm();
        const added = await handleFilesToPhotoIds(el.files, ctx.pendingPhotoCaption || "");
        ctx.draft.photos = (ctx.draft.photos || []).concat(added);
        ctx.pendingPhotoCaption = "";
        el.value = "";
        NK.modals.renderStopEditor();
        h.toast(`Đã thêm ${added.length} ảnh (đã tự nén nhẹ).`);
        break;
      }
      case "tc-json-file": {
        const file = el.files && el.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const json = JSON.parse(text);
          const info = h.inspectJsonFile(json, file.name);
          if (!info) {
            h.toast("File JSON này không thuộc định dạng hỗ trợ (lịch trình, hồ sơ tour, hoặc sao lưu Nhật ký HDV).", 4000);
            el.value = "";
            return;
          }
          NK.modals.setParsedJsonPreview(info);
        } catch (err) {
          h.toast("Lỗi đọc file JSON: " + err.message);
        }
        break;
      }
      case "import-full-backup": {
        const file = el.files && el.files[0];
        if (!file) return;
        try {
          const text = await file.text();
          const json = JSON.parse(text);
          const info = h.inspectJsonFile(json, file.name);
          if (!info) {
            h.toast("File JSON này không thuộc định dạng hỗ trợ của Nhật ký HDV.", 4000);
            el.value = "";
            return;
          }
          NK.modals.openJsonImportWithPreview(info);
        } catch (err) {
          h.toast("Lỗi đọc file JSON: " + err.message);
        }
        el.value = "";
        break;
      }
    }
  });

  /* ---------- Submit Delegation ---------- */
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("form[data-action]");
    if (!form) return;
    e.preventDefault();
    const action = form.getAttribute("data-action");
    const store = NK.store;
    const h = NK.h;
    const fd = new FormData(form);
    const tour = store.getActiveTour();

    switch (action) {
      case "sync-auth-form": {
        const btn = document.querySelector('[data-action="sync-sign-in"]');
        if (btn) btn.click();
        break;
      }
      case "add-task-form": {
        if (!tour) return;
        const stg = form.getAttribute("data-stage");
        const text = String(fd.get("text") || "").trim();
        if (!text) return;
        const saveToSystem = fd.get("saveToSystem") === "on";
        store.mutate((s) => {
          tour.checklists[stg] = tour.checklists[stg] || [];
          tour.checklists[stg].push({ id: h.uid("tk"), text, done: false });
          if (saveToSystem) {
            s.checklistTemplate = s.checklistTemplate || NK.db.defaultChecklistTemplate();
            s.checklistTemplate[stg] = NK.db.mergeChecklistItems(s.checklistTemplate[stg] || [], [text]);
            s.templateUpdatedAt = new Date().toISOString();
          }
        });
        if (saveToSystem) {
          h.toast(`Đã thêm "${text}" và lưu vào mẫu hệ thống cho các tour sau!`);
        }
        break;
      }
      case "set-group-count-form": {
        if (!tour) return;
        const count = Math.max(1, Math.min(60, Number(fd.get("count")) || 1));
        const curr = tour.groups.length;
        if (count < curr) {
          if (!confirm(`Giảm từ ${curr} nhóm xuống ${count} nhóm? Các nhóm cuối (${count + 1}–${curr}) sẽ bị xóa.`)) return;
          store.pushUndo(`Giảm số nhóm xuống ${count}`);
        }
        const rate = Number(tour.tipConfig && tour.tipConfig.ratePerPax) || 0;
        store.mutate(() => {
          if (count > curr) {
            for (let i = curr + 1; i <= count; i++) {
              tour.groups.push({ id: h.uid("grp"), name: `Nhóm ${i}`, pax: 2, rooms: "", phone: "", note: "", boarded: false, tipPaid: false, tipAmount: 2 * rate, tipNote: "" });
            }
          } else {
            tour.groups.length = count;
          }
        });
        h.toast(`Đã cập nhật danh sách ${count} nhóm.`);
        break;
      }
      case "add-currency-form": {
        if (!tour) return;
        const code = String(fd.get("code") || "").trim().toUpperCase();
        const rate = Number(fd.get("rate"));
        const showInBag = fd.get("showInBag") === "on";
        const saveGlobal = fd.get("saveGlobal") === "on";
        const isSec = form.getAttribute("data-secondary") === "1";
        if (!/^[A-Z]{2,6}$/.test(code) || code === "VND") {
          h.toast("Mã tiền tệ cần 2–6 chữ cái không dấu (VD: TWD, HKD) và khác VND.");
          return;
        }
        if (!(rate > 0)) {
          h.toast(`Vui lòng nhập tỷ giá > 0 (1 ${code} = ? VND).`);
          return;
        }
        const pf = (tour.finance && tour.finance.primaryForeign) || "RMB";
        store.mutate((s) => {
          tour.finance.rates = tour.finance.rates || {};
          tour.finance.rates[code] = rate;
          tour.finance.ratesUpdatedAt = new Date().toISOString();
          if (Array.isArray(tour.finance.hiddenCurrencies)) {
            tour.finance.hiddenCurrencies = tour.finance.hiddenCurrencies.filter((c) => c !== code);
          }
          const bag = Array.isArray(tour.finance.bagCurrencies) ? tour.finance.bagCurrencies.slice() : [];
          if (showInBag && code !== pf && code !== "USD" && !bag.includes(code)) {
            bag.push(code);
          } else if (!showInBag) {
            const idx = bag.indexOf(code);
            if (idx >= 0) bag.splice(idx, 1);
          }
          tour.finance.bagCurrencies = bag;
          if (saveGlobal) {
            s.customRates = s.customRates || {};
            s.customRates[code] = rate;
          }
        });
        const optSel = document.getElementById("opt-currency-select");
        if (optSel) {
          const list = store.getTourCurrencies(tour);
          optSel.innerHTML = list.map((c) => `<option value="${h.esc(c)}" ${c === code ? "selected" : ""}>${h.esc(c)}</option>`).join("");
        }
        const expCurSel = document.getElementById("exp-currency");
        if (expCurSel && !isSec) expCurSel.value = code;
        NK.modals.openCurrencyModal(isSec);
        h.toast(`Đã lưu ${code} (1 ${code} = ${h.fmtNum(rate)} ₫).`);
        break;
      }
      case "add-souvenir-form": {
        const name = String(fd.get("name") || "").trim();
        const price = String(fd.get("price") || "").trim();
        if (!name || !price) return;
        store.mutate((s) => {
          s.souvenirPrices = s.souvenirPrices || [];
          s.souvenirPrices.unshift({ id: h.uid("sv"), name, price, city: String(fd.get("city") || "").trim(), updatedAt: new Date().toISOString() });
        });
        h.toast("Đã thêm giá đặc sản tham khảo.");
        break;
      }
      case "add-vip-form": {
        const name = String(fd.get("name") || "").trim();
        const note = String(fd.get("note") || "").trim();
        if (!name || !note) return;
        store.mutate((s) => {
          s.vipGuests = s.vipGuests || [];
          s.vipGuests.unshift({ id: h.uid("vip"), name, phone: String(fd.get("phone") || "").trim(), note, updatedAt: new Date().toISOString() });
        });
        h.toast("Đã lưu vào danh sách khách quen / VIP.");
        break;
      }
      case "add-exchange-log-form": {
        if (!tour) return;
        const foreign = Number(fd.get("foreign")) || 0;
        const vnd = h.evalSimpleAmount(fd.get("vnd"));
        const currency = String(fd.get("currency") || "RMB");
        if (!(foreign > 0) || !(vnd > 0)) return;
        store.mutate(() => {
          tour.exchangeLogs = tour.exchangeLogs || [];
          tour.exchangeLogs.unshift({ id: h.uid("exl"), foreign, currency, vnd, note: String(fd.get("note") || "").trim(), date: h.todayIso(), createdAt: new Date().toISOString() });
          if (tour.exchangeLogs.length > 50) tour.exchangeLogs.length = 50;
        });
        NK.modals.openExchangeLogModal();
        h.toast("Đã ghi đợt đổi tiền.");
        break;
      }
      case "add-held-item-form": {
        if (!tour) return;
        const text = String(fd.get("text") || "").trim();
        if (!text) return;
        store.mutate(() => {
          tour.heldItems = tour.heldItems || [];
          tour.heldItems.unshift({ id: h.uid("hi"), text, done: false, createdAt: new Date().toISOString() });
        });
        h.toast("Đã thêm vào danh sách đồ giữ hộ / thất lạc.");
        break;
      }
      case "add-deposit-form": {
        if (!tour) return;
        const label = String(fd.get("label") || "").trim();
        const amount = h.evalSimpleAmount(fd.get("amount"));
        if (!label || !(amount > 0)) return;
        store.mutate(() => {
          tour.deposits = tour.deposits || [];
          tour.deposits.unshift({
            id: h.uid("dp"),
            label,
            amount,
            currency: String(fd.get("currency") || (tour.finance && tour.finance.primaryForeign) || "RMB"),
            holder: String(fd.get("holder") || "").trim(),
            returned: false,
            createdAt: new Date().toISOString()
          });
        });
        h.toast("Đã ghi nhận khoản tiền cọc.");
        break;
      }
      case "add-expense-form": {
        if (!tour) return;
        let amount = h.evalSimpleAmount(fd.get("amount"));
        let currency = String(fd.get("currency") || "VND");
        let note = String(fd.get("note") || "").trim();
        const smartEl = document.getElementById("exp-smart");
        if ((!amount || !note) && smartEl && smartEl.value.trim()) {
          const parsed = h.parseSmartExpense(smartEl.value.trim(), tour.finance.primaryForeign || "VND", store.getTourCurrencies(tour));
          if (!amount) amount = parsed.amount;
          if (!note) note = parsed.note;
          currency = parsed.currency;
        }
        if (amount <= 0 || !note) {
          h.toast("Vui lòng nhập số tiền (> 0) và nội dung.");
          return;
        }
        // #101: Duplicate (within 60s) & huge-amount guard
        const effRates = store.getEffectiveRates(tour);
        const estVnd = currency === "VND" ? amount : amount * (Number(effRates[currency]) || 0);
        const recentDup = (tour.finance.expenses || []).some((x) =>
          x.amount === amount && x.currency === currency && String(x.note || "").trim().toLowerCase() === note.toLowerCase()
          && x.createdAt && (Date.now() - new Date(x.createdAt).getTime()) < 60000
        );
        if (recentDup && !confirm(`Bạn vừa ghi "${note}" (${h.fmtMoney(amount, currency)}) chưa tới 1 phút trước. Vẫn lưu thêm?`)) return;
        if (estVnd >= 50000000 && !confirm(`Số tiền khá lớn: ${h.fmtMoney(amount, currency)} (≈ ${h.fmtMoney(estVnd, "VND")}). Xác nhận lưu?`)) return;
        const lockedRate = currency === "VND" ? 1 : (Number(effRates[currency]) || 0);
        const dayIndex = Number(fd.get("dayIndex"));
        const photoId = NK.ui.pendingExpensePhotoId || null;
        const isAdvance = Boolean(NK.ui.expenseIsAdvance);
        const advanceGroupId = isAdvance ? String(fd.get("advanceGroupId") || "") : "";
        const payMethod = NK.ui.expensePayMethod === "digital" ? "digital" : "cash";
        const tag = NK.ui.expenseTag || "";
        const needReimburse = fd.get("needReimburse") === "on";
        const missingReceipt = fd.get("missingReceipt") === "on";
        store.mutate(() => {
          tour.finance.expenses.unshift({
            id: h.uid("ex"),
            category: NK.ui.expenseCat,
            tag,
            payMethod,
            isAdvance,
            advanceGroupId,
            advanceSettled: false,
            needReimburse,
            reimbursed: false,
            missingReceipt,
            amount,
            currency,
            lockedRate,
            note,
            dayIndex: isNaN(dayIndex) ? tour.activeDayIndex : dayIndex,
            date: h.todayIso(),
            photoId,
            createdAt: new Date().toISOString()
          });
        });
        NK.ui.pendingExpensePhotoId = null;
        NK.ui.expenseIsAdvance = false;
        NK.ui.expenseTag = "";
        renderApp();
        h.toast(`Đã lưu: ${note} (${h.fmtMoney(amount, currency)}).`);
        break;
      }
      case "save-edit-expense-form": {
        if (!tour) return;
        const id = form.getAttribute("data-id");
        const exp = (tour.finance.expenses || []).find((x) => x.id === id);
        if (!exp) return;
        const amount = h.evalSimpleAmount(fd.get("amount"));
        const note = String(fd.get("note") || "").trim();
        if (amount <= 0 || !note) {
          h.toast("Vui lòng nhập số tiền (> 0) và nội dung.");
          return;
        }
        // #101: Duplicate (within 60s) & huge-amount guard
        const effRates = store.getEffectiveRates(tour);
        const estVnd = currency === "VND" ? amount : amount * (Number(effRates[currency]) || 0);
        const recentDup = (tour.finance.expenses || []).some((x) =>
          x.amount === amount && x.currency === currency && String(x.note || "").trim().toLowerCase() === note.toLowerCase()
          && x.createdAt && (Date.now() - new Date(x.createdAt).getTime()) < 60000
        );
        if (recentDup && !confirm(`Bạn vừa ghi "${note}" (${h.fmtMoney(amount, currency)}) chưa tới 1 phút trước. Vẫn lưu thêm?`)) return;
        if (estVnd >= 50000000 && !confirm(`Số tiền khá lớn: ${h.fmtMoney(amount, currency)} (≈ ${h.fmtMoney(estVnd, "VND")}). Xác nhận lưu?`)) return;
        const lockedRate = currency === "VND" ? 1 : (Number(effRates[currency]) || 0);
        store.pushUndo(`Sửa khoản ${exp.note}`);
        store.mutate(() => {
          exp.category = String(fd.get("category") || "tour");
          exp.tag = String(fd.get("tag") || "");
          exp.payMethod = fd.get("payMethod") === "digital" ? "digital" : "cash";
          exp.amount = amount;
          exp.currency = String(fd.get("currency") || "VND");
          exp.dayIndex = Number(fd.get("dayIndex")) || 0;
          exp.note = note;
          exp.isAdvance = fd.get("isAdvance") === "on";
          exp.advanceGroupId = exp.isAdvance ? String(fd.get("advanceGroupId") || "") : "";
          if (!exp.isAdvance) exp.advanceSettled = false;
          exp.needReimburse = fd.get("needReimburse") === "on";
          if (!exp.needReimburse) exp.reimbursed = false;
          exp.missingReceipt = fd.get("missingReceipt") === "on";
        });
        NK.modals.closeModal();
        toastUndo(`Đã cập nhật khoản "${note}".`);
        break;
      }
      case "apply-swap-days-form": {
        if (!tour) return;
        const dayA = Number(fd.get("dayA"));
        const dayB = Number(fd.get("dayB"));
        if (dayA === dayB) {
          h.toast("Vui lòng chọn 2 ngày khác nhau.");
          return;
        }
        store.pushUndo(`Hoán đổi Ngày ${dayA + 1} ↔ Ngày ${dayB + 1}`);
        store.mutate(() => { store.swapDays(tour, dayA, dayB); });
        NK.modals.closeModal();
        toastUndo(`Đã hoán đổi Ngày ${dayA + 1} ↔ Ngày ${dayB + 1}.`);
        break;
      }
      case "confirm-clone-tour-form": {
        const id = form.getAttribute("data-id");
        const src = (store.getState().tours || []).find((x) => x.id === id);
        if (!src) return;
        const newTitle = String(fd.get("title") || "").trim() || `${src.title} (Đoàn mới)`;
        const newDep = String(fd.get("departureDate") || h.todayIso());
        const cloned = h.cloneDeep(src);
        cloned.id = h.uid("tour");
        cloned.title = newTitle;
        cloned.departureDate = newDep;
        cloned.endDate = "";
        cloned.activeDayIndex = 0;
        cloned.changeLog = [];
        cloned.incidents = [];
        cloned.quickNotes = [];
        cloned.quickDocs = [];
        cloned.heldItems = [];
        cloned.deposits = [];
        cloned.quickSweep = [];
        cloned.boardingHistory = [];
        cloned.exchangeLogs = [];
        cloned.dailyCashNotes = {};
        cloned.waterCount = 0;
        cloned.seatNotes = "";
        cloned.baggagePoolNote = "";
        cloned.stickyAlert = "";
        if (cloned.groupPhotoPlan) cloned.groupPhotoPlan.done = false;
        if (cloned.contacts) cloned.contacts.busPhotoId = "";
        cloned.postReview = { issues: "", lessons: "", vehicleNotes: "", vehicleRating: 0 };
        cloned.days.forEach((d) => {
          d.id = h.uid("day");
          d.stops.forEach((s) => {
            s.id = h.uid("st");
            s.status = "pending";
            s.actualStartTime = "";
            s.actualEndTime = "";
            s.shopStartIso = "";
            s.flightGate = "";
            s.flightBelt = "";
            s.flightPnr = "";
            s.flightCheckinClose = "";
            s.flightBoarding = "";
            s.weather = "";
            s.isLessonStar = false;
            s.ticketStatus = "";
          });
        });
        cloned.originalDays = cloned.days.map((d) => ({
          id: d.id, title: d.title, stops: d.stops.map((s) => ({ id: s.id, title: s.title, type: s.type, time: s.time }))
        }));
        const tpl = store.getState().checklistTemplate || NK.db.defaultChecklistTemplate();
        cloned.checklists = { pre: [], during: [], post: [] };
        ["pre", "during", "post"].forEach((k) => {
          cloned.checklists[k] = (tpl[k] || []).map((text) => ({ id: h.uid("tk"), text, done: false }));
        });
        cloned.groups = [];
        cloned.options = (src.options || []).map((o) => Object.assign({}, h.cloneDeep(o), { id: h.uid("opt"), entries: {} }));
        cloned.tipConfig = Object.assign({ ratePerPax: 0, currency: "USD" }, src.tipConfig || {}, { paidDriver: 0, paidLocal: 0 });
        cloned.headcountManual = 0;
        cloned.luggageCount = 0;
        cloned.equipment = Object.assign({ label: "Tai nghe thuyết minh" }, src.equipment || {}, { issued: 0, returned: 0 });
        cloned.finance.startCash = { VND: 0, RMB: 0, USD: 0 };
        cloned.finance.endCash = { VND: 0, RMB: 0, USD: 0 };
        cloned.finance.companyAdvance = {};
        cloned.finance.incomeFeeVnd = 0;
        cloned.finance.incomeTipVnd = 0;
        cloned.finance.incomeOtherVnd = 0;
        cloned.finance.settled = false;
        cloned.finance.expenses = [];
        cloned.createdAt = new Date().toISOString();
        cloned.updatedAt = cloned.createdAt;
        store.mutate((s) => {
          s.tours.unshift(cloned);
          s.activeTourId = cloned.id;
        });
        NK.modals.closeAllModals();
        h.toast(`Đã tạo "${newTitle}" từ mẫu tuyến!`);
        break;
      }
      case "ed-save-form": {
        const ctx = NK.modals.getEditorCtx();
        if (!ctx) return;
        NK.modals.syncDraftFromForm();
        const d = ctx.draft;
        if (!d.title || !d.title.trim()) {
          h.toast("Vui lòng nhập tên điểm.");
          return;
        }
        d.title = d.title.trim();
        d.updatedAt = new Date().toISOString();

        if (ctx.mode === "place") {
          store.mutate((s) => {
            if (ctx.isNew) {
              d.routes = d.routes || [];
              s.places.unshift(d);
            } else {
              const i = s.places.findIndex((p) => p.id === d.id);
              if (i >= 0) s.places[i] = Object.assign(s.places[i], d);
            }
          });
          h.toast("Đã lưu vào Kho cá nhân.");
        } else if (tour) {
          store.mutate(() => {
            const day = tour.days[ctx.dayIndex];
            if (!day) return;
            if (ctx.isNew) {
              day.stops.push(d);
              tour.changeLog.unshift({ id: h.uid("cl"), at: new Date().toISOString(), text: `Thêm mới "${d.title}" vào ${day.title}`, reason: "" });
            } else {
              const i = day.stops.findIndex((x) => x.id === d.id);
              if (i >= 0) day.stops[i] = d;
            }
            if (ctx.syncToKb) {
              store.syncStopToPlace(d, tour.route || tour.title);
            }
          });
          h.toast(ctx.syncToKb ? "Đã lưu điểm & cập nhật Kho cá nhân." : "Đã lưu điểm.");
        }
        NK.modals.closeModal();
        break;
      }
      case "tc-submit-form": {
        const title = String(fd.get("title") || "").trim();
        if (!title) return;
        const numDays = Math.max(1, Math.min(30, Number(fd.get("numDays")) || 1));
        const pf = String(fd.get("primaryForeign") || "RMB");
        const rate = Number(fd.get("rate")) || 4200;
        const numGroups = Math.max(0, Math.min(60, Number(fd.get("numGroups")) || 0));
        const days = Array.from({ length: numDays }, (_, i) => ({
          id: h.uid("day"), title: `Ngày ${i + 1}`, subtitle: "", dayAlert: "", stops: []
        }));
        const newTour = NK.db.createEmptyTour({
          title,
          route: String(fd.get("route") || "").trim() || title,
          departureDate: String(fd.get("departureDate") || h.todayIso()),
          durationText: `${numDays} ngày`,
          tzOffset: fd.get("tzOffset"),
          visaType: String(fd.get("visaType") || ""),
          primaryForeign: pf,
          rates: { [pf]: rate },
          customRates: store.getState().customRates,
          days,
          checklistTemplate: store.getState().checklistTemplate
        });
        for (let i = 1; i <= numGroups; i++) {
          newTour.groups.push({ id: h.uid("grp"), name: `Nhóm ${i}`, pax: 2, rooms: "", phone: "", note: "", boarded: false, tipPaid: false, tipAmount: 0, tipNote: "" });
        }
        finishCreateTour(newTour);
        break;
      }
      case "tc-submit-paste": {
        const title = String(fd.get("title") || "").trim();
        const rawText = String(fd.get("rawText") || "").trim();
        if (!title || !rawText) return;
        const days = h.parseTextItinerary(rawText);
        if (!days.length) {
          h.toast("Không tách được ngày nào từ đoạn văn bản.");
          return;
        }
        const newTour = NK.db.createEmptyTour({
          title,
          route: title,
          departureDate: String(fd.get("departureDate") || h.todayIso()),
          customRates: store.getState().customRates,
          days,
          checklistTemplate: store.getState().checklistTemplate
        });
        finishCreateTour(newTour);
        break;
      }
      case "tc-submit-json": {
        const info = NK.modals.getParsedJsonPreview();
        if (!info) return;
        const mode = String(fd.get("importMode") || "");

        if (info.kind === "itinerary") {
          const newTour = NK.db.createEmptyTour(Object.assign({}, info.parsed, {
            customRates: store.getState().customRates,
            checklistTemplate: store.getState().checklistTemplate
          }));
          finishCreateTour(newTour);
          return;
        }

        if (info.kind === "tour-archive") {
          await NK.db.savePreImportBackup(h.cloneDeep(store.getState()));
          const payload = info.payload;
          const incomingTour = h.cloneDeep(payload.tour);
          for (const [id, dataUrl] of Object.entries(payload.photos || {})) {
            await NK.db.savePhoto(id, dataUrl);
          }
          const existsIdx = (store.getState().tours || []).findIndex((x) => x.id === incomingTour.id);
          store.mutate((s) => {
            if (existsIdx >= 0 && mode === "replace") {
              s.tours[existsIdx] = incomingTour;
              s.activeTourId = incomingTour.id;
            } else {
              if (existsIdx >= 0) {
                incomingTour.id = h.uid("tour");
                incomingTour.title = `${incomingTour.title} (Nhập lại)`;
              }
              s.tours.unshift(incomingTour);
              s.activeTourId = incomingTour.id;
            }
          });
          await store.saveNow();
          NK.ui.tab = "today";
          NK.modals.closeModal();
          renderApp();
          h.toast(`Đã nhập hồ sơ tour "${incomingTour.title}" (${info.photoCount} ảnh).`);
          return;
        }

        if (info.kind === "backup") {
          const replaceAll = mode === "replace";
          if (replaceAll && !confirm("Bạn chắc chắn muốn THAY THẾ toàn bộ dữ liệu hiện có trên máy bằng file sao lưu này? (Hệ thống sẽ tự chụp 1 bản dự phòng trước khi thay thế.)")) {
            return;
          }
          await NK.db.savePreImportBackup(h.cloneDeep(store.getState()));
          for (const [id, dataUrl] of Object.entries(info.payload.photos || {})) {
            await NK.db.savePhoto(id, dataUrl);
          }
          if (replaceAll) {
            const next = h.cloneDeep(info.payload.state);
            NK.db.migrateStateIfNeeded(next);
            store.setState(next);
            await store.saveNow();
            NK.ui.tab = "today";
            NK.modals.closeModal();
            renderApp();
            h.toast(`Đã khôi phục toàn bộ (${info.tourCount} tour, ${info.placeCount} điểm, ${info.photoCount} ảnh).`);
          } else {
            const res = store.mergeBackupIntoState(info.payload, false);
            NK.db.migrateStateIfNeeded(res.nextState);
            store.setState(res.nextState);
            await store.saveNow();
            NK.ui.tab = "today";
            NK.modals.closeModal();
            renderApp();
            h.toast(`Đã gộp thêm ${res.addedTours} tour mới, ${res.addedPlaces} điểm kho và ${info.photoCount} ảnh (giữ nguyên dữ liệu cũ).`);
          }
          return;
        }
        break;
      }
      case "te-submit": {
        const id = form.getAttribute("data-id");
        const t = store.getState().tours.find((x) => x.id === id);
        if (!t) return;
        store.mutate(() => {
          t.title = String(fd.get("title") || "").trim() || t.title;
          t.route = String(fd.get("route") || "").trim();
          t.departureDate = String(fd.get("departureDate") || "");
          t.durationText = String(fd.get("durationText") || "").trim();
          const tzRaw = fd.get("tzOffset");
          t.tzOffset = (tzRaw === "" || tzRaw === null || tzRaw === undefined) ? "" : Number(tzRaw);
          t.visaType = String(fd.get("visaType") || "");
          t.stickyAlert = String(fd.get("stickyAlert") || "").trim();
        });
        NK.modals.closeModal(true);
        NK.modals.openTourManager();
        h.toast("Đã cập nhật thông tin tour.");
        break;
      }
      case "save-day-form": {
        if (!tour) return;
        const idx = Number(form.getAttribute("data-day"));
        const d = tour.days[idx];
        if (!d) return;
        store.mutate(() => {
          d.title = String(fd.get("title") || "").trim() || d.title;
          d.subtitle = String(fd.get("subtitle") || "").trim();
          d.dayAlert = String(fd.get("dayAlert") || "").trim();
        });
        NK.modals.closeModal();
        h.toast("Đã lưu thông tin ngày.");
        break;
      }
      case "save-contacts-form": {
        if (!tour) return;
        store.mutate(() => {
          ["driverName", "driverPhone", "busPlate", "busStartTime", "driverHourLimit",
            "operatorName", "operatorPhone", "localGuideName", "localGuidePhone",
            "hotelName", "hotelPhone", "embassyPhone", "insuranceHotline", "insurancePolicy"].forEach((k) => {
            tour.contacts[k] = String(fd.get(k) || "").trim();
          });
        });
        NK.modals.closeModal();
        h.toast("Đã lưu đầu mối gọi nhanh.");
        break;
      }
      case "save-flights-form": {
        if (!tour) return;
        const readF = (p, prev) => {
          const checked = String(fd.get(`${p}_baggageChecked`) || "").trim();
          const carry = String(fd.get(`${p}_baggageCarry`) || "").trim();
          const combined = (checked || carry)
            ? [checked ? `Ký gửi ${checked}` : "", carry ? `Xách tay ${carry}` : ""].filter(Boolean).join(" · ")
            : ((prev && prev.baggage) || "");
          return {
            airline: String(fd.get(`${p}_airline`) || "").trim(),
            flightNo: String(fd.get(`${p}_flightNo`) || "").trim(),
            terminal: String(fd.get(`${p}_terminal`) || "").trim(),
            time: String(fd.get(`${p}_time`) || "").trim(),
            gatePickup: String(fd.get(`${p}_gatePickup`) || "").trim(),
            aircraftMaker: String(fd.get(`${p}_aircraftMaker`) || "").trim(),
            aircraftModel: String(fd.get(`${p}_aircraftModel`) || "").trim(),
            baggage: combined,
            baggageChecked: checked,
            baggageCarry: carry,
            mealType: String(fd.get(`${p}_mealType`) || "").trim(),
            mealNote: String(fd.get(`${p}_mealNote`) || "").trim(),
            seatComfort: String(fd.get(`${p}_seatComfort`) || "").trim(),
            seatNote: String(fd.get(`${p}_seatNote`) || "").trim(),
            flightServices: fd.getAll(`${p}_flightServices`).map(String),
            flightServiceNote: String(fd.get(`${p}_flightServiceNote`) || "").trim(),
            businessPerks: String(fd.get(`${p}_businessPerks`) || "").trim(),
            taxRefund: (prev && prev.taxRefund) || "",
            note: String(fd.get(`${p}_note`) || "").trim()
          };
        };
        const saveToKb = fd.get("saveFlightsToKb") === "on";
        store.mutate(() => {
          tour.flightOut = readF("out", tour.flightOut);
          tour.flightBack = readF("back", tour.flightBack);
          if (saveToKb) {
            const pushFlightToKb = (f, label) => {
              if (!f || (!f.airline && !f.flightNo)) return;
              const title = [f.airline, f.flightNo].filter(Boolean).join(" — ") || label;
              store.syncStopToPlace(h.createEmptyStop("flight", Object.assign({}, f, { title })), tour.route || tour.title);
            };
            pushFlightToKb(tour.flightOut, "Chuyến bay chiều đi");
            if (tour.flightBack && tour.flightBack.flightNo && tour.flightBack.flightNo !== (tour.flightOut && tour.flightOut.flightNo)) {
              pushFlightToKb(tour.flightBack, "Chuyến bay chiều về");
            }
          }
        });
        NK.modals.closeModal();
        h.toast(saveToKb ? "Đã lưu thông tin chuyến bay & cập nhật Kho cá nhân." : "Đã lưu thông tin chuyến bay.");
        break;
      }
      case "save-quick-note-form": {
        if (!tour) return;
        const text = String(fd.get("text") || "").trim();
        if (!text) return;
        const pinSticky = fd.get("pinSticky") === "on";
        store.mutate(() => {
          if (pinSticky) tour.stickyAlert = text;
          tour.quickNotes.unshift({
            id: h.uid("qn"),
            text,
            forTonight: fd.get("forTonight") === "on",
            done: false,
            createdAt: new Date().toISOString()
          });
        });
        NK.modals.openQuickNoteModal();
        h.toast("Đã lưu ghi chú nóng.");
        break;
      }
      case "timer-custom-form": {
        const min = Number(fd.get("minutes")) || 45;
        const label = String(fd.get("label") || "Tập trung đoàn").trim();
        startTimer(min, label);
        NK.modals.closeModal();
        break;
      }
      case "save-option-form": {
        if (!tour) return;
        const name = String(fd.get("name") || "").trim();
        if (!name) return;
        store.mutate(() => {
          tour.options.push({
            id: h.uid("opt"),
            name,
            sellPrice: Number(fd.get("sellPrice")) || 0,
            costPrice: Number(fd.get("costPrice")) || 0,
            currency: String(fd.get("currency") || "RMB"),
            entries: {}
          });
        });
        NK.modals.closeModal();
        h.toast("Đã thêm Option Tour.");
        break;
      }
      case "save-incident-form": {
        if (!tour) return;
        const what = String(fd.get("what") || "").trim();
        if (!what) return;
        store.mutate(() => {
          tour.incidents.unshift({
            id: h.uid("inc"),
            dayIndex: Number(fd.get("dayIndex")) || 0,
            date: h.todayIso(),
            what,
            action: String(fd.get("action") || "").trim(),
            lesson: String(fd.get("lesson") || "").trim(),
            photos: [],
            createdAt: new Date().toISOString()
          });
        });
        NK.modals.closeModal();
        h.toast("Đã ghi nhận sự cố.");
        break;
      }
      case "save-contact-form": {
        const name = String(fd.get("name") || "").trim();
        if (!name) return;
        store.mutate((s) => {
          s.trustedContacts.unshift({
            id: h.uid("ct"),
            name,
            role: String(fd.get("role") || "").trim(),
            city: String(fd.get("city") || "").trim(),
            phone: String(fd.get("phone") || "").trim(),
            rating: Number(fd.get("rating")) || 0,
            note: String(fd.get("note") || "").trim(),
            createdAt: new Date().toISOString()
          });
        });
        NK.modals.closeModal();
        h.toast("Đã thêm vào danh bạ tin cậy.");
        break;
      }
      case "confirm-move-day": {
        if (!tour) return;
        const from = Number(form.getAttribute("data-from"));
        const idx = Number(form.getAttribute("data-index"));
        const to = Number(form.getAttribute("data-to"));
        const reason = String(fd.get("reason") || "").trim();
        store.pushUndo(`Chuyển điểm sang Ngày ${to + 1}`);
        store.mutate(() => { store.moveStopToDay(tour, from, idx, to, reason); });
        NK.modals.closeModal(true);
        toastUndo(`Đã chuyển điểm sang Ngày ${to + 1}.`);
        break;
      }
    }
  });

  /* ---------- Topbar, Nav & Keyboard Shortcuts ---------- */
  function bindShell() {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        NK.ui.tab = btn.getAttribute("data-tab");
        NK.ui.reorderMode = false;
        renderApp();
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    });

    const picker = document.getElementById("tour-picker-btn");
    if (picker) picker.addEventListener("click", () => NK.modals.openTourManager());

    const searchBtn = document.getElementById("btn-global-search");
    if (searchBtn) searchBtn.addEventListener("click", () => NK.modals.openGlobalSearchModal());

    const syncBtn = document.getElementById("btn-sync-now");
    if (syncBtn) {
      syncBtn.addEventListener("click", () => {
        if (NK.sync && NK.sync.isSignedIn()) {
          NK.sync.syncNow("merge", false);
        } else {
          NK.ui.tab = "vault";
          NK.ui.vaultSub = "stats";
          renderApp();
          setTimeout(() => {
            const card = document.getElementById("sync-settings-card");
            if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 60);
        }
      });
    }

    const themeBtn = document.getElementById("btn-theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        NK.store.mutate((s) => {
          s.theme = s.theme === "dark" ? "light" : "dark";
        });
      });
    }

    const fab = document.getElementById("btn-quick-note-fab");
    if (fab) fab.addEventListener("click", () => NK.modals.openQuickNoteModal());

    const undoBtn = document.getElementById("btn-undo");
    if (undoBtn) undoBtn.addEventListener("click", performUndo);
    const redoBtn = document.getElementById("btn-redo");
    if (redoBtn) redoBtn.addEventListener("click", performRedo);
    const lockBtn = document.getElementById("btn-lock");
    if (lockBtn) {
      lockBtn.addEventListener("click", () => {
        NK.ui.readOnlyLock = !NK.ui.readOnlyLock;
        renderApp();
        NK.h.toast(NK.ui.readOnlyLock ? "Đã bật Chế độ Chỉ xem (ẩn nút xóa/đổi lịch)." : "Đã mở khóa chỉnh sửa.");
      });
    }

    document.addEventListener("toggle", (e) => {
      if (e.target && e.target.id === "finance-details-fold") {
        NK.ui.financeDetailsOpen = e.target.open;
      }
    }, true);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const lb = document.getElementById("lightbox-root");
        const sec = document.getElementById("secondary-modal-root");
        const pri = document.getElementById("modal-root");
        if (lb && lb.innerHTML) NK.modals.closeLightbox();
        else if (sec && sec.innerHTML) NK.modals.closeModal(true);
        else if (pri && pri.innerHTML) NK.modals.closeModal(false);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        NK.modals.openGlobalSearchModal();
      } else if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
        const tag = (e.target && e.target.tagName) || "";
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
        e.preventDefault();
        if (e.key.toLowerCase() === "y" || e.shiftKey) performRedo();
        else performUndo();
      }
    });
  }

  /* ---------- Bootstrap ---------- */
  async function init() {
    bindShell();
    await NK.db.openDb();

    let saved = await NK.db.loadState();
    if (!saved || !Array.isArray(saved.tours)) {
      saved = NK.db.createSampleState();
      await NK.db.saveState(saved);
    } else if (NK.db.migrateStateIfNeeded(saved)) {
      await NK.db.saveState(saved);
    }

    // Auto-select actual tour day on boot if currently inside the active tour's dates
    const bootTour = (saved.tours || []).find((x) => x.id === saved.activeTourId) || saved.tours[0];
    if (bootTour) {
      const sched = NK.h.getTourScheduleStatus(bootTour);
      if (sched.phase === "active" && sched.currentDayIndex >= 0 && sched.currentDayIndex < bootTour.days.length) {
        bootTour.activeDayIndex = sched.currentDayIndex;
      }
    }

    // #108: PWA shortcut entry (?shortcut=finance|groups|today)
    try {
      const sc = new URLSearchParams(location.search || "").get("shortcut");
      if (sc === "finance") NK.ui.tab = "finance";
      else if (sc === "groups") { NK.ui.tab = "ops"; NK.ui.opsSub = "groups"; }
      else if (sc === "today") NK.ui.tab = "today";
    } catch (_) {}

    NK.store.subscribe(renderApp);
    NK.store.setState(saved, true);

    const statusNote = document.getElementById("storage-status-note");
    if (statusNote) {
      const ver = NK.APP_VERSION || "v12";
      statusNote.innerHTML = NK.db.isUsingFallback()
        ? `Nhật ký HDV <strong>${ver}</strong> · localStorage.<br>Nên sao lưu .json thường xuyên.`
        : `Nhật ký HDV <strong>${ver}</strong> · Offline.<br>Hỗ trợ sao lưu .json &amp; .md.`;
    }
    setInterval(updateDualClock, 15000);

    // Register Service Worker on http/https (skip silently on file://)
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.register("./sw.js?v=12", { updateViaCache: "none" })
        .then((reg) => {
          if (navigator.onLine !== false) reg.update().catch(() => {});
        })
        .catch(() => {});
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController) NK.h.toast(`Đã cập nhật bản mới (${NK.APP_VERSION || "v12"}). Tải lại nếu cần.`);
      });
    }

    if (NK.sync) {
      NK.sync.onStatus(updateSyncIndicator);
      updateSyncIndicator();
      if (NK.sync.isSignedIn() && navigator.onLine !== false) {
        setTimeout(() => NK.sync.syncNow("merge", true), 800);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})(window);
