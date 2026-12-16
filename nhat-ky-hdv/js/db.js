/* ==========================================================================
   db.js — IndexedDB persistence (with localStorage fallback) & photo store
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});
  const DB_NAME = "NhatKyHDV_DB";
  const DB_VERSION = 1;
  const STATE_KEY = "app_state_v1";
  const PRE_IMPORT_KEY = "pre_import_backup_v1";
  const LS_STATE_KEY = "nhat_ky_hdv_state_v1";
  const LS_PRE_IMPORT_KEY = "nhat_ky_hdv_pre_import_v1";
  const LS_PRE_IMPORT_META = "nhat_ky_hdv_pre_import_meta";
  const LS_PHOTO_PREFIX = "nhat_ky_hdv_photo_";

  let dbInstance = null;
  let useFallback = false;
  const photoCache = new Map();

  function openDb() {
    if (dbInstance) return Promise.resolve(dbInstance);
    if (useFallback || !global.indexedDB) {
      useFallback = true;
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains("kv")) {
            db.createObjectStore("kv");
          }
          if (!db.objectStoreNames.contains("photos")) {
            db.createObjectStore("photos");
          }
        };
        req.onsuccess = (e) => {
          dbInstance = e.target.result;
          resolve(dbInstance);
        };
        req.onerror = () => {
          useFallback = true;
          resolve(null);
        };
      } catch (_) {
        useFallback = true;
        resolve(null);
      }
    });
  }

  async function loadState() {
    const db = await openDb();
    if (!db) {
      try {
        const raw = localStorage.getItem(LS_STATE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("kv", "readonly");
        const req = tx.objectStore("kv").get(STATE_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function saveState(stateObj) {
    const db = await openDb();
    if (!db) {
      try {
        localStorage.setItem(LS_STATE_KEY, JSON.stringify(stateObj));
        return true;
      } catch (_) {
        return false;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(stateObj, STATE_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function savePhoto(id, dataUrl) {
    photoCache.set(id, dataUrl);
    const db = await openDb();
    if (!db) {
      try {
        localStorage.setItem(LS_PHOTO_PREFIX + id, dataUrl);
      } catch (_) {
        // Ignore quota error in fallback mode
      }
      return true;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("photos", "readwrite");
        tx.objectStore("photos").put(dataUrl, id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function getPhoto(id) {
    if (!id) return null;
    if (photoCache.has(id)) return photoCache.get(id);
    const db = await openDb();
    if (!db) {
      try {
        const v = localStorage.getItem(LS_PHOTO_PREFIX + id);
        if (v) photoCache.set(id, v);
        return v || null;
      } catch (_) {
        return null;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("photos", "readonly");
        const req = tx.objectStore("photos").get(id);
        req.onsuccess = () => {
          if (req.result) photoCache.set(id, req.result);
          resolve(req.result || null);
        };
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function deletePhoto(id) {
    if (!id) return;
    photoCache.delete(id);
    const db = await openDb();
    if (!db) {
      try {
        localStorage.removeItem(LS_PHOTO_PREFIX + id);
      } catch (_) {}
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("photos", "readwrite");
        tx.objectStore("photos").delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async function getAllPhotos(ids) {
    const out = {};
    const unique = Array.from(new Set((ids || []).filter(Boolean)));
    for (const id of unique) {
      const data = await getPhoto(id);
      if (data) out[id] = data;
    }
    return out;
  }

  function getCachedPhoto(id) {
    return photoCache.get(id) || null;
  }

  async function hydratePhotoElements(container) {
    const root = container || document;
    const imgs = root.querySelectorAll("img[data-photo-id]");
    for (const img of imgs) {
      const id = img.getAttribute("data-photo-id");
      if (!id || img.dataset.loaded === id) continue;
      const dataUrl = await getPhoto(id);
      if (dataUrl && img.isConnected) {
        img.src = dataUrl;
        img.dataset.loaded = id;
      }
    }
  }

  function isUsingFallback() {
    return useFallback;
  }

  async function savePreImportBackup(stateObj) {
    if (!stateObj) return false;
    const savedAt = new Date().toISOString();
    const record = { savedAt, state: stateObj };
    try {
      localStorage.setItem(LS_PRE_IMPORT_META, JSON.stringify({
        savedAt,
        tourCount: (stateObj.tours || []).length,
        placeCount: (stateObj.places || []).length
      }));
    } catch (_) {}
    const db = await openDb();
    if (!db) {
      try {
        localStorage.setItem(LS_PRE_IMPORT_KEY, JSON.stringify(record));
        return true;
      } catch (_) {
        return false;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").put(record, PRE_IMPORT_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  function getPreImportMeta() {
    try {
      const raw = localStorage.getItem(LS_PRE_IMPORT_META);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  async function loadPreImportBackup() {
    const db = await openDb();
    if (!db) {
      try {
        const raw = localStorage.getItem(LS_PRE_IMPORT_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("kv", "readonly");
        const req = tx.objectStore("kv").get(PRE_IMPORT_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function clearPreImportBackup() {
    try { localStorage.removeItem(LS_PRE_IMPORT_META); } catch (_) {}
    const db = await openDb();
    if (!db) {
      try { localStorage.removeItem(LS_PRE_IMPORT_KEY); } catch (_) {}
      return;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("kv", "readwrite");
        tx.objectStore("kv").delete(PRE_IMPORT_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async function listAllPhotoIds() {
    const db = await openDb();
    if (!db) {
      const ids = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(LS_PHOTO_PREFIX)) ids.push(k.slice(LS_PHOTO_PREFIX.length));
        }
      } catch (_) {}
      return ids;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction("photos", "readonly");
        const req = tx.objectStore("photos").getAllKeys();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch (_) {
        resolve([]);
      }
    });
  }

  async function getStorageStats(appState) {
    let stateBytes = 0;
    try { stateBytes = JSON.stringify(appState || {}).length; } catch (_) {}
    let photoCount = 0;
    let photoBytes = 0;
    const db = await openDb();
    if (!db) {
      const ids = await listAllPhotoIds();
      photoCount = ids.length;
      for (const id of ids) {
        try { photoBytes += (localStorage.getItem(LS_PHOTO_PREFIX + id) || "").length; } catch (_) {}
      }
    } else {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction("photos", "readonly");
          const req = tx.objectStore("photos").openCursor();
          req.onsuccess = (e) => {
            const cur = e.target.result;
            if (cur) {
              photoCount++;
              photoBytes += typeof cur.value === "string" ? cur.value.length : 0;
              cur.continue();
            } else {
              resolve();
            }
          };
          req.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    }
    let quotaBytes = 0;
    let usageBytes = 0;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        quotaBytes = Number(est && est.quota) || 0;
        usageBytes = Number(est && est.usage) || 0;
      }
    } catch (_) {}
    return { photoCount, photoBytes, stateBytes, totalBytes: photoBytes + stateBytes, quotaBytes, usageBytes };
  }

  const REQUIRED_PRE_ITEMS_V2 = [
    "Thẻ Hướng dẫn viên",
    "Tiền mặt (nếu có)",
    "Máy ảnh / Gimbal",
    "Trang sức",
    "Thắp hương ở nhà",
    "Đi chùa trước tour"
  ];

  function defaultChecklistTemplate() {
    return {
      pre: [
        "Kiểm tra danh sách đoàn, hộ chiếu & visa (đúng quyển, còn hạn)",
        "Xác nhận giờ xe đón, biển số xe, SĐT tài xế & local guide",
        "Kiểm tra danh sách phòng khách sạn & yêu cầu đặc biệt của khách",
        "Chuẩn bị đồ đoàn: Mũ, Banner, cờ đoàn, bộ đàm/tai nghe, thuốc phổ thông & sạc dự phòng",
        "Thẻ Hướng dẫn viên",
        "Tiền mặt (nếu có)",
        "Máy ảnh / Gimbal",
        "Trang sức",
        "Thắp hương ở nhà",
        "Đi chùa trước tour",
        "Nhắn tin dặn dò giờ tập trung & giấy tờ cho nhóm khách"
      ],
      during: [
        "Điểm danh đủ khách theo nhóm & đếm số kiện hành lý trước khi xe chạy",
        "Nhắc giấy tờ, trang phục & giờ tập trung trước khi xuống điểm",
        "Chụp ảnh mặt tiền & biển tên khách sạn mỗi lần nhận phòng mới",
        "Cập nhật chi tiêu phát sinh trong ngày & ảnh hóa đơn",
        "Rà soát việc nhắc nóng & gửi lịch trình ngày mai cho đoàn buổi tối"
      ],
      post: [
        "Thu đủ thiết bị/tai nghe phát cho khách & kiểm tra hành lý trước khi trả đoàn",
        "Nhập số tiền thực tế còn lại ngày về để đối soát lãi/lỗ",
        "Ghi lại sự cố phát sinh, đánh giá khách sạn/nhà hàng & bài học rút ra",
        "Xuất bản tổng hợp cá nhân & file sao lưu (.json)"
      ]
    };
  }

  function mergeChecklistItems(primary, extra) {
    const out = [];
    const seen = new Set();
    const keyOf = (text) => {
      const k = NK.h.normalizeKey(text);
      if (k.includes("chuan bi") && k.includes("mu") && k.includes("banner")) return "__do_doan_mu_banner__";
      return k;
    };
    const pushOne = (item) => {
      const text = typeof item === "string" ? item.trim() : String((item && item.text) || "").trim();
      if (!text) return;
      const k = keyOf(text);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(typeof item === "string" ? text : Object.assign({}, item, { text }));
    };
    (primary || []).forEach(pushOne);
    (extra || []).forEach(pushOne);
    return out;
  }

  function migrateStateIfNeeded(appState) {
    if (!appState || typeof appState !== "object") return false;
    let changed = false;
    if (!appState.checklistTemplate) {
      appState.checklistTemplate = defaultChecklistTemplate();
      changed = true;
    }
    if (!appState.checklistSeedV2) {
      const preTpl = Array.isArray(appState.checklistTemplate.pre) ? appState.checklistTemplate.pre.slice() : [];
      // Add Banner alongside Mũ in existing gear line if present
      let hasBanner = false;
      for (let i = 0; i < preTpl.length; i++) {
        const k = NK.h.normalizeKey(preTpl[i]);
        if (k.includes("banner")) { hasBanner = true; break; }
        if (k.includes("co doan") || k.includes("mu doan") || k.includes("chuan bi qua tang")) {
          if (!preTpl[i].toLowerCase().includes("banner")) {
            preTpl[i] = preTpl[i]
              .replace(/Mũ đoàn/gi, "Mũ, Banner")
              .replace(/^Chuẩn bị cờ đoàn/i, "Chuẩn bị đồ đoàn: Mũ, Banner, cờ đoàn");
            if (!preTpl[i].toLowerCase().includes("banner")) {
              preTpl[i] = preTpl[i] + " (kèm Mũ, Banner)";
            }
            hasBanner = true;
          }
        }
      }
      if (!hasBanner) {
        preTpl.push("Chuẩn bị đồ đoàn: Mũ, Banner, cờ đoàn");
      }
      appState.checklistTemplate.pre = mergeChecklistItems(preTpl, REQUIRED_PRE_ITEMS_V2);

      // Also gently enrich existing tours' pre checklist without dropping or unticking anything
      for (const t of (appState.tours || [])) {
        if (!t.checklists) t.checklists = { pre: [], during: [], post: [] };
        const tPre = Array.isArray(t.checklists.pre) ? t.checklists.pre : [];
        let tourHasBanner = false;
        for (const item of tPre) {
          const k = NK.h.normalizeKey(item.text);
          if (k.includes("banner")) { tourHasBanner = true; break; }
          if (k.includes("mu doan") || k.includes("co doan")) {
            item.text = item.text
              .replace(/Mũ đoàn/gi, "Mũ, Banner")
              .replace(/^Chuẩn bị cờ đoàn/i, "Chuẩn bị đồ đoàn: Mũ, Banner, cờ đoàn");
            if (!item.text.toLowerCase().includes("banner")) {
              item.text = item.text + " (kèm Mũ, Banner)";
            }
            tourHasBanner = true;
          }
        }
        const toAppend = (tourHasBanner ? [] : ["Chuẩn bị đồ đoàn: Mũ, Banner, cờ đoàn"])
          .concat(REQUIRED_PRE_ITEMS_V2)
          .map((text) => ({ id: NK.h.uid("tk"), text, done: false }));
        t.checklists.pre = mergeChecklistItems(tPre, toAppend);
      }

      appState.checklistSeedV2 = true;
      changed = true;
    }
    if (!Array.isArray(appState.trash)) {
      appState.trash = [];
    } else {
      const nowIso = new Date().toISOString();
      const before = appState.trash.length;
      appState.trash = appState.trash.filter((item) => item && item.id && (!item.expiresAt || item.expiresAt > nowIso));
      if (appState.trash.length !== before) changed = true;
    }
    return changed;
  }

  function createEmptyTour(opts) {
    const h = NK.h;
    const tpl = opts && opts.checklistTemplate ? opts.checklistTemplate : defaultChecklistTemplate();
    const mkTasks = (arr) => (arr || []).map((item) => ({
      id: h.uid("tk"),
      text: typeof item === "string" ? item : String((item && item.text) || ""),
      done: Boolean(item && item.done)
    })).filter((x) => x.text);
    const days = (opts && Array.isArray(opts.days) && opts.days.length)
      ? opts.days
      : [{ id: h.uid("day"), title: "Ngày 1", subtitle: "", dayAlert: "", stops: [] }];

    const basePre = (opts && opts.checklistsOverride && Array.isArray(opts.checklistsOverride.pre))
      ? mergeChecklistItems(opts.checklistsOverride.pre, tpl.pre)
      : mergeChecklistItems(tpl.pre, (opts && Array.isArray(opts.extraPreChecklist)) ? opts.extraPreChecklist : []);
    const baseDuring = (opts && opts.checklistsOverride && Array.isArray(opts.checklistsOverride.during))
      ? mergeChecklistItems(opts.checklistsOverride.during, tpl.during)
      : tpl.during;
    const basePost = (opts && opts.checklistsOverride && Array.isArray(opts.checklistsOverride.post))
      ? mergeChecklistItems(opts.checklistsOverride.post, tpl.post)
      : tpl.post;

    const today = h.todayIso();
    return {
      id: h.uid("tour"),
      title: (opts && opts.title) || "Tour mới",
      route: (opts && opts.route) || "",
      departureDate: (opts && opts.departureDate) || today,
      endDate: (opts && opts.endDate) || "",
      durationText: (opts && opts.durationText) || `${days.length} ngày`,
      tzOffset: (opts && opts.tzOffset !== undefined && opts.tzOffset !== null && opts.tzOffset !== "") ? Number(opts.tzOffset) : "",
      visaType: (opts && opts.visaType) || "",
      activeDayIndex: 0,
      days,
      originalDays: h.cloneDeep(days).map((d) => ({
        id: d.id,
        title: d.title,
        stops: d.stops.map((s) => ({ id: s.id, title: s.title, type: s.type, time: s.time }))
      })),
      changeLog: [], // [{ id, at, text, reason }]
      contacts: Object.assign({
        driverName: "",
        driverPhone: "",
        busPlate: "",
        busStartTime: "",
        driverHourLimit: "10",
        operatorName: "",
        operatorPhone: "",
        localGuideName: "",
        localGuidePhone: "",
        hotelName: "",
        hotelPhone: ""
      }, (opts && opts.contacts) || {}),
      flightOut: Object.assign({
        airline: "",
        flightNo: "",
        terminal: "",
        time: "",
        gatePickup: "",
        aircraftMaker: "",
        aircraftModel: "",
        baggage: "",
        baggageChecked: "",
        baggageCarry: "",
        mealType: "",
        mealNote: "",
        seatComfort: "",
        seatNote: "",
        flightServices: [],
        flightServiceNote: "",
        businessPerks: "",
        taxRefund: "",
        note: ""
      }, (opts && opts.flightOut) || {}),
      flightBack: Object.assign({
        airline: "",
        flightNo: "",
        terminal: "",
        time: "",
        gatePickup: "",
        aircraftMaker: "",
        aircraftModel: "",
        baggage: "",
        baggageChecked: "",
        baggageCarry: "",
        mealType: "",
        mealNote: "",
        seatComfort: "",
        seatNote: "",
        flightServices: [],
        flightServiceNote: "",
        businessPerks: "",
        taxRefund: "",
        note: ""
      }, (opts && opts.flightBack) || {}),
      quickDocs: [], // [{ id, caption, createdAt }]
      checklists: {
        pre: mkTasks(basePre),
        during: mkTasks(baseDuring),
        post: mkTasks(basePost)
      },
      groups: [], // [{ id, name, pax, rooms, phone, note, boarded, tipPaid, tipAmount, tipNote }]
      headcountManual: 0,
      luggageCount: 0,
      equipment: {
        label: "Tai nghe thuyết minh",
        issued: 0,
        returned: 0
      },
      tipConfig: Object.assign({
        ratePerPax: 0,
        currency: "USD",
        paidDriver: 0,
        paidLocal: 0
      }, (opts && opts.tipConfig) || {}),
      options: [], // [{ id, name, currency, sellPrice, costPrice, entries: { [groupId]: { joined, pax, paid } } }]
      quickNotes: Array.isArray(opts && opts.quickNotes)
        ? opts.quickNotes.map((n) => ({
            id: h.uid("qn"),
            text: typeof n === "string" ? n : String((n && n.text) || ""),
            forTonight: Boolean(typeof n === "string" ? false : (n && n.forTonight)),
            done: Boolean(n && n.done),
            createdAt: new Date().toISOString()
          })).filter((x) => x.text)
        : [], // [{ id, text, forTonight, done, createdAt }]
      incidents: [], // [{ id, dayIndex, date, what, action, lesson, photos: [], createdAt }]
      postReview: {
        issues: "",
        lessons: "",
        vehicleNotes: "",
        vehicleRating: 0
      },
      finance: {
        primaryForeign: (opts && opts.primaryForeign) || "RMB",
        rates: Object.assign(
          { VND: 1, RMB: 4000, USD: 25500, THB: 750, JPY: 170, KRW: 19, EUR: 27500 },
          (opts && opts.customRates) || {},
          (opts && opts.rates) || {}
        ),
        bagCurrencies: [],
        startCash: { VND: 0, RMB: 0, USD: 0 },
        endCash: { VND: 0, RMB: 0, USD: 0 },
        incomeFeeVnd: 0,
        incomeTipVnd: 0,
        incomeOtherVnd: 0,
        settled: false,
        expenses: [] // [{ id, category: "tour"|"personal"|"income", amount, currency, note, dayIndex, date, photoId, createdAt }]
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function createSampleState() {
    const h = NK.h;
    const tpl = defaultChecklistTemplate();

    // Pre-seeded anonymized sample tour (inspired by Beijing route, no personal/sensitive data)
    const day1 = {
      id: h.uid("day"),
      title: "Ngày 1: Hà Nội – Bắc Kinh (Mẫu)",
      subtitle: "Đón đoàn · Sân bay T2 · Nhận phòng khách sạn",
      dayAlert: "Nhớ nhắc khách kiểm tra sạc dự phòng chuẩn 3C (≤ 100Wh) để hành lý xách tay.",
      stops: [
        h.createEmptyStop("flight", {
          time: "08:30",
          title: "Bay Hà Nội → Bắc Kinh (Mẫu)",
          flightNo: "CA884",
          terminal: "T2 Quốc tế",
          summary: "Có mặt trước 3 tiếng làm thủ tục ký gửi và xuất cảnh.",
          docs: ["Hộ chiếu gốc", "Visa"],
          baggage: "Ký gửi 23 kg · Xách tay 5 kg",
          rules: "Không mang chất lỏng > 100ml, bật lửa, dao kéo trong xách tay.",
          status: "done",
          actualStartTime: "08:35",
          actualEndTime: "13:05"
        }),
        h.createEmptyStop("transit", {
          distance: "~45 km",
          duration: "~1 tiếng 15 phút",
          summary: "Xe đón từ sân bay về trung tâm thành phố.",
          wcNote: "Cho khách đi WC tại sảnh sân bay trước khi ra bãi xe."
        }),
        h.createEmptyStop("meal", {
          time: "14:30",
          title: "Nhà hàng cơm đoàn khu Đại Hưng",
          localName: "大兴区团餐餐厅",
          city: "Bắc Kinh",
          summary: "Ăn trưa muộn sau khi hạ cánh.",
          wcTags: ["WC miễn phí", "WC sạch"],
          wcNote: "Nằm cuối tầng 1, có 4 buồng nữ / 3 buồng nam.",
          tasteSpeed: "Lên món nhanh (~10 phút), hơi nhạt so với khẩu vị Việt.",
          parkingStaff: "Bãi đỗ xe rộng ngay trước cửa; có mâm riêng cho tài xế & HDV.",
          status: "done"
        }),
        h.createEmptyStop("hotel", {
          time: "16:30",
          title: "Liming Planet Hotel (Tây Hồng Môn)",
          localName: "北京大兴西红门黎明星球酒店",
          city: "Bắc Kinh",
          address: "Quận Đại Hưng, Bắc Kinh",
          localAddress: "北京市大兴区西红门长福东路3号院6号楼",
          distanceCenter: "~16 km tới Thiên An Môn (~35–45 phút xe)",
          hotelGuestNotes: "Ăn sáng 07:00–09:30 tại tầng 1. Không phát sẵn bàn chải. Giữ thẻ địa chỉ khi ra ngoài.",
          pros: "Phòng rộng, sạch sẽ, yên tĩnh, cách trung tâm thương mại không xa.",
          cons: "Hơi xa khu phố cổ trung tâm; giờ cao điểm buổi sáng dễ tắc đường.",
          nearbyEvening: "Có cửa hàng tiện lợi cách 200m, khu ăn uống tối mở tới 22:00.",
          rating: 4,
          preference: "good",
          status: "current",
          actualStartTime: "16:40"
        })
      ]
    };

    const day2 = {
      id: h.uid("day"),
      title: "Ngày 2: Thiên An Môn – Cố Cung – Vương Phủ Tỉnh",
      subtitle: "Điểm trọng tâm · Cần Hộ chiếu gốc · Đi bộ nhiều",
      dayAlert: "BẮT BUỘC mang Hộ chiếu gốc cho Thiên An Môn và Cố Cung. Nhắc khách từ tối hôm trước!",
      stops: [
        h.createEmptyStop("sight", {
          time: "08:00",
          title: "Quảng trường Thiên An Môn",
          localName: "天安门广场",
          city: "Bắc Kinh",
          summary: "Quảng trường trung tâm rộng 440.000 m²; kiểm tra an ninh rất chặt trước khi vào.",
          docs: ["Hộ chiếu gốc"],
          wcTags: ["WC miễn phí", "WC rộng (đủ đoàn)"],
          wcNote: "WC lớn ở gần lối hầm đi bộ phía Đông quảng trường.",
          rules: "Tuyệt đối không mang bật lửa, dao kéo, flycam, không quay chụp khu vực chốt an ninh.",
          ticketing: "Quét thẳng hộ chiếu gốc qua cổng an ninh, không cần đổi vé giấy.",
          durationAvg: "45–60 phút",
          walkLevel: "Đi bộ nhiều",
          groupPhotoSpot: "Đứng phía Nam đại lộ Trường An lấy trọn lầu thành Thiên An Môn, tránh ngược sáng buổi sáng.",
          notes: "Nên nhắc khách xếp hàng gọn theo nhóm để qua cửa an ninh nhanh.",
          tags: ["An ninh chặt", "Hộ chiếu gốc"]
        }),
        h.createEmptyStop("sight", {
          time: "09:30",
          title: "Cố Cung (Tử Cấm Thành)",
          localName: "故宫博物院",
          city: "Bắc Kinh",
          summary: "Quần thể hoàng cung triều Minh – Thanh. Đi một chiều từ Ngọ Môn ra cổng Thần Vũ.",
          docs: ["Hộ chiếu gốc"],
          wcTags: ["WC miễn phí", "WC sạch"],
          wcNote: "Có nhiều cụm WC sạch dọc hai bên trục chính sau Điện Thái Hòa.",
          durationAvg: "2.5 – 3 tiếng",
          walkLevel: "Đi bộ nhiều",
          elderKids: "Khuôn viên rất rộng, nhiều bậc thềm cao; người lớn tuổi cần đi giày êm. Có nhiều ghế đá nghỉ dọc sân.",
          groupPhotoSpot: "Góc sân Điện Thái Hòa chếch bên phải hoặc tháp góc thành soi bóng hào nước.",
          waitCafe: "Quán cà phê & khu ngồi chờ ngay gần khu vực cổng Thần Vũ (lối ra).",
          shoppingTips: "Kem hình kiến trúc Cố Cung, nam châm tủ lạnh lưu niệm.",
          planB: "Cung Vương Phủ (phủ Hòa Thân) nếu hết vé Cố Cung.",
          rating: 5,
          preference: "good",
          tags: ["UNESCO", "Hộ chiếu gốc"]
        }),
        h.createEmptyStop("meal", {
          time: "13:00",
          title: "Nhà hàng Vịt quay Bắc Kinh",
          localName: "北京烤鸭店",
          city: "Bắc Kinh",
          summary: "Bữa trưa đặc sản vịt quay.",
          wcTags: ["WC miễn phí"],
          tasteSpeed: "Hợp khẩu vị khách Việt, nên dặn bếp lên món nóng.",
          rating: 4,
          preference: "good"
        }),
        h.createEmptyStop("sight", {
          time: "16:00",
          title: "Phố đi bộ Vương Phủ Tỉnh",
          localName: "王府井步行街",
          city: "Bắc Kinh",
          summary: "Tự do mua sắm và thưởng thức ẩm thực đường phố.",
          docs: ["Không cần"],
          hours: "TTTM đóng cửa khoảng 21:30 – 22:00",
          shoppingTips: "Kẹo hồ lô, sữa chua bình gốm, bánh đậu xanh Lữ Đả Cổn.",
          durationAvg: "1.5 – 2 tiếng",
          walkLevel: "Dễ"
        })
      ]
    };

    const tour = createEmptyTour({
      title: "Hà Nội – Bắc Kinh (Tour mẫu)",
      route: "Hà Nội – Bắc Kinh",
      departureDate: h.todayIso(),
      durationText: "2 ngày mẫu (bạn có thể sửa hoặc tạo mới)",
      primaryForeign: "RMB",
      rates: { VND: 1, RMB: 4200, USD: 25500, THB: 750, JPY: 170, KRW: 19, EUR: 27500 },
      days: [day1, day2],
      checklistTemplate: tpl
    });

    tour.contacts.driverName = "Tài xế (nhập tên)";
    tour.contacts.busPlate = "京A·XXXXX";
    tour.contacts.busStartTime = "07:30";
    tour.contacts.driverHourLimit = "10";
    tour.contacts.hotelName = "Liming Planet Hotel";
    tour.checklists.pre[0].done = true;
    tour.checklists.pre[1].done = true;

    tour.groups = [
      { id: h.uid("grp"), name: "Nhóm 1", pax: 4, rooms: "P.301, P.302", phone: "", note: "1 khách ăn chay", boarded: true, tipPaid: true, tipAmount: 120, tipNote: "" },
      { id: h.uid("grp"), name: "Nhóm 2", pax: 2, rooms: "P.305", phone: "", note: "Ngồi hàng đầu (say xe)", boarded: true, tipPaid: false, tipAmount: 60, tipNote: "" },
      { id: h.uid("grp"), name: "Nhóm 3", pax: 3, rooms: "P.308", phone: "", note: "", boarded: false, tipPaid: false, tipAmount: 90, tipNote: "" }
    ];
    tour.headcountManual = 9;
    tour.luggageCount = 10;
    tour.equipment = { label: "Tai nghe thuyết minh", issued: 9, returned: 9 };
    tour.tipConfig = { ratePerPax: 30, currency: "USD", paidDriver: 0, paidLocal: 0 };

    tour.quickNotes = [
      { id: h.uid("qn"), text: "Tối nay nhắc cả đoàn mang Hộ chiếu gốc cho ngày mai đi Thiên An Môn & Cố Cung.", forTonight: true, done: false, createdAt: new Date().toISOString() }
    ];

    tour.finance.startCash = { VND: 5000000, RMB: 2000, USD: 0 };
    tour.finance.endCash = { VND: 0, RMB: 0, USD: 0 };
    tour.finance.incomeFeeVnd = 4000000;
    tour.finance.expenses = [
      { id: h.uid("ex"), category: "tour", amount: 60, currency: "RMB", note: "Mua nước suối cho đoàn", dayIndex: 0, date: h.todayIso(), photoId: null, createdAt: new Date().toISOString() },
      { id: h.uid("ex"), category: "personal", amount: 35, currency: "RMB", note: "Cà phê cá nhân", dayIndex: 0, date: h.todayIso(), photoId: null, createdAt: new Date().toISOString() }
    ];

    return {
      version: 1,
      checklistSeedV2: true,
      activeTourId: tour.id,
      theme: "light",
      checklistTemplate: tpl,
      tours: [tour],
      places: [
        {
          id: h.uid("pl"),
          type: "hotel",
          title: "Liming Planet Hotel (Tây Hồng Môn)",
          localName: "北京大兴西红门黎明星球酒店",
          city: "Bắc Kinh",
          address: "Quận Đại Hưng, Bắc Kinh",
          localAddress: "北京市大兴区西红门长福东路3号院6号楼",
          phone: "",
          distanceCenter: "~16 km tới Thiên An Môn (~35–45 phút xe)",
          hotelGuestNotes: "Ăn sáng 07:00–09:30 tại tầng 1. Không phát sẵn bàn chải. Giữ thẻ địa chỉ khi ra ngoài.",
          pros: "Phòng rộng, sạch sẽ, yên tĩnh, cách trung tâm thương mại không xa.",
          cons: "Hơi xa khu phố cổ trung tâm; giờ cao điểm buổi sáng dễ tắc đường.",
          nearbyEvening: "Có cửa hàng tiện lợi cách 200m, khu ăn uống tối mở tới 22:00.",
          rating: 4,
          preference: "good",
          routes: ["Hà Nội – Bắc Kinh"],
          tags: ["4 sao địa phương"],
          photos: [],
          updatedAt: new Date().toISOString()
        },
        {
          id: h.uid("pl"),
          type: "sight",
          title: "Cố Cung (Tử Cấm Thành)",
          localName: "故宫博物院",
          city: "Bắc Kinh",
          summary: "Quần thể hoàng cung triều Minh – Thanh. Đi một chiều từ Ngọ Môn ra cổng Thần Vũ.",
          docs: ["Hộ chiếu gốc"],
          wcTags: ["WC miễn phí", "WC sạch"],
          wcNote: "Có nhiều cụm WC sạch dọc hai bên trục chính sau Điện Thái Hòa.",
          durationAvg: "2.5 – 3 tiếng",
          walkLevel: "Đi bộ nhiều",
          elderKids: "Khuôn viên rất rộng, nhiều bậc thềm cao; người lớn tuổi cần đi giày êm.",
          groupPhotoSpot: "Góc sân Điện Thái Hòa chếch bên phải hoặc tháp góc thành soi bóng hào nước.",
          waitCafe: "Quán cà phê & khu ngồi chờ ngay gần cổng Thần Vũ (lối ra).",
          planB: "Cung Vương Phủ (phủ Hòa Thân) nếu hết vé Cố Cung.",
          rating: 5,
          preference: "good",
          routes: ["Hà Nội – Bắc Kinh"],
          tags: ["UNESCO", "Hộ chiếu gốc"],
          photos: [],
          updatedAt: new Date().toISOString()
        }
      ],
      trustedContacts: [], // [{ id, name, role, city, phone, rating, note, createdAt }]
      isSample: true
    };
  }

  NK.db = {
    openDb,
    loadState,
    saveState,
    savePhoto,
    getPhoto,
    deletePhoto,
    getAllPhotos,
    getCachedPhoto,
    hydratePhotoElements,
    isUsingFallback,
    savePreImportBackup,
    getPreImportMeta,
    loadPreImportBackup,
    clearPreImportBackup,
    listAllPhotoIds,
    getStorageStats,
    defaultChecklistTemplate,
    mergeChecklistItems,
    migrateStateIfNeeded,
    createEmptyTour,
    createSampleState
  };
})(window);
