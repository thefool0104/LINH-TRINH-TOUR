/* ==========================================================================
   state.js — Central app state, KB sync, finance math, exports & generators
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});

  const ui = {
    tab: "today", // today | itinerary | ops | finance | vault
    opsSub: "checklist", // checklist | groups | tips
    vaultSub: "places", // places | summary | photos | contacts | stats
    reorderMode: false,
    itineraryPanel: "", // "" | "contacts" | "flights" | "docs"
    expenseCat: "tour", // tour | personal | income
    expensePayMethod: "cash", // cash | digital
    expenseTag: "",
    expenseIsAdvance: false,
    expenseNeedReimburse: false,
    expenseMissingReceipt: false,
    expenseFilter: "all", // all | tour | personal | income | advance | reimburse | photos
    expenseDayFilter: "all", // all | active
    groupCheckMode: "board", // board | roomCard | passport
    readOnlyLock: false,
    financeDetailsOpen: false,
    pendingExpensePhotoId: null,
    kbTypeFilter: "all",
    kbCityFilter: "all",
    kbPrefFilter: "all", // all | good | avoid | planb
    kbViewMode: "list", // list | routes
    kbQuery: "",
    photoFilter: "all", // all | hotel | sight | meal | receipt | doc
    photoScope: "tour", // tour | all
    contactCityFilter: "all",
    headcountByGroup: false,
    specialGuestsOnly: false,
    searchScope: "all", // all | tour | places | contacts | finance
    timer: {
      remainingSec: 0,
      totalSec: 0,
      running: false,
      label: "Tập trung đoàn",
      endAt: 0
    }
  };

  let state = null;
  let listeners = [];
  let persistTimer = null;
  const MAX_UNDO = 20;
  let undoStack = []; // [{ label, snapshot }]
  let redoStack = []; // [{ label, snapshot }]

  function getState() {
    return state;
  }

  function setState(newState, skipPersist) {
    state = newState;
    if (!skipPersist) scheduleSave();
    notify();
  }

  function mutate(fn, skipRender) {
    if (!state) return;
    fn(state);
    if (state.isSample) state.isSample = false;
    const t = getActiveTour();
    if (t) t.updatedAt = new Date().toISOString();
    scheduleSave();
    if (!skipRender) notify();
  }

  function pushUndo(label) {
    if (!state) return;
    undoStack.push({
      label: label || "Thao tác gần nhất",
      snapshot: NK.h.cloneDeep(state)
    });
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack = [];
  }

  function popUndoSilent() {
    if (undoStack.length) undoStack.pop();
  }

  function markResurrectedIds(beforeState, afterState) {
    if (!beforeState || !afterState) return;
    const now = new Date().toISOString();
    afterState.restoredAt = afterState.restoredAt || {};
    afterState.deletedIds = afterState.deletedIds || { tours: [], places: [], contacts: [] };
    const bDel = (beforeState.deletedIds) || {};
    const checkKind = (kind, arrKey) => {
      const liveIds = new Set((afterState[arrKey] || []).map((x) => x.id));
      for (const id of (bDel[kind] || [])) {
        if (liveIds.has(id)) {
          afterState.restoredAt[id] = now;
          afterState.deletedIds[kind] = (afterState.deletedIds[kind] || []).filter((x) => x !== id);
          const item = (afterState[arrKey] || []).find((x) => x.id === id);
          if (item) item.updatedAt = now;
        }
      }
    };
    checkKind("tours", "tours");
    checkKind("places", "places");
    checkKind("contacts", "trustedContacts");
  }

  function undo() {
    if (!undoStack.length || !state) return null;
    const entry = undoStack.pop();
    const prevState = state;
    redoStack.push({ label: entry.label, snapshot: NK.h.cloneDeep(prevState) });
    if (redoStack.length > MAX_UNDO) redoStack.shift();
    const next = NK.h.cloneDeep(entry.snapshot);
    markResurrectedIds(prevState, next);
    if (next.activeTourId && !(next.tours || []).some((x) => x.id === next.activeTourId)) {
      next.activeTourId = next.tours && next.tours[0] ? next.tours[0].id : null;
    }
    setState(next, false);
    return entry.label;
  }

  function redo() {
    if (!redoStack.length || !state) return null;
    const entry = redoStack.pop();
    const prevState = state;
    undoStack.push({ label: entry.label, snapshot: NK.h.cloneDeep(prevState) });
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    const next = NK.h.cloneDeep(entry.snapshot);
    markResurrectedIds(prevState, next);
    setState(next, false);
    return entry.label;
  }

  function getHistoryCounts() {
    return {
      undo: undoStack.length,
      redo: redoStack.length,
      undoLabel: undoStack.length ? undoStack[undoStack.length - 1].label : "",
      redoLabel: redoStack.length ? redoStack[redoStack.length - 1].label : ""
    };
  }

  function recordDeleted(kind, id) {
    if (!state || !id) return;
    const now = new Date().toISOString();
    state.deletedIds = state.deletedIds || { tours: [], places: [], contacts: [] };
    state.deletedIds[kind] = Array.isArray(state.deletedIds[kind]) ? state.deletedIds[kind] : [];
    if (!state.deletedIds[kind].includes(id)) {
      state.deletedIds[kind].push(id);
      if (state.deletedIds[kind].length > 300) state.deletedIds[kind].shift();
    }
    state.deletedAt = state.deletedAt || {};
    state.deletedAt[id] = now;
  }

  function unrecordDeleted(kind, id) {
    if (!state || !id) return;
    const now = new Date().toISOString();
    if (state.deletedIds && Array.isArray(state.deletedIds[kind])) {
      state.deletedIds[kind] = state.deletedIds[kind].filter((x) => x !== id);
    }
    state.restoredAt = state.restoredAt || {};
    state.restoredAt[id] = now;
  }

  function moveToTrash(kind, item) {
    if (!state || !item || !item.id) return;
    const now = Date.now();
    state.trash = Array.isArray(state.trash) ? state.trash : [];
    state.trash = state.trash.filter((x) => x && x.id !== item.id);
    state.trash.unshift({
      id: item.id,
      kind, // "tour" | "place"
      label: item.title || "(không tên)",
      meta: kind === "tour"
        ? `${(item.days || []).length} ngày${item.departureDate ? " · " + NK.h.fmtDateShort(item.departureDate) : ""}`
        : `${(NK.STOP_TYPES[item.type] && NK.STOP_TYPES[item.type].label) || "Điểm"}${item.city ? " · " + item.city : ""}`,
      deletedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 30 * 86400000).toISOString(),
      data: NK.h.cloneDeep(item)
    });
    if (state.trash.length > 60) state.trash.length = 60;
  }

  function restoreFromTrash(id) {
    if (!state || !Array.isArray(state.trash)) return null;
    const entry = state.trash.find((x) => x && x.id === id);
    if (!entry) return null;
    const now = new Date().toISOString();
    const data = NK.h.cloneDeep(entry.data);
    data.updatedAt = now;
    if (entry.kind === "tour") {
      unrecordDeleted("tours", data.id);
      if (!(state.tours || []).some((x) => x.id === data.id)) {
        state.tours = state.tours || [];
        state.tours.unshift(data);
      }
      if (!state.activeTourId) state.activeTourId = data.id;
    } else if (entry.kind === "place") {
      unrecordDeleted("places", data.id);
      if (!(state.places || []).some((x) => x.id === data.id)) {
        state.places = state.places || [];
        state.places.unshift(data);
      }
    }
    state.trash = state.trash.filter((x) => x && x.id !== id);
    return entry;
  }

  function deleteFromTrash(id) {
    if (!state || !Array.isArray(state.trash)) return;
    state.trash = state.trash.filter((x) => x && x.id !== id);
  }

  function scheduleSave() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      if (state) NK.db.saveState(state);
      if (NK.sync && NK.sync.scheduleAutoSync) NK.sync.scheduleAutoSync();
    }, 180);
  }

  async function saveNow() {
    clearTimeout(persistTimer);
    if (state) await NK.db.saveState(state);
  }

  function subscribe(fn) {
    listeners.push(fn);
  }

  function notify() {
    for (const fn of listeners) {
      try { fn(); } catch (e) { console.error(e); }
    }
  }

  function getActiveTour() {
    if (!state || !state.tours || !state.tours.length) return null;
    let t = state.tours.find((x) => x.id === state.activeTourId);
    if (!t) {
      t = state.tours[0];
      state.activeTourId = t.id;
    }
    if (t.activeDayIndex === undefined || t.activeDayIndex < 0 || t.activeDayIndex >= t.days.length) {
      t.activeDayIndex = 0;
    }
    return t;
  }

  function getActiveDay(tour) {
    const t = tour || getActiveTour();
    if (!t || !t.days.length) return null;
    return t.days[t.activeDayIndex] || t.days[0];
  }

  function getTotalPax(tour) {
    const t = tour || getActiveTour();
    if (!t) return 0;
    if (t.groups && t.groups.length) {
      return t.groups.reduce((sum, g) => sum + (Number(g.pax) || 0), 0);
    }
    return Number(t.headcountManual) || 0;
  }

  function getSplitPax(tour) {
    const t = tour || getActiveTour();
    if (!t || !(t.groups && t.groups.length)) return 0;
    return t.groups.filter((g) => g.splitOff).reduce((sum, g) => sum + (Number(g.pax) || 0), 0);
  }

  function getActivePax(tour) {
    return Math.max(0, getTotalPax(tour) - getSplitPax(tour));
  }

  function getBoardedPax(tour) {
    const t = tour || getActiveTour();
    if (!t) return 0;
    if (t.groups && t.groups.length && ui.headcountByGroup) {
      return t.groups.filter((g) => g.boarded && !g.splitOff).reduce((sum, g) => sum + (Number(g.pax) || 0), 0);
    }
    return Number(t.headcountManual) || 0;
  }

  /* ---------- Knowledge Base Matching & Sync ---------- */
  const KB_TYPES = new Set(["sight", "hotel", "meal", "rest", "flight", "medical"]);
  const KB_FIELDS = [
    "type", "title", "localName", "city", "address", "localAddress", "phone",
    "summary", "docs", "wcTags", "wcNote", "notes", "rules", "ruleTags", "ticketing",
    "hours", "bestTime", "durationAvg", "walkLevel", "elderKids",
    "groupPhotoSpot", "waitCafe", "shoppingTips", "ticketPrices",
    "seasonNote", "weather", "planB", "isPlanB", "shopMinMins",
    "distanceCenter", "hotelWifi", "hotelBreakfast", "hotelCheckout", "hotelFeatures", "hotelGuestNotes", "pros", "cons", "nearbyEvening",
    "tasteTag", "tasteSpeed", "parkingStaff",
    "airline", "flightNo", "terminal", "aircraftMaker", "aircraftModel",
    "baggage", "baggageChecked", "baggageCarry", "mealType", "mealNote",
    "seatComfort", "seatNote", "flightServices", "flightServiceNote",
    "businessPerks", "taxRefund", "airportProc", "luggageSmoking",
    "rating", "preference", "tags", "gps", "gpsPins"
  ];

  function findMatchingPlace(stop) {
    if (!state || !stop || !KB_TYPES.has(stop.type)) return null;
    if (stop.placeId) {
      const exact = state.places.find((p) => p.id === stop.placeId);
      if (exact) return exact;
    }
    if (stop.type === "flight") {
      const kFno = NK.h.normalizeKey(stop.flightNo);
      const kAir = NK.h.normalizeKey(stop.airline);
      if (kFno && kFno.length >= 3) {
        const byNo = state.places.find((p) => p.type === "flight" && NK.h.normalizeKey(p.flightNo) === kFno);
        if (byNo) return byNo;
      }
      if (kAir && kAir.length >= 3) {
        const byAir = state.places.find((p) => p.type === "flight" && NK.h.normalizeKey(p.airline) === kAir);
        if (byAir) return byAir;
      }
    }
    const kTitle = NK.h.normalizeKey(stop.title);
    const kLocal = NK.h.normalizeKey(stop.localName);
    if (!kTitle && !kLocal) return null;
    return state.places.find((p) => {
      if (p.type !== stop.type) return false;
      const pTitle = NK.h.normalizeKey(p.title);
      const pLocal = NK.h.normalizeKey(p.localName);
      if (kLocal && pLocal && (kLocal === pLocal || kLocal.includes(pLocal) || pLocal.includes(kLocal))) return true;
      if (kTitle && pTitle && (kTitle === pTitle || (kTitle.length >= 5 && pTitle.includes(kTitle)) || (pTitle.length >= 5 && kTitle.includes(pTitle)))) return true;
      return false;
    }) || null;
  }

  function applyPlaceToStop(stop, place, overwriteExisting) {
    if (!stop || !place) return;
    stop.placeId = place.id;
    for (const f of KB_FIELDS) {
      if (f === "type" || f === "title") continue;
      const pv = place[f];
      const sv = stop[f];
      const hasSv = Array.isArray(sv) ? sv.length > 0 : (sv !== null && sv !== undefined && sv !== "" && sv !== 0 && sv !== false);
      const hasPv = Array.isArray(pv) ? pv.length > 0 : (pv !== null && pv !== undefined && pv !== "" && pv !== 0 && pv !== false);
      if (hasPv && (overwriteExisting || !hasSv)) {
        stop[f] = NK.h.cloneDeep(pv);
      }
    }
    // Merge unique photos
    const existingIds = new Set((stop.photos || []).map((x) => x.id));
    for (const ph of (place.photos || [])) {
      if (!existingIds.has(ph.id)) {
        stop.photos = stop.photos || [];
        stop.photos.push(NK.h.cloneDeep(ph));
      }
    }
  }

  function syncStopToPlace(stop, routeName) {
    if (!state || !stop || !KB_TYPES.has(stop.type)) return;
    if (!stop.title || !stop.title.trim()) return;
    // Skip generic unnamed meals like "Ăn trưa tại nhà hàng" unless the user added real notes/photos/rating
    const genericMeal = stop.type === "meal"
      && !stop.localName && !stop.address && !stop.notes && !stop.tasteSpeed
      && !stop.wcNote && !stop.rating && !(stop.photos && stop.photos.length)
      && /^(ăn |bữa )/i.test(stop.title.trim()) && stop.title.trim().length < 32;
    if (genericMeal) return;

    let place = findMatchingPlace(stop);
    if (!place) {
      place = {
        id: NK.h.uid("pl"),
        routes: [],
        photos: []
      };
      state.places.unshift(place);
    }
    stop.placeId = place.id;
    for (const f of KB_FIELDS) {
      if (stop[f] !== undefined) {
        place[f] = NK.h.cloneDeep(stop[f]);
      }
    }
    // Keep clean title (strip prefixes like "Nghỉ đêm tại " when saving a new hotel)
    place.title = String(stop.title)
      .replace(/^(Nghỉ đêm tại|Nhận phòng|Tham quan bên ngoài)\s+/i, "")
      .trim() || stop.title;

    // Merge photos without losing older KB photos
    const seen = new Set((place.photos || []).map((x) => x.id));
    for (const ph of (stop.photos || [])) {
      if (!seen.has(ph.id)) {
        place.photos.push(NK.h.cloneDeep(ph));
        seen.add(ph.id);
      } else {
        const target = place.photos.find((x) => x.id === ph.id);
        if (target && ph.caption) target.caption = ph.caption;
      }
    }
    if (routeName && !place.routes.includes(routeName)) {
      place.routes.push(routeName);
    }
    place.updatedAt = new Date().toISOString();
  }

  function enrichTourFromPlaces(tour) {
    if (!tour || !state) return 0;
    let matched = 0;
    for (const d of tour.days) {
      for (const s of d.stops) {
        const p = findMatchingPlace(s);
        if (p) {
          applyPlaceToStop(s, p, false);
          matched++;
        }
      }
    }
    return matched;
  }

  /* ---------- Hotel Photo Reminder Check ---------- */
  function getMissingHotelPhotos(stop) {
    if (!stop || stop.type !== "hotel") return [];
    const photos = stop.photos || [];
    return NK.HOTEL_PHOTO_CHECKS.filter((label) => {
      const k = NK.h.normalizeKey(label);
      return !photos.some((ph) => {
        const cap = NK.h.normalizeKey((ph.caption || "") + " " + (ph.tag || ""));
        if (k.includes("mat tien")) return cap.includes("mat tien") || cap.includes("cua");
        if (k.includes("bien ten")) return cap.includes("bien ten") || cap.includes("ten");
        if (k.includes("sanh")) return cap.includes("sanh") || cap.includes("luu y");
        return false;
      });
    });
  }

  /* ---------- End-of-Day Soft Reminders ---------- */
  function getDayReminders(tour, dayIndex) {
    const t = tour || getActiveTour();
    if (!t) return [];
    const idx = dayIndex !== undefined ? dayIndex : t.activeDayIndex;
    const day = t.days[idx];
    if (!day) return [];
    const list = [];

    for (const s of day.stops) {
      if (s.type === "hotel" && s.status !== "moved") {
        const missing = getMissingHotelPhotos(s);
        if (missing.length > 0) {
          list.push(`Khách sạn "${s.title}" còn thiếu ảnh: ${missing.join(", ")}.`);
        }
      }
    }

    const dayExpenses = (t.finance.expenses || []).filter((e) => e.dayIndex === idx);
    if (dayExpenses.length === 0) {
      list.push(`Chưa có khoản chi tiêu nào được ghi cho ngày này.`);
    }

    const pendingTonight = (t.quickNotes || []).filter((n) => n.forTonight && !n.done).length;
    if (pendingTonight > 0) {
      list.push(`Có ${pendingTonight} ghi chú "Dặn khách tối nay" chưa xử lý.`);
    }

    return list;
  }

  function getTomorrowDocAlert(tour, dayIndex) {
    const t = tour || getActiveTour();
    if (!t) return null;
    const nextIdx = (dayIndex !== undefined ? dayIndex : t.activeDayIndex) + 1;
    const nextDay = t.days[nextIdx];
    if (!nextDay) return null;
    const needDocs = [];
    for (const s of nextDay.stops) {
      if (s.status === "moved") continue;
      const docs = (s.docs || []).filter((d) => d === "Hộ chiếu gốc" || d === "Visa");
      if (docs.length) {
        needDocs.push(`${s.title} (${docs.join(", ")})`);
      }
    }
    if (!needDocs.length) return null;
    return { dayTitle: nextDay.title, items: needDocs };
  }

  /* ---------- Reordering & Original vs Actual Diff ---------- */
  function moveStopInDay(tour, dayIndex, stopIndex, dir) {
    const day = tour.days[dayIndex];
    if (!day) return false;
    const target = stopIndex + dir;
    if (target < 0 || target >= day.stops.length) return false;
    const [item] = day.stops.splice(stopIndex, 1);
    day.stops.splice(target, 0, item);
    tour.changeLog.unshift({
      id: NK.h.uid("cl"),
      at: new Date().toISOString(),
      text: `Đổi thứ tự "${item.title}" trong ${day.title} (vị trí ${stopIndex + 1} → ${target + 1})`,
      reason: ""
    });
    return true;
  }

  function shiftDayTimes(tour, dayIndex, deltaMin, pendingOnly) {
    const day = tour && tour.days && tour.days[dayIndex];
    const d = Number(deltaMin) || 0;
    if (!day || !d) return 0;
    let count = 0;
    for (const s of (day.stops || [])) {
      if (pendingOnly && (s.status === "done" || s.status === "moved")) continue;
      if (s.time && /\d{1,2}:\d{2}/.test(s.time)) {
        const next = NK.h.shiftTimeString(s.time, d);
        if (next !== s.time) {
          s.time = next;
          count++;
        }
      }
    }
    if (count > 0) {
      tour.changeLog = tour.changeLog || [];
      tour.changeLog.unshift({
        id: NK.h.uid("cl"),
        at: new Date().toISOString(),
        text: `Dời giờ ${d > 0 ? "+" : ""}${d} phút cho ${count} điểm trong ${day.title}`,
        reason: ""
      });
    }
    return count;
  }

  function swapDays(tour, dayA, dayB) {
    if (!tour || !tour.days || dayA === dayB) return false;
    const a = tour.days[dayA];
    const b = tour.days[dayB];
    if (!a || !b) return false;
    const tmpStops = a.stops;
    const tmpSub = a.subtitle;
    const tmpAlert = a.dayAlert;
    a.stops = b.stops;
    a.subtitle = b.subtitle;
    a.dayAlert = b.dayAlert;
    b.stops = tmpStops;
    b.subtitle = tmpSub;
    b.dayAlert = tmpAlert;
    tour.changeLog = tour.changeLog || [];
    tour.changeLog.unshift({
      id: NK.h.uid("cl"),
      at: new Date().toISOString(),
      text: `Hoán đổi toàn bộ ${a.title} ↔ ${b.title}`,
      reason: ""
    });
    return true;
  }

  function swapStopToPlanB(tour, dayIndex, stopId) {
    const day = tour && tour.days && tour.days[dayIndex];
    const st = day && day.stops.find((x) => x.id === stopId);
    if (!st || !st.planB || !st.planB.trim()) return false;
    const oldTitle = st.title || "";
    st.title = st.planB.trim();
    st.planB = oldTitle;
    st.isPlanB = !st.isPlanB;
    tour.changeLog = tour.changeLog || [];
    tour.changeLog.unshift({
      id: NK.h.uid("cl"),
      at: new Date().toISOString(),
      text: `Đổi "${oldTitle}" → Plan B "${st.title}" (${day.title})`,
      reason: ""
    });
    return true;
  }

  function moveStopToDay(tour, fromDayIdx, stopIndex, toDayIdx, reason) {
    if (fromDayIdx === toDayIdx) return false;
    const fromDay = tour.days[fromDayIdx];
    const toDay = tour.days[toDayIdx];
    if (!fromDay || !toDay) return false;
    const [item] = fromDay.stops.splice(stopIndex, 1);
    toDay.stops.push(item);
    tour.changeLog.unshift({
      id: NK.h.uid("cl"),
      at: new Date().toISOString(),
      text: `Chuyển "${item.title}" từ ${fromDay.title} → ${toDay.title}`,
      reason: reason || ""
    });
    return true;
  }

  function computeItineraryDiff(tour) {
    const diffs = [];
    const origMap = new Map();
    (tour.originalDays || []).forEach((d, di) => {
      (d.stops || []).forEach((s, si) => {
        origMap.set(s.id, { dayIdx: di, dayTitle: d.title, pos: si, title: s.title, type: s.type });
      });
    });

    const currIds = new Set();
    tour.days.forEach((d, di) => {
      d.stops.forEach((s, si) => {
        currIds.add(s.id);
        const orig = origMap.get(s.id);
        if (!orig) {
          diffs.push({ kind: "added", label: "Thêm mới", text: `"${s.title}" → ${d.title}` });
        } else if (orig.dayIdx !== di) {
          diffs.push({ kind: "moved", label: "Đổi ngày", text: `"${s.title}": ${orig.dayTitle} → ${d.title}` });
        } else if (orig.pos !== si) {
          diffs.push({ kind: "reordered", label: "Đổi thứ tự", text: `"${s.title}" trong ${d.title} (#${orig.pos + 1} → #${si + 1})` });
        }
        if (s.status === "moved") {
          diffs.push({ kind: "cancelled", label: "Dời / Hủy", text: `"${s.title}" (${d.title})` });
        }
      });
    });

    origMap.forEach((orig, id) => {
      if (!currIds.has(id)) {
        diffs.push({ kind: "removed", label: "Đã xóa", text: `"${orig.title}" (từ ${orig.dayTitle})` });
      }
    });

    return diffs;
  }

  /* ---------- Finance Math ---------- */
  function getTourCurrencies(tour) {
    const t = tour || getActiveTour();
    const set = new Set(["VND"]);
    (NK.DEFAULT_CURRENCIES || []).forEach((c) => set.add(c));
    if (state && state.customRates && typeof state.customRates === "object") {
      Object.keys(state.customRates).forEach((c) => set.add(String(c).toUpperCase()));
    }
    if (t && t.finance) {
      if (t.finance.primaryForeign) set.add(String(t.finance.primaryForeign).toUpperCase());
      if (t.finance.rates && typeof t.finance.rates === "object") {
        Object.keys(t.finance.rates).forEach((c) => set.add(String(c).toUpperCase()));
      }
      (t.finance.bagCurrencies || []).forEach((c) => set.add(String(c).toUpperCase()));
      (t.finance.expenses || []).forEach((e) => { if (e && e.currency) set.add(String(e.currency).toUpperCase()); });
    }
    if (t && t.tipConfig && t.tipConfig.currency) set.add(String(t.tipConfig.currency).toUpperCase());
    if (t && Array.isArray(t.options)) t.options.forEach((o) => { if (o && o.currency) set.add(String(o.currency).toUpperCase()); });
    const removed = new Set((t && t.finance && Array.isArray(t.finance.hiddenCurrencies)) ? t.finance.hiddenCurrencies : []);
    return Array.from(set).filter((c) => c === "VND" || !removed.has(c));
  }

  function getBagCurrencies(tour) {
    const t = tour || getActiveTour();
    const f = (t && t.finance) || {};
    const pf = f.primaryForeign || "RMB";
    const set = new Set(["VND", pf, "USD"]);
    (f.bagCurrencies || []).forEach((c) => set.add(String(c).toUpperCase()));
    Object.entries(f.startCash || {}).forEach(([c, v]) => { if (Number(v) > 0) set.add(c); });
    Object.entries(f.endCash || {}).forEach(([c, v]) => { if (Number(v) > 0) set.add(c); });
    return Array.from(set);
  }

  function getEffectiveRates(tour) {
    const t = tour || getActiveTour();
    const globalRates = (state && state.customRates && typeof state.customRates === "object") ? state.customRates : {};
    const tourRates = (t && t.finance && t.finance.rates) || {};
    return Object.assign({ VND: 1 }, globalRates, tourRates);
  }

  function toVnd(amount, currency, rates) {
    const cur = currency || "VND";
    const r = (rates && Number(rates[cur])) || (cur === "VND" ? 1 : 0);
    return (Number(amount) || 0) * r;
  }

  function sumCashBagVnd(bag, rates) {
    if (!bag) return 0;
    return Object.keys(bag).reduce((sum, cur) => sum + toVnd(bag[cur], cur, rates), 0);
  }

  function calcFinance(tour) {
    const t = tour || getActiveTour();
    const f = t.finance;
    const rates = getEffectiveRates(t);
    const pf = f.primaryForeign || "RMB";

    const startVnd = sumCashBagVnd(f.startCash, rates);
    const hasEndCash = Object.values(f.endCash || {}).some((v) => Number(v) > 0);
    const endVnd = sumCashBagVnd(f.endCash, rates);

    let tourOutVnd = 0;
    let personalOutVnd = 0;
    let incomeInVnd = 0;
    let todayOutVnd = 0;
    let cashOutVnd = 0;
    let cashInVnd = 0;
    let digitalOutVnd = 0;
    let digitalInVnd = 0;
    let advancePendingVnd = 0;
    let reimbursePendingVnd = 0;
    let reimbursePendingCount = 0;
    let missingReceiptCount = 0;
    const byCurTour = {};
    const byCurPersonal = {};
    const byCurIncome = {};
    const byCurToday = {};
    const byCurDigitalOut = {};
    const byCurAdvancePending = {};
    const byTagVnd = {};
    const cashOutByCur = {};
    const cashInByCur = {};

    const addCur = (map, cur, amt) => {
      map[cur] = (map[cur] || 0) + amt;
    };

    for (const e of (f.expenses || [])) {
      const amt = Number(e.amount) || 0;
      const cur = e.currency || "VND";
      const effRate = (cur !== "VND" && Number(e.lockedRate) > 0) ? Number(e.lockedRate) : (cur === "VND" ? 1 : (Number(rates[cur]) || 0));
      const vnd = amt * effRate;
      const isDigital = e.payMethod === "digital";
      if (e.needReimburse && !e.reimbursed) {
        reimbursePendingVnd += vnd;
        reimbursePendingCount++;
      }
      if (e.missingReceipt && !e.photoId) missingReceiptCount++;
      if (e.tag && !e.isAdvance && e.category !== "income") {
        byTagVnd[e.tag] = (byTagVnd[e.tag] || 0) + vnd;
      }
      if (e.isAdvance) {
        if (!e.advanceSettled) {
          advancePendingVnd += vnd;
          addCur(byCurAdvancePending, cur, amt);
          if (isDigital) {
            digitalOutVnd += vnd;
            addCur(byCurDigitalOut, cur, amt);
          } else {
            cashOutVnd += vnd;
            addCur(cashOutByCur, cur, amt);
          }
        }
        continue;
      }
      if (e.category === "tour") {
        tourOutVnd += vnd;
        addCur(byCurTour, cur, amt);
        if (isDigital) {
          digitalOutVnd += vnd;
          addCur(byCurDigitalOut, cur, amt);
        } else {
          cashOutVnd += vnd;
          addCur(cashOutByCur, cur, amt);
        }
        if (e.dayIndex === t.activeDayIndex) {
          todayOutVnd += vnd;
          addCur(byCurToday, cur, amt);
        }
      } else if (e.category === "personal") {
        personalOutVnd += vnd;
        addCur(byCurPersonal, cur, amt);
        if (isDigital) {
          digitalOutVnd += vnd;
          addCur(byCurDigitalOut, cur, amt);
        } else {
          cashOutVnd += vnd;
          addCur(cashOutByCur, cur, amt);
        }
        if (e.dayIndex === t.activeDayIndex) {
          todayOutVnd += vnd;
          addCur(byCurToday, cur, amt);
        }
      } else if (e.category === "income") {
        incomeInVnd += vnd;
        addCur(byCurIncome, cur, amt);
        if (isDigital) {
          digitalInVnd += vnd;
        } else {
          cashInVnd += vnd;
          addCur(cashInByCur, cur, amt);
        }
      }
    }

    const expectedEndVnd = startVnd + cashInVnd - cashOutVnd;
    const cashDiffVnd = hasEndCash ? (endVnd - expectedEndVnd) : null;

    // Also compute per-currency expected cash for VND, primaryForeign, USD + any custom bag currencies
    const bagCurrencies = getBagCurrencies(t);
    const perCurrencyCash = {};
    for (const c of bagCurrencies) {
      const s = Number((f.startCash && f.startCash[c]) || 0);
      const e = Number((f.endCash && f.endCash[c]) || 0);
      const inc = cashInByCur[c] || 0;
      const out = cashOutByCur[c] || 0;
      perCurrencyCash[c] = { start: s, end: e, expected: s + inc - out, diff: e - (s + inc - out) };
    }

    const declaredIncomeVnd = (Number(f.incomeFeeVnd) || 0) + (Number(f.incomeTipVnd) || 0) + (Number(f.incomeOtherVnd) || 0);
    const netAfterPersonalVnd = declaredIncomeVnd - personalOutVnd;
    const rawWalletDeltaVnd = hasEndCash ? (endVnd - startVnd) : null;
    const companyAdvanceVnd = sumCashBagVnd(f.companyAdvance, rates);
    const personalStartVnd = startVnd - companyAdvanceVnd;

    return {
      rates,
      primaryForeign: pf,
      bagCurrencies,
      startVnd,
      companyAdvanceVnd,
      personalStartVnd,
      endVnd,
      hasEndCash,
      tourOutVnd,
      personalOutVnd,
      incomeInVnd,
      todayOutVnd,
      cashOutVnd,
      cashInVnd,
      digitalOutVnd,
      digitalInVnd,
      advancePendingVnd,
      reimbursePendingVnd,
      reimbursePendingCount,
      missingReceiptCount,
      byCurTour,
      byCurPersonal,
      byCurIncome,
      byCurToday,
      byCurDigitalOut,
      byCurAdvancePending,
      byTagVnd,
      expectedEndVnd,
      cashDiffVnd,
      perCurrencyCash,
      declaredIncomeVnd,
      netAfterPersonalVnd,
      rawWalletDeltaVnd
    };
  }

  function getTipOptionIncome(tour) {
    const t = tour || getActiveTour();
    if (!t) return { tipVnd: 0, optionVnd: 0 };
    const rates = getEffectiveRates(t);
    const groups = t.groups || [];
    const tc = t.tipConfig || { ratePerPax: 0, currency: "USD", paidDriver: 0, paidLocal: 0 };
    const tipCur = tc.currency || "USD";
    const getTipAmt = (g) => (g.tipAmount !== undefined && g.tipAmount !== null && g.tipAmount !== "")
      ? Number(g.tipAmount)
      : ((Number(g.pax) || 0) * (Number(tc.ratePerPax) || 0));
    const collected = groups.filter((g) => g.tipPaid).reduce((s, g) => s + getTipAmt(g), 0);
    const myTip = collected - (Number(tc.paidDriver) || 0) - (Number(tc.paidLocal) || 0);
    const tipVnd = Math.round(toVnd(myTip, tipCur, rates));

    let optVnd = 0;
    for (const opt of (t.options || [])) {
      const entries = opt.entries || {};
      let joined = 0;
      let paid = 0;
      groups.forEach((g) => {
        const en = entries[g.id];
        if (en && en.joined) {
          const p = Number(en.pax) || 0;
          joined += p;
          if (en.paid) paid += p;
        }
      });
      const diff = paid * (Number(opt.sellPrice) || 0) - joined * (Number(opt.costPrice) || 0);
      optVnd += toVnd(diff, opt.currency || "RMB", rates);
    }
    return { tipVnd, optionVnd: Math.round(optVnd) };
  }

  function getGroupCollections(tour) {
    const t = tour || getActiveTour();
    if (!t) return [];
    const rates = getEffectiveRates(t);
    const tc = t.tipConfig || { ratePerPax: 0, currency: "USD" };
    const tipCur = tc.currency || "USD";
    const getTipAmt = (g) => (g.tipAmount !== undefined && g.tipAmount !== null && g.tipAmount !== "")
      ? Number(g.tipAmount)
      : ((Number(g.pax) || 0) * (Number(tc.ratePerPax) || 0));
    const add = (map, c, v) => { if (v) map[c] = (map[c] || 0) + v; };

    return (t.groups || []).map((g) => {
      const dueByCur = {};
      const items = [];
      const tipAmt = getTipAmt(g);
      if (tipAmt > 0 && !g.tipPaid) {
        add(dueByCur, tipCur, tipAmt);
        items.push(`Tip ${NK.h.fmtMoney(tipAmt, tipCur)}`);
      }
      for (const opt of (t.options || [])) {
        const en = opt.entries && opt.entries[g.id];
        if (en && en.joined && !en.paid) {
          const amt = (Number(en.pax) || 0) * (Number(opt.sellPrice) || 0);
          if (amt > 0) {
            const oc = opt.currency || "RMB";
            add(dueByCur, oc, amt);
            items.push(`${opt.name} ${NK.h.fmtMoney(amt, oc)}`);
          }
        }
      }
      for (const e of ((t.finance && t.finance.expenses) || [])) {
        if (e.isAdvance && !e.advanceSettled && e.advanceGroupId === g.id) {
          const amt = Number(e.amount) || 0;
          if (amt > 0) {
            const ec = e.currency || "VND";
            add(dueByCur, ec, amt);
            items.push(`Ứng hộ (${e.note}) ${NK.h.fmtMoney(amt, ec)}`);
          }
        }
      }
      const dueVnd = Object.entries(dueByCur).reduce((s, [c, v]) => s + toVnd(v, c, rates), 0);
      return { group: g, dueByCur, dueVnd, items, hasDue: items.length > 0 };
    });
  }

  function getUnpaidTipOptionSummary(tour) {
    const t = tour || getActiveTour();
    if (!t || !(t.groups && t.groups.length)) return { unpaidTipGroups: 0, unpaidTipAmt: 0, tipCur: "USD", unpaidOptEntries: 0 };
    const tc = t.tipConfig || { ratePerPax: 0, currency: "USD" };
    const tipCur = tc.currency || "USD";
    const getTipAmt = (g) => (g.tipAmount !== undefined && g.tipAmount !== null && g.tipAmount !== "")
      ? Number(g.tipAmount)
      : ((Number(g.pax) || 0) * (Number(tc.ratePerPax) || 0));
    let unpaidTipGroups = 0;
    let unpaidTipAmt = 0;
    for (const g of t.groups) {
      const a = getTipAmt(g);
      if (a > 0 && !g.tipPaid) {
        unpaidTipGroups++;
        unpaidTipAmt += a;
      }
    }
    let unpaidOptEntries = 0;
    for (const opt of (t.options || [])) {
      for (const g of t.groups) {
        const en = opt.entries && opt.entries[g.id];
        if (en && en.joined && !en.paid) unpaidOptEntries++;
      }
    }
    return { unpaidTipGroups, unpaidTipAmt, tipCur, unpaidOptEntries };
  }

  function generateExpensesCsv(tour) {
    const t = tour || getActiveTour();
    if (!t) return "";
    const csv = NK.h.csvEscape;
    const rates = getEffectiveRates(t);
    const catLabel = { tour: "Chi Doan", personal: "Ca nhan", income: "Khoan Thu" };
    const groups = t.groups || [];
    const header = ["Ngay", "Gio", "Loai", "The", "Noi dung", "So tien", "Loai tien", "Ty gia VND", "Quy doi VND", "Phuong thuc", "Ung ho", "Trang thai ung ho", "Nhom ung ho", "Can hoan CTy", "Chua co HD"];
    const rows = [header.map(csv).join(",")];
    const list = ((t.finance && t.finance.expenses) || []).slice().sort((a, b) =>
      String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
    );
    for (const e of list) {
      const dayLbl = (e.dayIndex !== undefined && t.days[e.dayIndex]) ? `Ngay ${e.dayIndex + 1}` : (e.date || "");
      const hm = e.createdAt ? NK.h.formatHmFromDate(e.createdAt) : "";
      const cur = e.currency || "VND";
      const rate = cur === "VND" ? 1 : ((Number(e.lockedRate) > 0 ? Number(e.lockedRate) : Number(rates[cur])) || 0);
      const vnd = Math.round((Number(e.amount) || 0) * rate);
      const grp = e.advanceGroupId ? (groups.find((g) => g.id === e.advanceGroupId) || {}).name || "" : "";
      rows.push([
        dayLbl,
        hm,
        e.isAdvance ? "Ung ho" : (catLabel[e.category] || e.category || ""),
        e.tag || "",
        e.note || "",
        Number(e.amount) || 0,
        cur,
        rate,
        vnd,
        e.payMethod === "digital" ? "Vi dien tu / The" : "Tien mat",
        e.isAdvance ? "Co" : "Khong",
        e.isAdvance ? (e.advanceSettled ? "Da thu lai" : "Chua thu") : "",
        grp,
        e.needReimburse ? (e.reimbursed ? "Da hoan" : "Can hoan") : "",
        (e.missingReceipt && !e.photoId) ? "Thieu HD" : ""
      ].map(csv).join(","));
    }
    return "\uFEFF" + rows.join("\r\n");
  }

  function formatTipOptionSummaryCopy(tour) {
    const t = tour || getActiveTour();
    if (!t) return "";
    const h = NK.h;
    const rates = getEffectiveRates(t);
    const groups = t.groups || [];
    const tc = t.tipConfig || { ratePerPax: 0, currency: "USD", paidDriver: 0, paidLocal: 0 };
    const cur = tc.currency || "USD";
    const getTip = (g) => (g.tipAmount !== undefined && g.tipAmount !== null && g.tipAmount !== "") ? Number(g.tipAmount) : (Number(g.pax) || 0) * (Number(tc.ratePerPax) || 0);
    const exp = groups.reduce((s, g) => s + getTip(g), 0);
    const col = groups.filter((g) => g.tipPaid).reduce((s, g) => s + getTip(g), 0);
    const rem = Math.max(0, exp - col);
    const my = col - (Number(tc.paidDriver) || 0) - (Number(tc.paidLocal) || 0);
    const toV = (a, c) => c !== "VND" && rates[c] ? ` (≈ ${h.fmtMoney(a * Number(rates[c]), "VND")})` : "";
    const lines = [
      `ĐỐI CHIẾU TIP & OPTION — ${t.title}`,
      "",
      `[TIỀN TIP (${cur})]`,
      `- Đã thu: ${h.fmtMoney(col, cur)}${toV(col, cur)} · Chưa thu: ${h.fmtMoney(rem, cur)}`,
      `- Đã chia Tài xế: ${h.fmtMoney(tc.paidDriver || 0, cur)} · Local Guide: ${h.fmtMoney(tc.paidLocal || 0, cur)}`,
      `- Còn của mình: ${h.fmtMoney(my, cur)}${toV(my, cur)}`
    ];
    if ((t.options || []).length) {
      lines.push("", "[OPTION TOUR]");
      for (const opt of t.options) {
        let j = 0; let p = 0;
        groups.forEach((g) => {
          const en = opt.entries && opt.entries[g.id];
          if (en && en.joined) { j += Number(en.pax) || 0; if (en.paid) p += Number(en.pax) || 0; }
        });
        const rev = p * (Number(opt.sellPrice) || 0);
        const cost = j * (Number(opt.costPrice) || 0);
        const diff = rev - cost;
        const oc = opt.currency || "RMB";
        lines.push(`- ${opt.name}: ĐK ${j} kh, đã thu ${p}/${j} · Thu ${h.fmtMoney(rev, oc)} · Gốc ${h.fmtMoney(cost, oc)} · Chênh ${h.fmtMoney(diff, oc)}${toV(diff, oc)}`);
      }
    }
    return lines.join("\n");
  }

  function formatBoardingStatusCopy(tour) {
    const t = tour || getActiveTour();
    if (!t) return "";
    const groups = t.groups || [];
    const active = getActivePax(t);
    const split = getSplitPax(t);
    const boarded = groups.filter((g) => g.boarded && !g.splitOff).reduce((s, g) => s + (Number(g.pax) || 0), 0);
    const missing = groups.filter((g) => !g.boarded && !g.splitOff);
    const splitTxt = split ? ` (${split} tách đoàn)` : "";
    if (!missing.length) return `Đủ ${boarded}/${active} khách${splitTxt}.`;
    const list = missing.map((g) => `${g.name} (${g.pax || 0} kh${g.phone ? " – " + g.phone : ""})`).join("; ");
    return `Đã lên ${boarded}/${active} khách${splitTxt} — Còn thiếu ${active - boarded}: ${list}.`;
  }

  function getPreviousTourRate(cur, excludeTourId) {
    if (!state || !cur || cur === "VND") return 0;
    const tours = (state.tours || []).filter((t) => t.id !== excludeTourId).slice().sort((a, b) =>
      String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""))
    );
    for (const t of tours) {
      const r = t.finance && t.finance.rates && Number(t.finance.rates[cur]);
      if (r > 0) return r;
    }
    return 0;
  }

  function isTourRatesStale(tour) {
    if (!tour) return false;
    const ref = (tour.finance && tour.finance.ratesUpdatedAt) || tour.createdAt;
    if (!ref) return false;
    const ms = new Date(ref).getTime();
    if (isNaN(ms)) return false;
    return (Date.now() - ms) > 30 * 86400000;
  }

  function getExchangeAverage(tour, cur) {
    const logs = (tour && Array.isArray(tour.exchangeLogs) ? tour.exchangeLogs : []).filter((x) => x.currency === cur);
    let totalF = 0; let totalV = 0;
    logs.forEach((x) => { totalF += Number(x.foreign) || 0; totalV += Number(x.vnd) || 0; });
    return { count: logs.length, totalForeign: totalF, totalVnd: totalV, avgRate: totalF > 0 ? Math.round((totalV / totalF) * 100) / 100 : 0 };
  }

  function getSpecialGuestHighlights(tour) {
    const groups = (tour && tour.groups) || [];
    return groups.filter((g) => g.note && g.note.trim()).map((g) => ({ name: g.name, note: g.note.trim() }));
  }

  function getTodayBirthdays(tour, dayIndex) {
    const groups = (tour && tour.groups) || [];
    const iso = (tour && tour.departureDate) ? NK.h.addDaysIso(tour.departureDate, dayIndex || 0) : NK.h.todayIso();
    const parts = String(iso).split("-");
    if (parts.length !== 3) return [];
    const dm = `${parts[2]}/${parts[1]}`;
    const dmAlt = `${parseInt(parts[2], 10)}/${parseInt(parts[1], 10)}`;
    return groups.filter((g) => {
      const b = String(g.birthday || "").trim();
      return b && (b === dm || b === dmAlt);
    });
  }

  function getPlaceVisitStats(place) {
    if (!state || !place) return { count: 0, lastDate: "" };
    const kT = NK.h.normalizeKey(place.title);
    const kL = NK.h.normalizeKey(place.localName);
    let count = 0;
    let lastDate = "";
    for (const t of (state.tours || [])) {
      let hit = false;
      for (const d of (t.days || [])) {
        for (const s of (d.stops || [])) {
          if (s.placeId === place.id || (s.type === place.type && ((kT && NK.h.normalizeKey(s.title) === kT) || (kL && NK.h.normalizeKey(s.localName) === kL)))) {
            hit = true;
            break;
          }
        }
        if (hit) break;
      }
      if (hit) {
        count++;
        const dt = t.departureDate || t.createdAt || "";
        if (dt && (!lastDate || String(dt) > String(lastDate))) lastDate = dt;
      }
    }
    return { count, lastDate };
  }

  function collectTourLessons(tour) {
    if (!tour) return [];
    const out = [];
    const pr = tour.postReview || {};
    if (pr.lessons && pr.lessons.trim()) out.push({ source: "Tổng kết chung", text: pr.lessons.trim() });
    (tour.incidents || []).forEach((inc) => {
      if (inc.lesson && inc.lesson.trim()) out.push({ source: `Sự cố (${tour.days[inc.dayIndex] ? `Ngày ${inc.dayIndex + 1}` : "Tour"})`, text: inc.lesson.trim() });
    });
    (tour.days || []).forEach((d, di) => {
      (d.stops || []).forEach((s) => {
        if (s.isLessonStar || s.preference === "avoid") {
          const txt = [s.notes, s.cons, s.rules].filter(Boolean).join(" · ") || (s.preference === "avoid" ? "Đánh dấu Cần né" : "Điểm gắn dấu rút kinh nghiệm");
          out.push({ source: `${s.title} (Ngày ${di + 1})`, text: txt });
        }
      });
    });
    return out;
  }

  function isBackupStale(appState) {
    const s = appState || state;
    if (!s || s.isSample || !(s.tours && s.tours.length)) return false;
    if (!s.lastBackupAt) {
      const oldest = (s.tours || []).map((t) => t.createdAt || "").filter(Boolean).sort()[0];
      if (!oldest) return false;
      return (Date.now() - new Date(oldest).getTime()) > 14 * 86400000;
    }
    return (Date.now() - new Date(s.lastBackupAt).getTime()) > 14 * 86400000;
  }

  function formatCurMap(map) {
    const entries = Object.entries(map || {}).filter(([, v]) => Math.abs(v) > 0.0001);
    if (!entries.length) return "0 ₫";
    return entries.map(([c, v]) => NK.h.fmtMoney(v, c)).join(" + ");
  }

  /* ---------- Copy Formatters & Generators ---------- */
  function formatStopCopy(stop) {
    const typeLabel = (NK.STOP_TYPES[stop.type] && NK.STOP_TYPES[stop.type].label) || "Điểm dừng";
    const lines = [];
    lines.push(`[${typeLabel.toUpperCase()}] ${stop.title}`);
    if (stop.localName) lines.push(`Tên bản địa: ${stop.localName}`);
    if (stop.city) lines.push(`Khu vực: ${stop.city}`);
    if (stop.address) lines.push(`Địa chỉ: ${stop.address}`);
    if (stop.localAddress) lines.push(`Địa chỉ bản địa: ${stop.localAddress}`);
    if (stop.phone) lines.push(`Điện thoại: ${stop.phone}`);
    if (stop.rating) lines.push(`Đánh giá: ${"★".repeat(stop.rating)}${"☆".repeat(5 - stop.rating)} (${stop.rating}/5)${stop.preference === "good" ? " — Nên quay lại" : stop.preference === "avoid" ? " — Cần né" : ""}`);

    if (stop.type === "hotel") {
      if (stop.distanceCenter) lines.push(`Khoảng cách trung tâm: ${stop.distanceCenter}`);
      if (stop.hotelGuestNotes) lines.push(`Dặn dò của KS cho khách: ${stop.hotelGuestNotes}`);
      if (stop.pros) lines.push(`Ưu thế: ${stop.pros}`);
      if (stop.cons) lines.push(`Khuyết điểm: ${stop.cons}`);
      if (stop.nearbyEvening) lines.push(`Xung quanh buổi tối: ${stop.nearbyEvening}`);
    } else if (stop.type === "meal" || stop.type === "rest") {
      if (stop.tasteSpeed) lines.push(`Khẩu vị / Phục vụ: ${stop.tasteSpeed}`);
      if (stop.wcTags && stop.wcTags.length) lines.push(`WC: ${stop.wcTags.join(", ")}${stop.wcNote ? " — " + stop.wcNote : ""}`);
      else if (stop.wcNote) lines.push(`WC: ${stop.wcNote}`);
      if (stop.parkingStaff) lines.push(`Đỗ xe / HDV & Tài xế: ${stop.parkingStaff}`);
    } else if (stop.type === "sight") {
      if (stop.summary) lines.push(`Tóm tắt: ${stop.summary}`);
      if (stop.docs && stop.docs.length) lines.push(`Giấy tờ cần mang: ${stop.docs.join(", ")}`);
      if (stop.wcTags && stop.wcTags.length) lines.push(`WC: ${stop.wcTags.join(", ")}${stop.wcNote ? " — " + stop.wcNote : ""}`);
      else if (stop.wcNote) lines.push(`WC: ${stop.wcNote}`);
      if (stop.ticketing) lines.push(`Cổng vào / Đổi vé: ${stop.ticketing}`);
      if (stop.hours) lines.push(`Giờ mở/đóng cửa: ${stop.hours}`);
      if (stop.bestTime) lines.push(`Giờ đẹp nên có mặt: ${stop.bestTime}`);
      if (stop.durationAvg) lines.push(`Thời lượng TB: ${stop.durationAvg}`);
      if (stop.walkLevel) lines.push(`Mức độ đi bộ: ${stop.walkLevel}`);
      if (stop.rules) lines.push(`Lưu ý / Điều cấm kỵ: ${stop.rules}`);
      if (stop.elderKids) lines.push(`Người lớn tuổi / Trẻ nhỏ: ${stop.elderKids}`);
      if (stop.groupPhotoSpot) lines.push(`Góc chụp ảnh đoàn: ${stop.groupPhotoSpot}`);
      if (stop.waitCafe) lines.push(`Chỗ ngồi chờ / Cà phê: ${stop.waitCafe}`);
      if (stop.shoppingTips) lines.push(`Đặc sản / Mua sắm: ${stop.shoppingTips}`);
      if (stop.ticketPrices) lines.push(`Giá vé thực tế: ${stop.ticketPrices}`);
      if (stop.planB) lines.push(`Dự phòng (Plan B): ${stop.planB}`);
    } else if (stop.type === "flight") {
      if (stop.airline) lines.push(`Hãng bay: ${stop.airline}`);
      if (stop.flightNo) lines.push(`Chuyến bay: ${stop.flightNo}`);
      const ac = [stop.aircraftMaker, stop.aircraftModel].filter(Boolean).join(" ");
      if (ac) lines.push(`Loại máy bay: ${ac}`);
      if (stop.terminal) lines.push(`Nhà ga: ${stop.terminal}`);
      if (stop.baggageChecked || stop.baggageCarry) {
        lines.push(`Hành lý: ${[stop.baggageChecked ? `Ký gửi ${stop.baggageChecked}` : "", stop.baggageCarry ? `Xách tay ${stop.baggageCarry}` : ""].filter(Boolean).join(" · ")}`);
      } else if (stop.baggage) {
        lines.push(`Hành lý: ${stop.baggage}`);
      }
      if (stop.mealType || stop.mealNote) lines.push(`Suất ăn trên bay: ${[stop.mealType, stop.mealNote].filter(Boolean).join(" — ")}`);
      if (stop.seatComfort || stop.seatNote) lines.push(`Chỗ ngồi: ${[stop.seatComfort, stop.seatNote].filter(Boolean).join(" — ")}`);
      if ((stop.flightServices && stop.flightServices.length) || stop.flightServiceNote) {
        lines.push(`Phục vụ: ${[...(stop.flightServices || []), stop.flightServiceNote].filter(Boolean).join(" — ")}`);
      }
      if (stop.businessPerks) lines.push(`Ưu đãi Thương gia: ${stop.businessPerks}`);
      if (stop.taxRefund) lines.push(`Hoàn thuế: ${stop.taxRefund}`);
      if (stop.rules) lines.push(`Lưu ý an ninh: ${stop.rules}`);
    }

    if (stop.seasonNote) lines.push(`Lưu ý theo mùa: ${stop.seasonNote}`);
    if (stop.notes) lines.push(`Ghi chú cá nhân: ${stop.notes}`);
    const pins = NK.h.getStopPins(stop);
    if (pins.length) {
      lines.push("Vị trí đã ghim:");
      for (const p of pins) {
        const lk = NK.h.pinMapLinks(p.lat, p.lng, stop.localName || stop.title || p.label);
        lines.push(`- ${p.label} (${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}): Google Maps ${lk.google} | Amap ${lk.amap}`);
      }
    }
    return lines.join("\n");
  }

  function formatIncidentCopy(inc, tour) {
    const day = tour && tour.days[inc.dayIndex];
    return [
      `[SỰ CỐ TOUR] ${tour ? tour.title : ""}`,
      day ? `Ngày: ${day.title}` : (inc.date ? `Ngày: ${NK.h.fmtDateShort(inc.date)}` : ""),
      `- Sự cố: ${inc.what}`,
      `- Đã xử lý: ${inc.action || "(chưa ghi)"}`,
      `- Bài học rút ra: ${inc.lesson || "(chưa ghi)"}`
    ].filter(Boolean).join("\n");
  }

  function generateZaloBrief(tour, dayIndex) {
    const t = tour || getActiveTour();
    if (!t) return "";
    const idx = dayIndex !== undefined ? dayIndex : Math.min(t.activeDayIndex + 1, t.days.length - 1);
    const day = t.days[idx];
    if (!day) return "";

    const lines = [];
    lines.push(`Kính gửi Quý khách lịch trình & lưu ý ${day.title}:`);
    lines.push("");

    const activeStops = day.stops.filter((s) => s.type !== "transit" && s.status !== "moved");
    const firstTime = (activeStops[0] && activeStops[0].time) || t.contacts.busStartTime || "";
    lines.push(`• Giờ tập trung / xuất phát: ${firstTime ? `${firstTime} (tại sảnh khách sạn)` : "[nhập giờ tập trung trước khi gửi]"}`);

    const docsSet = new Set();
    const rulesList = [];
    let hasWalkHeavy = false;
    let hotel = null;

    if (activeStops.length) {
      lines.push("• Lịch trình dự kiến:");
      for (const s of activeStops) {
        const prefix = s.time ? `${s.time} – ` : "";
        lines.push(`  - ${prefix}${s.title}`);
        (s.docs || []).forEach((d) => {
          if (d !== "Không cần") docsSet.add(d);
        });
        if (s.walkLevel === "Đi bộ nhiều" || s.walkLevel === "Nhiều dốc / bậc thang") hasWalkHeavy = true;
        if (s.ruleTags && s.ruleTags.length) rulesList.push(`${s.title}: ${s.ruleTags.join(", ")}`);
        if (s.rules) rulesList.push(`${s.title}: ${s.rules}`);
        if (s.type === "flight" && (s.flightGate || s.flightBelt)) {
          rulesList.push(`${s.flightNo || s.title}: ${[s.flightGate ? `Cửa (Gate) ${s.flightGate}` : "", s.flightBelt ? `Băng chuyền ${s.flightBelt}` : ""].filter(Boolean).join(" · ")}`);
        }
        if (s.type === "hotel") hotel = s;
      }
    }

    lines.push("");
    lines.push("• Lưu ý quan trọng:");
    if (docsSet.size) {
      lines.push(`  - GIẤY TỜ BẮT BUỘC: ${Array.from(docsSet).join(", ")}.`);
    }
    if (hasWalkHeavy) {
      lines.push("  - Ngày này đi bộ nhiều, Quý khách vui lòng đi giày thể thao/đế mềm thoải mái.");
    }
    if (day.dayAlert) {
      lines.push(`  - ${day.dayAlert}`);
    }
    for (const r of rulesList.slice(0, 3)) {
      lines.push(`  - ${r}`);
    }

    const tonightNotes = (t.quickNotes || []).filter((n) => n.forTonight && !n.done);
    for (const n of tonightNotes) {
      lines.push(`  - ${n.text}`);
    }

    const prevDay = idx > 0 ? t.days[idx - 1] : null;
    const morningHotel = prevDay ? (prevDay.stops || []).filter((s) => s.type === "hotel" && s.status !== "moved").slice(-1)[0] : hotel;
    if (morningHotel && (morningHotel.hotelBreakfast || morningHotel.hotelCheckout)) {
      lines.push("");
      lines.push(`• Buổi sáng tại ${morningHotel.title}:`);
      if (morningHotel.hotelBreakfast) lines.push(`  - Ăn sáng: ${morningHotel.hotelBreakfast}`);
      if (morningHotel.hotelCheckout && (!hotel || hotel.title !== morningHotel.title)) {
        lines.push(`  - Trả phòng (check-out): ${morningHotel.hotelCheckout}`);
      }
    }

    if (hotel) {
      lines.push("");
      lines.push(`• Khách sạn tối nay: ${hotel.title}`);
      if (hotel.localAddress) lines.push(`  Địa chỉ: ${hotel.localAddress}`);
      if (hotel.hotelWifi) lines.push(`  Wi-Fi: ${hotel.hotelWifi}`);
      if (hotel.hotelBreakfast && hotel !== morningHotel) lines.push(`  Ăn sáng: ${hotel.hotelBreakfast}`);
      if (hotel.hotelCheckout && hotel !== morningHotel) lines.push(`  Giờ trả phòng: ${hotel.hotelCheckout}`);
    }

    lines.push("");
    lines.push("Chúc Quý khách nghỉ ngơi thật tốt để mai có một ngày tham quan nhiều niềm vui!");
    return lines.join("\n");
  }

  function generateTourMarkdown(tour) {
    const t = tour || getActiveTour();
    if (!t) return "";
    const h = NK.h;
    const fin = calcFinance(t);
    const diffs = computeItineraryDiff(t);
    const lines = [];

    lines.push(`# Nhật ký Tour: ${t.title}`);
    lines.push("");
    lines.push(`- **Tuyến:** ${t.route || "(chưa ghi)"}`);
    lines.push(`- **Ngày khởi hành:** ${h.fmtDateShort(t.departureDate)} ${t.durationText ? `(${t.durationText})` : ""}`);
    lines.push(`- **Tổng số khách:** ${getTotalPax(t)} (${(t.groups || []).length} nhóm)`);
    lines.push(`- **Trạng thái quyết toán:** ${t.finance.settled ? "Đã quyết toán xong" : "Chưa quyết toán"}`);
    lines.push(`- **Xuất lúc:** ${h.fmtDateTime(new Date().toISOString())}`);
    lines.push("");

    // Contacts
    const c = t.contacts || {};
    if (c.driverName || c.busPlate || c.operatorName || c.localGuideName) {
      lines.push("## 1. Đầu mối vận hành");
      if (c.driverName || c.busPlate) lines.push(`- **Tài xế:** ${c.driverName || ""} ${c.driverPhone ? `(${c.driverPhone})` : ""} — Biển số: ${c.busPlate || ""} (Giới hạn: ${c.driverHourLimit || "?"}h/ngày)`);
      if (c.operatorName) lines.push(`- **Điều hành:** ${c.operatorName} ${c.operatorPhone ? `(${c.operatorPhone})` : ""}`);
      if (c.localGuideName) lines.push(`- **Local Guide:** ${c.localGuideName} ${c.localGuidePhone ? `(${c.localGuidePhone})` : ""}`);
      lines.push("");
    }

    // Itinerary diffs
    if (diffs.length || (t.changeLog && t.changeLog.length)) {
      lines.push("## 2. Thay đổi lịch trình (Gốc vs Thực tế)");
      for (const d of diffs) {
        lines.push(`- **[${d.label}]** ${d.text}`);
      }
      for (const cl of (t.changeLog || []).slice().reverse()) {
        lines.push(`- ${h.fmtDateTime(cl.at)}: ${cl.text}${cl.reason ? ` — Lý do: ${cl.reason}` : ""}`);
      }
      lines.push("");
    }

    // Days & Stops
    lines.push("## 3. Nhật ký chi tiết theo ngày");
    t.days.forEach((d) => {
      lines.push(`### ${d.title}`);
      if (d.dayAlert) lines.push(`> Lưu ý ngày: ${d.dayAlert}`);
      lines.push("");
      for (const s of d.stops) {
        const tm = NK.STOP_TYPES[s.type] || { label: "Điểm" };
        const st = NK.STOP_STATUSES[s.status] || { label: "" };
        const actual = s.actualStartTime ? ` *(thực tế ${s.actualStartTime}${s.actualEndTime ? "–" + s.actualEndTime : ""})*` : "";
        lines.push(`- **${s.time ? s.time + " · " : ""}[${tm.label}] ${s.title}**${s.localName ? ` (${s.localName})` : ""} — *${st.label}*${actual}`);
        if (s.summary) lines.push(`  - Tóm tắt: ${s.summary}`);
        if (s.docs && s.docs.length) lines.push(`  - Giấy tờ: ${s.docs.join(", ")}`);
        if ((s.wcTags && s.wcTags.length) || s.wcNote) lines.push(`  - WC: ${[...(s.wcTags || []), s.wcNote].filter(Boolean).join(" — ")}`);
        if (s.type === "hotel") {
          if (s.distanceCenter) lines.push(`  - Cách trung tâm: ${s.distanceCenter}`);
          if (s.hotelGuestNotes) lines.push(`  - Dặn dò KS: ${s.hotelGuestNotes}`);
          if (s.pros) lines.push(`  - Ưu thế: ${s.pros}`);
          if (s.cons) lines.push(`  - Khuyết điểm: ${s.cons}`);
        }
        if (s.type === "flight") {
          const ac = [s.aircraftMaker, s.aircraftModel].filter(Boolean).join(" ");
          if (s.airline || ac) lines.push(`  - Hãng / Máy bay: ${[s.airline, ac].filter(Boolean).join(" · ")}`);
          if (s.baggageChecked || s.baggageCarry) lines.push(`  - Hành lý: ${[s.baggageChecked ? `Ký gửi ${s.baggageChecked}` : "", s.baggageCarry ? `Xách tay ${s.baggageCarry}` : ""].filter(Boolean).join(" · ")}`);
          else if (s.baggage) lines.push(`  - Hành lý: ${s.baggage}`);
          if (s.mealType || s.mealNote) lines.push(`  - Suất ăn: ${[s.mealType, s.mealNote].filter(Boolean).join(" — ")}`);
          if (s.seatComfort || s.seatNote) lines.push(`  - Chỗ ngồi: ${[s.seatComfort, s.seatNote].filter(Boolean).join(" — ")}`);
          if ((s.flightServices && s.flightServices.length) || s.flightServiceNote) lines.push(`  - Phục vụ: ${[...(s.flightServices || []), s.flightServiceNote].filter(Boolean).join(" — ")}`);
          if (s.businessPerks) lines.push(`  - Ưu đãi Thương gia: ${s.businessPerks}`);
        }
        if (s.tasteSpeed) lines.push(`  - Khẩu vị / Phục vụ: ${s.tasteSpeed}`);
        if (s.rules) lines.push(`  - Lưu ý / Cấm kỵ: ${s.rules}`);
        if (s.notes) lines.push(`  - Ghi chú cá nhân: ${s.notes}`);
        if (s.rating) lines.push(`  - Đánh giá: ${s.rating}/5${s.preference === "good" ? " (Nên quay lại)" : s.preference === "avoid" ? " (Cần né)" : ""}`);
        const sPins = h.getStopPins(s);
        if (sPins.length) {
          lines.push(`  - Vị trí đã ghim: ${sPins.map((p) => {
            const lk = h.pinMapLinks(p.lat, p.lng, s.localName || s.title || p.label);
            return `${p.label} ([Google](${lk.google}) · [Amap](${lk.amap}))`;
          }).join("; ")}`);
        }
        if (s.photos && s.photos.length) {
          lines.push(`  - Ảnh đã chụp (${s.photos.length}): ${s.photos.map((p, i) => p.caption || `Ảnh ${i + 1}`).join(", ")}`);
        }
      }
      lines.push("");
    });

    // Checklists summary
    lines.push("## 4. Tiến độ Checklist 3 giai đoạn");
    const stageNames = { pre: "Trước tour", during: "Trong tour", post: "Sau tour" };
    ["pre", "during", "post"].forEach((k) => {
      const arr = t.checklists[k] || [];
      const done = arr.filter((x) => x.done).length;
      lines.push(`- **${stageNames[k]}:** ${done}/${arr.length} hoàn thành`);
      arr.filter((x) => !x.done).forEach((x) => lines.push(`  - [ ] ${x.text}`));
    });
    lines.push("");

    // Incidents & Post review
    lines.push("## 5. Sự cố & Tổng kết rút kinh nghiệm");
    if (t.incidents && t.incidents.length) {
      for (const inc of t.incidents) {
        lines.push(`- **Sự cố:** ${inc.what}`);
        if (inc.action) lines.push(`  - Xử lý: ${inc.action}`);
        if (inc.lesson) lines.push(`  - Bài học: ${inc.lesson}`);
      }
    } else {
      lines.push("- Không có sự cố nào được ghi nhận.");
    }
    if (t.postReview.issues) lines.push(`- **Vấn đề phát sinh chung:** ${t.postReview.issues}`);
    if (t.postReview.lessons) lines.push(`- **Lưu ý cho lần sau:** ${t.postReview.lessons}`);
    if (t.postReview.vehicleNotes || t.postReview.vehicleRating) {
      lines.push(`- **Đánh giá Xe & Tài xế (${t.postReview.vehicleRating || 0}/5):** ${t.postReview.vehicleNotes || ""}`);
    }
    lines.push("");

    // Finance
    lines.push("## 6. Tổng hợp Tài chính & Chi tiêu (Cá nhân)");
    lines.push(`- **Tiền mang đi ngày xuất phát:** ${formatCurMap(t.finance.startCash)} (~${h.fmtMoney(fin.startVnd, "VND")})`);
    lines.push(`- **Tổng Chi cho Đoàn:** ${formatCurMap(fin.byCurTour)} (~${h.fmtMoney(fin.tourOutVnd, "VND")})`);
    lines.push(`- **Tổng Chi Cá nhân:** ${formatCurMap(fin.byCurPersonal)} (~${h.fmtMoney(fin.personalOutVnd, "VND")})`);
    lines.push(`- **Tổng Khoản Thu:** ${formatCurMap(fin.byCurIncome)} (~${h.fmtMoney(fin.incomeInVnd, "VND")})`);
    lines.push(`- **Tiền dự kiến còn lại:** ${h.fmtMoney(fin.expectedEndVnd, "VND")}`);
    if (fin.hasEndCash) {
      lines.push(`- **Tiền thực tế còn ngày về:** ${formatCurMap(t.finance.endCash)} (~${h.fmtMoney(fin.endVnd, "VND")})`);
      lines.push(`- **Chênh lệch quỹ:** ${h.fmtSignedVnd(fin.cashDiffVnd)}`);
    }
    if (fin.declaredIncomeVnd > 0) {
      lines.push(`- **Thu nhập tour (Công + Tip + Khác):** ${h.fmtMoney(fin.declaredIncomeVnd, "VND")}`);
      lines.push(`- **Còn ròng sau khi trừ chi cá nhân:** ${h.fmtSignedVnd(fin.netAfterPersonalVnd)}`);
    }
    lines.push("");

    if (t.finance.expenses && t.finance.expenses.length) {
      lines.push("### Chi tiết Chi tiêu");
      const catLabel = { tour: "Chi Đoàn", personal: "Cá nhân", income: "Thu" };
      for (const e of t.finance.expenses) {
        const dTitle = (t.days[e.dayIndex] && `N${e.dayIndex + 1}`) || "";
        lines.push(`- [${catLabel[e.category] || e.category}] ${dTitle ? dTitle + " · " : ""}${e.note}: **${h.fmtMoney(e.amount, e.currency)}**`);
      }
      lines.push("");
    }

    return lines.join("\n");
  }

  function formatTourExpensesCopy(tour) {
    const t = tour || getActiveTour();
    const list = (t.finance.expenses || []).filter((e) => e.category === "tour");
    if (!list.length) return "Chưa có khoản Chi cho Đoàn nào.";
    const fin = calcFinance(t);
    const lines = [`CHI PHÍ ĐOÀN — ${t.title}`, ""];
    list.forEach((e, i) => {
      const d = t.days[e.dayIndex] ? `Ngày ${e.dayIndex + 1}` : "";
      lines.push(`${i + 1}. ${d ? `[${d}] ` : ""}${e.note}: ${NK.h.fmtMoney(e.amount, e.currency)}`);
    });
    lines.push("");
    lines.push(`Tổng cộng: ${formatCurMap(fin.byCurTour)} (~${NK.h.fmtMoney(fin.tourOutVnd, "VND")})`);
    return lines.join("\n");
  }

  function collectTourPhotoIds(tour) {
    if (!tour) return [];
    const ids = new Set();
    if (tour.contacts && tour.contacts.busPhotoId) ids.add(tour.contacts.busPhotoId);
    (tour.quickDocs || []).forEach((p) => { if (p && p.id) ids.add(p.id); });
    (tour.incidents || []).forEach((inc) => (inc.photos || []).forEach((p) => { if (p && p.id) ids.add(p.id); }));
    ((tour.finance && tour.finance.expenses) || []).forEach((e) => { if (e && e.photoId) ids.add(e.photoId); });
    (tour.days || []).forEach((d) => (d.stops || []).forEach((st) => (st.photos || []).forEach((p) => { if (p && p.id) ids.add(p.id); })));
    return Array.from(ids);
  }

  function collectAllPhotoIds(appState) {
    const s = appState || state;
    if (!s) return [];
    const ids = new Set();
    for (const t of (s.tours || [])) {
      if (t.contacts && t.contacts.busPhotoId) ids.add(t.contacts.busPhotoId);
      (t.quickDocs || []).forEach((p) => ids.add(p.id));
      (t.incidents || []).forEach((inc) => (inc.photos || []).forEach((p) => ids.add(p.id)));
      ((t.finance && t.finance.expenses) || []).forEach((e) => { if (e.photoId) ids.add(e.photoId); });
      (t.days || []).forEach((d) => (d.stops || []).forEach((st) => (st.photos || []).forEach((p) => ids.add(p.id))));
    }
    for (const pl of (s.places || [])) {
      (pl.photos || []).forEach((p) => ids.add(p.id));
    }
    for (const tr of (s.trash || [])) {
      if (!tr || !tr.data) continue;
      if (tr.kind === "tour") collectTourPhotoIds(tr.data).forEach((pid) => ids.add(pid));
      else if (tr.kind === "place") (tr.data.photos || []).forEach((p) => { if (p && p.id) ids.add(p.id); });
    }
    return Array.from(ids);
  }

  function collectEndedOrphanPhotoIds(appState) {
    const s = appState || state;
    if (!s) return [];
    const activeTourId = s.activeTourId;
    const keepIds = new Set();
    for (const pl of (s.places || [])) {
      (pl.photos || []).forEach((p) => { if (p && p.id) keepIds.add(p.id); });
    }
    for (const tr of (s.trash || [])) {
      if (!tr || !tr.data) continue;
      if (tr.kind === "tour") collectTourPhotoIds(tr.data).forEach((pid) => keepIds.add(pid));
      else if (tr.kind === "place") (tr.data.photos || []).forEach((p) => { if (p && p.id) keepIds.add(p.id); });
    }
    const candidateIds = new Set();
    for (const t of (s.tours || [])) {
      const sched = NK.h.getTourScheduleStatus(t);
      const isOldSettled = t.id !== activeTourId && sched.phase === "ended" && Boolean(t.finance && t.finance.settled);
      if (isOldSettled) {
        collectTourPhotoIds(t).forEach((pid) => candidateIds.add(pid));
      } else {
        collectTourPhotoIds(t).forEach((pid) => keepIds.add(pid));
      }
    }
    return Array.from(candidateIds).filter((pid) => !keepIds.has(pid));
  }

  function collectPhotoEntries(scopeTourOnly) {
    const out = [];
    const tours = scopeTourOnly ? [getActiveTour()].filter(Boolean) : (state.tours || []);
    for (const t of tours) {
      for (const p of (t.quickDocs || [])) {
        out.push({ id: p.id, caption: p.caption || "Tài liệu nóng", source: t.title, category: "doc", createdAt: p.createdAt || t.createdAt });
      }
      t.days.forEach((d) => {
        d.stops.forEach((st) => {
          (st.photos || []).forEach((p) => {
            out.push({ id: p.id, caption: p.caption || st.title, source: `${st.title} (${d.title})`, category: st.type, createdAt: p.createdAt || st.updatedAt });
          });
        });
      });
      (t.finance.expenses || []).forEach((e) => {
        if (e.photoId) {
          out.push({ id: e.photoId, caption: `Hóa đơn: ${e.note}`, source: NK.h.fmtMoney(e.amount, e.currency), category: "receipt", createdAt: e.createdAt });
        }
      });
      (t.incidents || []).forEach((inc) => {
        (inc.photos || []).forEach((p) => {
          out.push({ id: p.id, caption: p.caption || inc.what, source: "Sự cố tour", category: "doc", createdAt: p.createdAt || inc.createdAt });
        });
      });
    }
    // Dedupe by photo id
    const seen = new Set();
    return out
      .filter((x) => { if (seen.has(x.id)) return false; seen.add(x.id); return true; })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  function generateTourHtml(tour, photoMap) {
    const t = tour || getActiveTour();
    if (!t) return "";
    const h = NK.h;
    const esc = h.esc;
    const nl2br = h.nl2br;
    const photos = photoMap || {};
    const fin = calcFinance(t);
    const diffs = computeItineraryDiff(t);

    const renderPhotoStrip = (list) => {
      const valid = (list || []).filter((p) => p && photos[p.id]);
      if (!valid.length) return "";
      return `<div class="pgrid">${valid.map((p, i) => `
        <figure class="pfig" onclick="zoomImg(this.querySelector('img'))">
          <img src="${photos[p.id]}" alt="${esc(p.caption || `Ảnh ${i + 1}`)}">
          ${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ""}
        </figure>
      `).join("")}</div>`;
    };

    const c = t.contacts || {};
    const fo = t.flightOut || {};
    const fb = t.flightBack || {};
    const catLabel = { tour: "Chi Đoàn", personal: "Cá nhân", income: "Khoản Thu" };
    const stageNames = { pre: "Trước tour", during: "Trong tour", post: "Sau tour" };
    const pr = t.postReview || {};

    return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Nhật ký Tour — ${esc(t.title)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;background:#F6F6F4;color:#18181B;line-height:1.52;font-size:14.5px}
  .wrap{max-width:900px;margin:0 auto;padding:24px 16px 56px}
  .hero{background:#FFF;border:1px solid #E2E2DC;border-top:4px solid #1E3A5F;border-radius:14px;padding:20px 22px;margin-bottom:18px}
  .hero-top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
  h1{margin:0 0 8px;font-size:22px;line-height:1.25;color:#0F172A}
  h2{margin:24px 0 10px;font-size:15px;text-transform:uppercase;letter-spacing:.04em;color:#1E3A5F;border-bottom:1.5px solid #E2E2DC;padding-bottom:5px}
  h3{margin:16px 0 8px;font-size:16px;color:#0F172A}
  .meta{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13.5px;color:#3F3F46}
  .btn-print{background:#1E3A5F;color:#FFF;border:none;border-radius:8px;padding:8px 14px;font-weight:600;font-size:13px;cursor:pointer}
  .card{background:#FFF;border:1px solid #E2E2DC;border-radius:10px;padding:12px 15px;margin-bottom:10px}
  .stop{border-left:3.5px solid #1D4ED8}
  .stop.hotel{border-left-color:#6D28D9}
  .stop.meal{border-left-color:#B45309}
  .stop.rest{border-left-color:#0F766E}
  .stop.flight{border-left-color:#334155}
  .stop.transit{border-left:2px dashed #A1A1AA;background:#FAFAF8;color:#52525B;font-size:13px}
  .badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:#F1F5F9;color:#334155;margin-right:4px;margin-bottom:2px}
  .badge.red{background:#FEF2F2;color:#B91C1C}
  .badge.warn{background:#FEFCE8;color:#A16207}
  .badge.ok{background:#F0FDF4;color:#15803D}
  .stitle{font-weight:700;font-size:15.5px;margin:4px 0 2px}
  .local{font-size:13px;color:#64646D;margin-bottom:4px}
  .kv{margin:3px 0;font-size:13.5px;color:#27272A}
  .kv strong{color:#0F172A}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}
  .stat{background:#FAFAF8;border:1px solid #E2E2DC;border-radius:8px;padding:10px 12px}
  .stat .lbl{font-size:11.5px;color:#64646D;font-weight:600}
  .stat .val{font-size:17px;font-weight:750;font-variant-numeric:tabular-nums;margin-top:2px}
  .pos{color:#15803D}.neg{color:#B91C1C}
  .pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;margin-top:8px}
  .pfig{margin:0;border:1px solid #E2E2DC;border-radius:8px;overflow:hidden;background:#FAFAF8;cursor:zoom-in}
  .pfig img{width:100%;height:125px;object-fit:cover;display:block}
  .pfig figcaption{padding:5px 7px;font-size:11.5px;color:#3F3F46}
  .alert{background:#EEF3F8;border:1px solid #CBD5E1;color:#1E3A5F;padding:8px 11px;border-radius:8px;font-size:13px;margin-bottom:10px}
  ul.clean{margin:4px 0;padding-left:20px}
  ul.clean li{margin:3px 0;font-size:13.5px}
  .erow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #E2E2DC;font-size:13.5px}
  .erow:last-child{border-bottom:none}
  .ethumb{width:38px;height:38px;object-fit:cover;border-radius:6px;border:1px solid #E2E2DC;cursor:zoom-in;vertical-align:middle;margin-left:6px}
  #lb{position:fixed;inset:0;background:rgba(0,0,0,.9);display:none;align-items:center;justify-content:center;padding:16px;z-index:99;cursor:zoom-out}
  #lb img{max-width:95vw;max-height:90vh;border-radius:8px;object-fit:contain}
  @media print{
    body{background:#FFF}
    .wrap{max-width:none;padding:0}
    .btn-print{display:none}
    .card,.hero{box-shadow:none;break-inside:avoid}
    .pfig img{height:110px}
  }
</style>
</head>
<body>
<div class="wrap">
  <header class="hero">
    <div class="hero-top">
      <div>
        <h1>${esc(t.title)}</h1>
        <div class="meta">
          ${t.route ? `<span><strong>Tuyến:</strong> ${esc(t.route)}</span>` : ""}
          <span><strong>Khởi hành:</strong> ${esc(h.fmtDateShort(t.departureDate))} ${t.durationText ? `(${esc(t.durationText)})` : ""}</span>
          <span><strong>Khách:</strong> ${getTotalPax(t)} (${(t.groups || []).length} nhóm)</span>
          <span class="badge ${t.finance.settled ? "ok" : "warn"}">${t.finance.settled ? "Đã quyết toán" : "Chưa quyết toán"}</span>
        </div>
      </div>
      <button class="btn-print" onclick="window.print()">In / Lưu PDF</button>
    </div>
    <div style="margin-top:8px;font-size:12px;color:#64646D;">Hồ sơ nhật ký cá nhân · Xuất lúc ${esc(h.fmtDateTime(new Date().toISOString()))}</div>
  </header>

  <h2>1. Đầu mối &amp; Chuyến bay</h2>
  <div class="grid">
    <div class="card">
      <div class="kv"><strong>Tài xế / Xe:</strong> ${esc(c.driverName || "(chưa ghi)")} ${c.driverPhone ? `· ${esc(c.driverPhone)}` : ""} ${c.busPlate ? `· ${esc(c.busPlate)}` : ""}</div>
      <div class="kv"><strong>Điều hành:</strong> ${esc(c.operatorName || "(chưa ghi)")} ${c.operatorPhone ? `· ${esc(c.operatorPhone)}` : ""}</div>
      <div class="kv"><strong>Local Guide:</strong> ${esc(c.localGuideName || "(chưa ghi)")} ${c.localGuidePhone ? `· ${esc(c.localGuidePhone)}` : ""}</div>
      <div class="kv"><strong>Lễ tân KS:</strong> ${esc(c.hotelName || "(chưa ghi)")} ${c.hotelPhone ? `· ${esc(c.hotelPhone)}` : ""}</div>
    </div>
    <div class="card">
      <div class="kv"><strong>Chiều đi:</strong> ${esc([fo.airline, fo.flightNo].filter(Boolean).join(" · ") || "(chưa ghi)")} ${fo.time ? `· ${esc(fo.time)}` : ""}</div>
      ${fo.terminal ? `<div class="kv">${esc(fo.terminal)}</div>` : ""}
      ${(fo.aircraftMaker || fo.aircraftModel || fo.mealType || fo.seatComfort) ? `<div class="kv">${esc([[fo.aircraftMaker, fo.aircraftModel].filter(Boolean).join(" "), fo.mealType ? `Ăn: ${fo.mealType}` : "", fo.seatComfort ? `Ghế: ${fo.seatComfort}` : ""].filter(Boolean).join(" · "))}</div>` : ""}
      <div class="kv" style="margin-top:6px;"><strong>Chiều về:</strong> ${esc([fb.airline, fb.flightNo].filter(Boolean).join(" · ") || "(chưa ghi)")} ${fb.time ? `· ${esc(fb.time)}` : ""}</div>
      ${(fb.aircraftMaker || fb.aircraftModel || fb.mealType || fb.seatComfort) ? `<div class="kv">${esc([[fb.aircraftMaker, fb.aircraftModel].filter(Boolean).join(" "), fb.mealType ? `Ăn: ${fb.mealType}` : "", fb.seatComfort ? `Ghế: ${fb.seatComfort}` : ""].filter(Boolean).join(" · "))}</div>` : ""}
      ${(fo.baggageChecked || fo.baggageCarry || fo.baggage) ? `<div class="kv" style="margin-top:4px;"><strong>Hành lý:</strong> ${esc((fo.baggageChecked || fo.baggageCarry) ? [fo.baggageChecked ? `Ký gửi ${fo.baggageChecked}` : "", fo.baggageCarry ? `Xách tay ${fo.baggageCarry}` : ""].filter(Boolean).join(" · ") : fo.baggage)}</div>` : ""}
      ${fo.businessPerks ? `<div class="kv"><strong>Ưu đãi Thương gia:</strong> ${esc(fo.businessPerks)}</div>` : ""}
    </div>
  </div>
  ${renderPhotoStrip(t.quickDocs)}

  ${diffs.length || (t.changeLog && t.changeLog.length) ? `
    <h2>2. Thay đổi lịch trình (Gốc vs Thực tế)</h2>
    <div class="card">
      <ul class="clean">
        ${diffs.map((d) => `<li><strong>[${esc(d.label)}]</strong> ${esc(d.text)}</li>`).join("")}
        ${(t.changeLog || []).slice().reverse().map((cl) => `<li>${esc(h.fmtDateTime(cl.at))} — ${esc(cl.text)}${cl.reason ? ` (Lý do: ${esc(cl.reason)})` : ""}</li>`).join("")}
      </ul>
    </div>
  ` : ""}

  <h2>3. Nhật ký chi tiết theo ngày</h2>
  ${t.days.map((d) => `
    <h3>${esc(d.title)}</h3>
    ${d.dayAlert ? `<div class="alert"><strong>Lưu ý ngày:</strong> ${esc(d.dayAlert)}</div>` : ""}
    ${d.stops.map((s) => {
      const tm = NK.STOP_TYPES[s.type] || { label: "Điểm" };
      const st = NK.STOP_STATUSES[s.status] || { label: "" };
      const actual = s.actualStartTime ? ` · Thực tế ${esc(s.actualStartTime)}${s.actualEndTime ? "–" + esc(s.actualEndTime) : ""}` : "";
      if (s.type === "transit") {
        return `<div class="card stop transit"><strong>Di chuyển:</strong> ${esc([s.distance, s.duration, s.summary].filter(Boolean).join(" · ") || s.title)}${s.wcNote ? ` · WC: ${esc(s.wcNote)}` : ""}</div>`;
      }
      return `
        <div class="card stop ${esc(s.type)}">
          <div>
            <span class="badge">${esc(tm.label)}</span>
            ${s.time ? `<span class="badge">${esc(s.time)}</span>` : ""}
            <span class="badge ${s.status === "done" ? "ok" : s.status === "moved" ? "warn" : ""}">${esc(st.label)}${actual}</span>
            ${(s.docs || []).filter((x) => x !== "Không cần").map((x) => `<span class="badge red">${esc(x)}</span>`).join("")}
            ${s.isPlanB ? `<span class="badge warn">Dự phòng (Plan B)</span>` : ""}
            ${s.rating ? `<span class="badge">${"★".repeat(s.rating)}</span>` : ""}
          </div>
          <div class="stitle">${esc(s.title)}</div>
          ${s.localName ? `<div class="local">${esc(s.localName)}${s.localAddress ? ` · ${esc(s.localAddress)}` : ""}</div>` : ""}
          ${s.summary ? `<div class="kv">${nl2br(s.summary)}</div>` : ""}
          ${s.phone ? `<div class="kv"><strong>Điện thoại:</strong> ${esc(s.phone)}</div>` : ""}
          ${((s.wcTags && s.wcTags.length) || s.wcNote) ? `<div class="kv"><strong>WC:</strong> ${esc([...(s.wcTags || []), s.wcNote].filter(Boolean).join(" — "))}</div>` : ""}
          ${s.type === "hotel" ? `
            ${s.distanceCenter ? `<div class="kv"><strong>Cách trung tâm:</strong> ${esc(s.distanceCenter)}</div>` : ""}
            ${s.hotelGuestNotes ? `<div class="kv"><strong>Dặn dò KS:</strong> ${nl2br(s.hotelGuestNotes)}</div>` : ""}
            ${s.pros ? `<div class="kv"><strong class="pos">Ưu thế:</strong> ${nl2br(s.pros)}</div>` : ""}
            ${s.cons ? `<div class="kv"><strong class="neg">Khuyết điểm:</strong> ${nl2br(s.cons)}</div>` : ""}
          ` : ""}
          ${s.type === "flight" ? `
            ${(s.airline || s.aircraftMaker || s.aircraftModel) ? `<div class="kv"><strong>Hãng / Máy bay:</strong> ${esc([s.airline, [s.aircraftMaker, s.aircraftModel].filter(Boolean).join(" ")].filter(Boolean).join(" · "))}</div>` : ""}
            ${(s.baggageChecked || s.baggageCarry) ? `<div class="kv"><strong>Hành lý:</strong> ${esc([s.baggageChecked ? `Ký gửi ${s.baggageChecked}` : "", s.baggageCarry ? `Xách tay ${s.baggageCarry}` : ""].filter(Boolean).join(" · "))}</div>` : (s.baggage ? `<div class="kv"><strong>Hành lý:</strong> ${esc(s.baggage)}</div>` : "")}
            ${(s.mealType || s.mealNote) ? `<div class="kv"><strong>Suất ăn trên bay:</strong> ${esc([s.mealType, s.mealNote].filter(Boolean).join(" — "))}</div>` : ""}
            ${(s.seatComfort || s.seatNote) ? `<div class="kv"><strong>Chỗ ngồi:</strong> ${esc([s.seatComfort, s.seatNote].filter(Boolean).join(" — "))}</div>` : ""}
            ${((s.flightServices && s.flightServices.length) || s.flightServiceNote) ? `<div class="kv"><strong>Phục vụ:</strong> ${esc([...(s.flightServices || []), s.flightServiceNote].filter(Boolean).join(" — "))}</div>` : ""}
            ${s.businessPerks ? `<div class="kv"><strong>Ưu đãi Thương gia:</strong> ${nl2br(s.businessPerks)}</div>` : ""}
          ` : ""}
          ${s.tasteSpeed ? `<div class="kv"><strong>Khẩu vị / Phục vụ:</strong> ${nl2br(s.tasteSpeed)}</div>` : ""}
          ${s.parkingStaff ? `<div class="kv"><strong>Đỗ xe / HDV:</strong> ${esc(s.parkingStaff)}</div>` : ""}
          ${s.rules ? `<div class="kv"><strong>Lưu ý / Cấm kỵ:</strong> ${nl2br(s.rules)}</div>` : ""}
          ${s.notes ? `<div class="kv"><strong>Ghi chú cá nhân:</strong> ${nl2br(s.notes)}</div>` : ""}
          ${(() => {
            const sPins = h.getStopPins(s);
            if (!sPins.length) return "";
            return `<div class="kv"><strong>Vị trí đã ghim:</strong> ${sPins.map((p) => {
              const lk = h.pinMapLinks(p.lat, p.lng, s.localName || s.title || p.label);
              return `${esc(p.label)} (<a href="${esc(lk.google)}" target="_blank">Google</a> · <a href="${esc(lk.amap)}" target="_blank">Amap</a>)`;
            }).join(" · ")}</div>`;
          })()}
          ${renderPhotoStrip(s.photos)}
        </div>
      `;
    }).join("")}
  `).join("")}

  <h2>4. Checklist 3 giai đoạn</h2>
  <div class="grid">
    ${["pre", "during", "post"].map((k) => {
      const arr = (t.checklists && t.checklists[k]) || [];
      const done = arr.filter((x) => x.done).length;
      return `
        <div class="card">
          <div class="kv"><strong>${stageNames[k]} (${done}/${arr.length})</strong></div>
          <ul class="clean" style="list-style:none;padding-left:0;">
            ${arr.map((x) => `<li>${x.done ? "☑" : "☐"} <span style="${x.done ? "text-decoration:line-through;color:#64646D;" : ""}">${esc(x.text)}</span></li>`).join("")}
          </ul>
        </div>
      `;
    }).join("")}
  </div>

  <h2>5. Sự cố &amp; Tổng kết rút kinh nghiệm</h2>
  <div class="card">
    ${(t.incidents && t.incidents.length) ? t.incidents.map((inc) => `
      <div style="padding:6px 0;border-bottom:1px solid #E2E2DC;">
        <div class="kv"><strong>Sự cố:</strong> ${esc(inc.what)}</div>
        ${inc.action ? `<div class="kv"><strong>Xử lý:</strong> ${esc(inc.action)}</div>` : ""}
        ${inc.lesson ? `<div class="kv"><strong>Bài học:</strong> ${esc(inc.lesson)}</div>` : ""}
        ${renderPhotoStrip(inc.photos)}
      </div>
    `).join("") : `<div class="kv">Không có sự cố nào được ghi nhận.</div>`}
    ${pr.issues ? `<div class="kv" style="margin-top:8px;"><strong>Vấn đề chung:</strong> ${nl2br(pr.issues)}</div>` : ""}
    ${pr.lessons ? `<div class="kv"><strong>Lưu ý cho lần sau:</strong> ${nl2br(pr.lessons)}</div>` : ""}
    ${(pr.vehicleRating || pr.vehicleNotes) ? `<div class="kv"><strong>Xe &amp; Tài xế (${pr.vehicleRating || 0}/5):</strong> ${esc(pr.vehicleNotes || "")}</div>` : ""}
  </div>

  <h2>6. Tài chính &amp; Lãi / Lỗ (Cá nhân)</h2>
  <div class="grid" style="margin-bottom:10px;">
    <div class="stat"><div class="lbl">Tiền mang đi ngày xuất phát</div><div class="val">${esc(h.fmtMoney(fin.startVnd, "VND"))}</div><div class="lbl">${esc(formatCurMap(t.finance.startCash))}</div></div>
    <div class="stat"><div class="lbl">Chi Đoàn / Chi Cá nhân</div><div class="val">${esc(h.fmtMoney(fin.tourOutVnd + fin.personalOutVnd, "VND"))}</div><div class="lbl">Đoàn: ${esc(h.fmtMoney(fin.tourOutVnd, "VND"))} · Cá nhân: ${esc(h.fmtMoney(fin.personalOutVnd, "VND"))}</div></div>
    <div class="stat"><div class="lbl">Đối soát quỹ ngày về</div><div class="val ${fin.cashDiffVnd !== null ? (fin.cashDiffVnd >= 0 ? "pos" : "neg") : ""}">${fin.hasEndCash ? esc(h.fmtSignedVnd(fin.cashDiffVnd)) : "Chưa nhập"}</div><div class="lbl">Dự kiến còn: ${esc(h.fmtMoney(fin.expectedEndVnd, "VND"))}</div></div>
    <div class="stat"><div class="lbl">Lãi / Lỗ sau chi cá nhân</div><div class="val ${fin.netAfterPersonalVnd >= 0 ? "pos" : "neg"}">${esc(h.fmtSignedVnd(fin.netAfterPersonalVnd))}</div><div class="lbl">Thu nhập thuần: ${esc(h.fmtMoney(fin.declaredIncomeVnd, "VND"))}</div></div>
  </div>
  ${(t.finance.expenses && t.finance.expenses.length) ? `
    <div class="card">
      ${t.finance.expenses.map((e) => `
        <div class="erow">
          <div>
            <span class="badge ${e.category === "income" ? "ok" : e.category === "personal" ? "warn" : ""}">${catLabel[e.category] || e.category}</span>
            <strong>${esc(e.note)}</strong>
            ${t.days[e.dayIndex] ? `<span style="color:#64646D;font-size:12px;"> · Ngày ${e.dayIndex + 1}</span>` : ""}
            ${e.photoId && photos[e.photoId] ? `<img class="ethumb" src="${photos[e.photoId]}" alt="Hóa đơn" onclick="zoomImg(this)">` : ""}
          </div>
          <div style="font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;">${e.category === "income" ? "+" : "−"}${esc(h.fmtMoney(e.amount, e.currency))}</div>
        </div>
      `).join("")}
    </div>
  ` : ""}
</div>
<div id="lb" onclick="this.style.display='none'"><img id="lb-img" src="" alt=""></div>
<script>function zoomImg(el){var lb=document.getElementById('lb');document.getElementById('lb-img').src=el.src;lb.style.display='flex';}</script>
</body>
</html>`;
  }

  function mergeBackupIntoState(payload, replaceAll) {
    if (!payload || !payload.state) return null;
    const incoming = payload.state;
    if (replaceAll || !state) {
      return incoming;
    }
    const cur = NK.h.cloneDeep(state);
    const existingTourIds = new Set((cur.tours || []).map((t) => t.id));
    let addedTours = 0;
    for (const t of (incoming.tours || [])) {
      if (!existingTourIds.has(t.id)) {
        cur.tours.push(NK.h.cloneDeep(t));
        existingTourIds.add(t.id);
        addedTours++;
      }
    }
    const existingPlaceIds = new Set((cur.places || []).map((p) => p.id));
    let addedPlaces = 0;
    for (const p of (incoming.places || [])) {
      if (!existingPlaceIds.has(p.id)) {
        cur.places.push(NK.h.cloneDeep(p));
        existingPlaceIds.add(p.id);
        addedPlaces++;
      }
    }
    const existingContactIds = new Set((cur.trustedContacts || []).map((c) => c.id));
    for (const c of (incoming.trustedContacts || [])) {
      if (!existingContactIds.has(c.id)) {
        cur.trustedContacts.push(NK.h.cloneDeep(c));
        existingContactIds.add(c.id);
      }
    }
    if (incoming.checklistTemplate) {
      cur.checklistTemplate = cur.checklistTemplate || NK.db.defaultChecklistTemplate();
      ["pre", "during", "post"].forEach((k) => {
        cur.checklistTemplate[k] = NK.db.mergeChecklistItems(cur.checklistTemplate[k] || [], incoming.checklistTemplate[k] || []);
      });
    }
    if (incoming.customRates && typeof incoming.customRates === "object") {
      cur.customRates = Object.assign({}, incoming.customRates, cur.customRates || {});
    }
    if (!cur.activeTourId && cur.tours.length) cur.activeTourId = cur.tours[0].id;
    return { nextState: cur, addedTours, addedPlaces };
  }

  NK.ui = ui;
  NK.store = {
    getState,
    setState,
    mutate,
    pushUndo,
    popUndoSilent,
    undo,
    redo,
    getHistoryCounts,
    recordDeleted,
    unrecordDeleted,
    moveToTrash,
    restoreFromTrash,
    deleteFromTrash,
    saveNow,
    subscribe,
    notify,
    getActiveTour,
    getActiveDay,
    getTotalPax,
    getSplitPax,
    getActivePax,
    getBoardedPax,
    findMatchingPlace,
    applyPlaceToStop,
    syncStopToPlace,
    enrichTourFromPlaces,
    getMissingHotelPhotos,
    getDayReminders,
    getTomorrowDocAlert,
    moveStopInDay,
    moveStopToDay,
    shiftDayTimes,
    swapDays,
    swapStopToPlanB,
    computeItineraryDiff,
    getTourCurrencies,
    getBagCurrencies,
    getEffectiveRates,
    toVnd,
    calcFinance,
    getTipOptionIncome,
    getGroupCollections,
    getUnpaidTipOptionSummary,
    generateExpensesCsv,
    formatTipOptionSummaryCopy,
    formatBoardingStatusCopy,
    getPreviousTourRate,
    isTourRatesStale,
    getExchangeAverage,
    getSpecialGuestHighlights,
    getTodayBirthdays,
    getPlaceVisitStats,
    collectTourLessons,
    isBackupStale,
    formatCurMap,
    formatStopCopy,
    formatIncidentCopy,
    generateZaloBrief,
    generateTourMarkdown,
    generateTourHtml,
    formatTourExpensesCopy,
    collectTourPhotoIds,
    collectAllPhotoIds,
    collectEndedOrphanPhotoIds,
    collectPhotoEntries,
    mergeBackupIntoState
  };
})(window);
