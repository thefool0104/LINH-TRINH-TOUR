/* ==========================================================================
   views-today.js — Renderers for "Hôm nay" and "Lịch trình" tabs
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});

  function renderEmptyNoTour() {
    const { icon } = NK.h;
    return `
      <div class="empty-state">
        <h3>Chưa có chuyến tour nào</h3>
        <p>Tạo tour mới bằng Form, dán tin nhắn lịch trình (Zalo/Word), nhập file JSON, hoặc tải tour mẫu để trải nghiệm ngay.</p>
        <div class="btn-row" style="justify-content:center;">
          <button type="button" class="btn btn-primary" data-action="open-tour-create">${icon("i-plus", "icon-sm")} Tạo tour mới</button>
          <button type="button" class="btn" data-action="load-sample-tour">${icon("i-bookmark", "icon-sm")} Tải tour mẫu</button>
        </div>
      </div>
    `;
  }

  function renderStopCard(stop, dayIndex, stopIndex, dayStopsLen, dayCount, reorderMode, timeWarning) {
    const { esc, icon } = NK.h;
    const store = NK.store;

    if (stop.type === "transit") {
      const parts = [stop.distance, stop.duration, stop.actualDrive ? `Thực tế: ${stop.actualDrive}` : "", stop.summary].filter(Boolean);
      return `
        <div class="stop-transit" data-action="open-stop" data-day="${dayIndex}" data-stop="${esc(stop.id)}">
          <div style="min-width:0;">
            <div>${icon("i-route", "icon-sm")} <strong>Di chuyển:</strong> ${parts.length ? esc(parts.join(" · ")) : esc(stop.title)} ${stop.noWcStretch ? `<span class="badge badge-warn" style="margin-left:4px;">Chặng dài không WC</span>` : ""}</div>
            ${stop.wcNote ? `<div class="text-xs muted" style="margin-top:2px;">WC: ${esc(stop.wcNote)}</div>` : ""}
          </div>
          ${reorderMode ? `
            <div class="btn-row" style="flex-shrink:0;" data-stop-propagation="1">
              <button type="button" class="btn btn-xs" data-action="move-stop" data-day="${dayIndex}" data-index="${stopIndex}" data-dir="-1" title="Lên">↑</button>
              <button type="button" class="btn btn-xs" data-action="move-stop" data-day="${dayIndex}" data-index="${stopIndex}" data-dir="1" title="Xuống">↓</button>
            </div>
          ` : `<span class="text-xs muted">Sửa</span>`}
        </div>
      `;
    }

    const tm = NK.STOP_TYPES[stop.type] || NK.STOP_TYPES.sight;
    const st = NK.STOP_STATUSES[stop.status] || NK.STOP_STATUSES.pending;
    const missingHotel = stop.type === "hotel" && stop.status !== "moved" ? store.getMissingHotelPhotos(stop) : [];
    const kbMatch = stop.type !== "transit" ? store.findMatchingPlace(stop) : null;
    const photoCount = (stop.photos || []).length;
    const hasNotes = Boolean(stop.notes || stop.wcNote || stop.pros || stop.cons || stop.tasteSpeed || stop.hotelGuestNotes);

    const reqDocs = (stop.docs || []).filter((d) => d !== "Không cần");
    const docBadges = reqDocs.map((d) => {
      const cls = (d === "Hộ chiếu gốc" || d === "Visa") ? "badge-danger" : "badge-warn";
      return `<span class="badge ${cls}">${esc(d)}</span>`;
    }).join("");

    const prefBadge = stop.preference === "good"
      ? `<span class="badge badge-success">Nên quay lại</span>`
      : stop.preference === "avoid"
        ? `<span class="badge badge-danger">Cần né</span>`
        : "";

    const flightBadges = stop.type === "flight" ? (() => {
      const b = [];
      if (stop.airline) b.push(`<span class="badge">${esc(stop.airline)}</span>`);
      const ac = [stop.aircraftMaker, stop.aircraftModel].filter(Boolean).join(" ");
      if (ac) b.push(`<span class="badge">${esc(ac)}</span>`);
      if (stop.flightGate || stop.flightBelt) {
        b.push(`<span class="badge badge-primary">${esc([stop.flightGate ? `Gate ${stop.flightGate}` : "", stop.flightBelt ? `Belt ${stop.flightBelt}` : ""].filter(Boolean).join(" · "))}</span>`);
      }
      if (stop.flightPnr) {
        b.push(`<button type="button" class="badge badge-primary" data-action="copy-text-val" data-val="${esc(stop.flightPnr)}" title="Bấm để copy mã đặt chỗ (PNR)">PNR: ${esc(stop.flightPnr)}</button>`);
      }
      if (stop.flightCheckinClose) b.push(`<span class="badge">Đóng quầy: ${esc(stop.flightCheckinClose)}</span>`);
      if (stop.flightBoarding) b.push(`<span class="badge">Boarding: ${esc(stop.flightBoarding)}</span>`);
      const arrHint = NK.h.getAirportArrivalHint(stop.time);
      if (arrHint) b.push(`<span class="badge badge-warn">Có mặt trước ${esc(arrHint)} (T−3h)</span>`);
      if (stop.baggageChecked || stop.baggageCarry) {
        b.push(`<span class="badge">${esc([stop.baggageChecked ? `KG: ${stop.baggageChecked}` : "", stop.baggageCarry ? `XT: ${stop.baggageCarry}` : ""].filter(Boolean).join(" · "))}</span>`);
      }
      if (stop.mealType) b.push(`<span class="badge">${esc(stop.mealType === "Không có" ? "Không suất ăn" : stop.mealType)}</span>`);
      if (stop.seatComfort) b.push(`<span class="badge">${esc(stop.seatComfort)}</span>`);
      return b.join("");
    })() : "";

    const ruleTagBadges = (stop.ruleTags || []).map((r) => `<span class="badge badge-warn">${esc(r)}</span>`).join("");
    const hotelQuickLine = stop.type === "hotel" && (stop.hotelWifi || stop.hotelBreakfast || stop.hotelCheckout || stop.roomHdv || stop.roomLocal || stop.roomDriver)
      ? `<div class="text-xs muted" style="margin-top:2px;">${[
          stop.hotelWifi ? `Wi-Fi: <strong>${esc(stop.hotelWifi)}</strong>` : "",
          stop.hotelBreakfast ? `Ăn sáng: <strong>${esc(stop.hotelBreakfast)}</strong>` : "",
          stop.hotelCheckout ? `Trả phòng: <strong>${esc(stop.hotelCheckout)}</strong>` : "",
          (stop.roomHdv || stop.roomLocal || stop.roomDriver) ? `Phòng ${[stop.roomHdv ? `HDV ${stop.roomHdv}` : "", stop.roomLocal ? `LG ${stop.roomLocal}` : "", stop.roomDriver ? `TX ${stop.roomDriver}` : ""].filter(Boolean).join("/")}` : ""
        ].filter(Boolean).join(" · ")}</div>`
      : "";
    const isShopping = (stop.tags || []).some((t) => /shopping/i.test(t));
    const shopMin = Math.max(10, Number(stop.shopMinMins) || 60);
    let shopTimerHtml = "";
    if (isShopping) {
      if (stop.shopStartIso) {
        const startMs = new Date(stop.shopStartIso).getTime();
        if (!isNaN(startMs)) {
          const endMs = startMs + shopMin * 60000;
          const tz = NK.h.getTourTzOffset(store.getActiveTour());
          const doneShop = Date.now() >= endMs;
          shopTimerHtml = `<span class="badge ${doneShop ? "badge-success" : "badge-warn"} num">${doneShop ? "Đã đủ giờ" : `Vào ${NK.h.formatHmFromDate(startMs, tz)} · Đủ ${shopMin}p lúc ${NK.h.formatHmFromDate(endMs, tz)}`}</span><button type="button" class="btn btn-xs btn-ghost muted" data-action="shop-timer-clear" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Đặt lại giờ shopping">×</button>`;
        }
      } else {
        shopTimerHtml = `<button type="button" class="btn btn-xs" data-action="shop-timer-start" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Bắt đầu đếm giờ tối thiểu tại điểm shopping">${icon("i-clock", "icon-sm")} Đếm ${shopMin}p</button>`;
      }
    }

    const actualStr = stop.actualStartTime
      ? `Thực tế ${esc(stop.actualStartTime)}${stop.actualEndTime ? "–" + esc(stop.actualEndTime) : ""}`
      : "";

    const tour = store.getActiveTour();
    const maps = NK.h.singleMapLinks(stop);
    const dayOpts = tour ? tour.days.map((d, idx) =>
      `<option value="${idx}" ${idx === dayIndex ? "selected" : ""}>${esc(`Ngày ${idx + 1}`)}</option>`
    ).join("") : "";

    return `
      <article id="stop-card-${esc(stop.id)}" class="stop-card type-${esc(stop.type)} status-${esc(stop.status || "pending")}" data-action="open-stop" data-day="${dayIndex}" data-stop="${esc(stop.id)}">
        <div class="stop-top">
          <div class="stop-meta-left">
            ${stop.time ? `<span class="stop-time">${esc(stop.time)}</span>` : ""}
            ${!reorderMode && stop.time && /\d{1,2}:\d{2}/.test(stop.time) && stop.status !== "done" ? `<button type="button" class="btn btn-xs btn-ghost muted" style="padding:1px 4px;" data-action="timer-until-stop" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Hẹn đếm ngược tới giờ ${esc(stop.time)}" aria-label="Hẹn giờ tới điểm">${icon("i-clock", "icon-sm")}</button>` : ""}
            ${timeWarning ? `<span class="badge badge-warn" title="Giờ điểm này sớm hơn điểm ngay phía trên">Lệch giờ</span>` : ""}
            <span class="badge ${tm.badge}">${icon(tm.icon, "icon-sm")} ${esc(tm.label)}</span>
            ${stop.status && stop.status !== "pending" ? `<span class="badge ${st.badge}">${esc(st.label)}</span>` : ""}
            ${actualStr ? `<span class="text-xs muted num">${actualStr}</span>` : ""}
          </div>
          ${!reorderMode ? `
            <button type="button" class="btn btn-xs ${stop.status === "done" ? "btn-success" : stop.status === "current" ? "btn-primary" : ""}"
              data-action="cycle-stop-status" data-day="${dayIndex}" data-stop="${esc(stop.id)}"
              title="Đổi trạng thái (Chưa đi → Đang ở đây → Đã xong)">
              ${stop.status === "done" ? `${icon("i-check", "icon-sm")} Xong` : stop.status === "current" ? "Đang ở đây" : "Đến điểm"}
            </button>
          ` : ""}
        </div>

        <div>
          <h3 class="stop-title">${esc(stop.title)}</h3>
          ${stop.localName ? `<div class="stop-local">${esc(stop.localName)}</div>` : ""}
        </div>

        ${stop.summary ? `<p class="stop-summary">${esc(stop.summary)}</p>` : ""}
        ${hotelQuickLine}

        <div class="stop-badges">
          ${docBadges}
          ${ruleTagBadges}
          ${flightBadges}
          ${stop.ticketStatus ? `<span class="badge badge-primary">${esc(stop.ticketStatus)}</span>` : ""}
          ${stop.tasteTag ? `<span class="badge ${stop.tasteTag === "Rất hợp" ? "badge-success" : ""}">${esc(stop.tasteTag)}</span>` : ""}
          ${(stop.hotelFeatures || []).map((hf) => `<span class="badge">${esc(hf)}</span>`).join("")}
          ${stop.weather ? `<span class="badge">${esc(stop.weather)}</span>` : ""}
          ${stop.isLessonStar ? `<span class="badge badge-warn">★ Kinh nghiệm</span>` : ""}
          ${stop.isPlanB ? `<span class="badge badge-warn">Dự phòng (Plan B)</span>` : ""}
          ${isShopping ? `<span class="badge badge-warn">Shopping bắt buộc</span>${shopTimerHtml}` : ""}
          ${stop.durationAvg ? `<span class="badge">${esc(stop.durationAvg)}</span>` : ""}
          ${stop.walkLevel && stop.walkLevel !== "Dễ" ? `<span class="badge">${esc(stop.walkLevel)}</span>` : ""}
          ${stop.type === "hotel" && stop.distanceCenter ? `<span class="badge">Cách TT: ${esc(stop.distanceCenter)}</span>` : ""}
          ${stop.wcNote ? `<span class="badge">Có ghi chú WC</span>` : ""}
          ${prefBadge}
          ${stop.rating ? `<span class="badge">${"★".repeat(stop.rating)}</span>` : ""}
          ${missingHotel.length ? `<span class="badge badge-warn">${icon("i-camera", "icon-sm")} Thiếu ${missingHotel.length} ảnh KS</span>` : ""}
          ${maps.isPinned ? `<span class="badge badge-success">${icon("i-map-pin", "icon-sm")} Đã ghim${maps.pinCount > 1 ? ` (${maps.pinCount})` : ""}</span>` : ""}
          ${kbMatch && !stop.placeId ? `<span class="badge badge-primary">Có trong kho cũ</span>` : ""}
        </div>

        <div class="stop-footer">
          <div class="btn-row" style="gap:10px;">
            <span>${icon("i-camera", "icon-sm")} ${photoCount} ảnh</span>
            ${hasNotes ? `<span>${icon("i-note", "icon-sm")} Có ghi chú</span>` : `<span class="muted">Chạm để sửa</span>`}
          </div>
          ${!reorderMode ? `
            <div class="btn-row" style="gap:4px;">
              <button type="button" class="btn btn-xs ${maps.isPinned ? "btn-success" : ""}" data-action="quick-pin-stop" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Ghim nhanh tọa độ GPS nơi bạn đang đứng">
                ${icon("i-map-pin", "icon-sm")} ${maps.isPinned ? "Ghim thêm" : "Ghim"}
              </button>
              ${maps.google ? `<a class="btn btn-xs ${maps.isPinned ? "btn-soft" : ""}" href="${esc(maps.google)}" target="_blank" rel="noopener" title="${maps.isPinned ? "Mở đúng tọa độ đã ghim trên Google Maps" : "Tìm điểm này trên Google Maps"}">Google</a>` : ""}
              ${maps.amap ? `<a class="btn btn-xs ${maps.isPinned ? "btn-soft" : ""}" href="${esc(maps.amap)}" target="_blank" rel="noopener" title="${maps.isPinned ? "Mở đúng tọa độ đã ghim (WGS-84) trên Amap" : "Tìm điểm này trên Amap"}">Amap</a>` : ""}
              ${(maps.google || maps.amap) ? `<button type="button" class="btn btn-xs btn-ghost" data-action="copy-map-link" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Copy link bản đồ gửi nhóm Zalo" aria-label="Copy link bản đồ">${icon("i-copy", "icon-sm")}</button>` : ""}
              ${stop.type === "flight" ? `<button type="button" class="btn btn-xs btn-ghost" data-action="export-stop-ics" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Thêm giờ bay vào Lịch điện thoại (.ics)">${icon("i-calendar", "icon-sm")} .ics</button>` : ""}
              ${stop.type === "hotel" && (stop.localName || stop.localAddress || stop.address) ? `
                <button type="button" class="btn btn-xs btn-ghost" data-action="show-address-card" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Hiện thẻ địa chỉ cỡ lớn">
                  ${icon("i-maximize", "icon-sm")} Thẻ KS
                </button>
              ` : ""}
            </div>
          ` : ""}
        </div>

        ${reorderMode ? `
          <div class="stop-reorder-bar">
            <div style="display:flex;gap:5px;flex-shrink:0;">
              <button type="button" class="btn btn-sm" style="min-width:40px;padding:0 10px;" data-action="move-stop" data-day="${dayIndex}" data-index="${stopIndex}" data-dir="-1" ${stopIndex === 0 ? "disabled" : ""} aria-label="Đưa lên">↑</button>
              <button type="button" class="btn btn-sm" style="min-width:40px;padding:0 10px;" data-action="move-stop" data-day="${dayIndex}" data-index="${stopIndex}" data-dir="1" ${stopIndex === dayStopsLen - 1 ? "disabled" : ""} aria-label="Đưa xuống">↓</button>
            </div>
            ${stop.planB ? `<button type="button" class="btn btn-xs btn-soft" data-action="swap-to-planb" data-day="${dayIndex}" data-stop="${esc(stop.id)}" title="Đổi sang phương án dự phòng: ${esc(stop.planB)}">→ Plan B</button>` : ""}
            ${dayCount > 1 ? `
              <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                <label class="text-xs muted" style="white-space:nowrap;" for="mv-${esc(stop.id)}">Chuyển sang:</label>
                <select id="mv-${esc(stop.id)}" class="select select-sm" style="width:auto;min-width:96px;" data-action="move-stop-day" data-day="${dayIndex}" data-index="${stopIndex}">
                  ${dayOpts}
                </select>
              </div>
            ` : ""}
          </div>
        ` : ""}
      </article>
    `;
  }

  function renderStopList(tour, dayIndex, reorderMode) {
    const day = tour.days[dayIndex];
    if (!day || !day.stops.length) {
      return `
        <div class="empty-state" style="padding:24px 16px;">
          <p style="margin-bottom:12px;">Ngày này chưa có điểm dừng nào.</p>
          <button type="button" class="btn btn-sm btn-primary" data-action="open-add-stop" data-day="${dayIndex}">${NK.h.icon("i-plus", "icon-sm")} Thêm điểm đầu tiên</button>
        </div>
      `;
    }
    let prevMins = null;
    return `<div class="stop-list">${day.stops.map((s, idx) => {
      let warn = false;
      if (s.type !== "transit" && s.status !== "moved") {
        const cur = NK.h.parseFirstTimeMins(s.time);
        if (cur !== null && prevMins !== null && prevMins > cur && (prevMins - cur) < 720) warn = true;
        if (cur !== null) prevMins = cur;
      }
      return renderStopCard(s, dayIndex, idx, day.stops.length, tour.days.length, reorderMode, warn);
    }).join("")}</div>`;
  }

  function renderDayPill(tour, day, i, isActive, todayIdx, showCount) {
    const { esc, addDaysIso, fmtDayMonth } = NK.h;
    const dm = tour.departureDate ? fmtDayMonth(addDaysIso(tour.departureDate, i)) : "";
    const isToday = i === todayIdx;
    const count = showCount ? ` (${day.stops.filter((s) => s.type !== "transit").length})` : "";
    return `
      <button type="button" class="day-pill ${isActive ? "active" : ""} ${isToday ? "is-today" : ""}" data-action="select-day" data-day="${i}">
        <span>Ngày ${i + 1}${count}</span>
        ${(dm || isToday) ? `<span class="day-pill-sub">${isToday ? `Hôm nay${dm ? " · " + dm : ""}` : esc(dm)}</span>` : ""}
      </button>
    `;
  }

  function renderToday() {
    const store = NK.store;
    const ui = NK.ui;
    const { esc, icon, fmtCountdown, getTourScheduleStatus } = NK.h;
    const tour = store.getActiveTour();
    if (!tour) return renderEmptyNoTour();

    const sched = getTourScheduleStatus(tour);
    const dayIdx = tour.activeDayIndex;
    const day = store.getActiveDay(tour);
    const realStops = day.stops.filter((s) => s.type !== "transit");
    const doneCount = realStops.filter((s) => s.status === "done").length;
    const currentStop = realStops.find((s) => s.status === "current") || realStops.find((s) => s.status === "pending");
    const hotelTonight = realStops.filter((s) => s.type === "hotel").slice(-1)[0];

    const docsToday = Array.from(new Set(
      realStops.filter((s) => s.status !== "moved")
        .flatMap((s) => s.docs || [])
        .filter((d) => d === "Hộ chiếu gốc" || d === "Visa" || d === "Vé cứng")
    ));

    const tomorrowDoc = store.getTomorrowDocAlert(tour, dayIdx);
    const reminders = sched.phase === "upcoming" ? [] : store.getDayReminders(tour, dayIdx);
    const totalPax = store.getTotalPax(tour);
    const specialGuests = store.getSpecialGuestHighlights(tour);
    const birthdaysToday = store.getTodayBirthdays(tour, dayIdx);
    const backupStale = store.isBackupStale(store.getState());
    const hasFlightToday = realStops.some((s) => s.type === "flight") || dayIdx === 0 || dayIdx === tour.days.length - 1;
    const dailyCashNote = (tour.dailyCashNotes && tour.dailyCashNotes[dayIdx]) || "";
    const splitPax = store.getSplitPax(tour);
    const activePax = store.getActivePax(tour);
    const boardedPax = store.getBoardedPax(tour);
    const tourTz = NK.h.getTourTzOffset(tour);
    const dualClockHtml = tourTz !== 7
      ? `<div class="dual-clock-bar" id="dual-clock-bar">${icon("i-clock", "icon-sm")} <span id="dual-clock-text" class="num">${esc(NK.h.formatDualClock(tourTz))}</span></div>`
      : "";
    const nearEnd = (sched.phase === "active" && (tour.days.length - 1 - sched.currentDayIndex) <= 1) || sched.phase === "ended";
    const unpaidSummary = nearEnd ? store.getUnpaidTipOptionSummary(tour) : null;
    const unpaidAlertHtml = (unpaidSummary && (unpaidSummary.unpaidTipGroups > 0 || unpaidSummary.unpaidOptEntries > 0)) ? `
      <div class="alert-strip" style="justify-content:space-between;align-items:center;">
        <div>
          ${icon("i-wallet", "icon-sm")} <strong>Nhắc thu cuối tour:</strong>
          ${[
            unpaidSummary.unpaidTipGroups > 0 ? `còn ${unpaidSummary.unpaidTipGroups} nhóm chưa đóng Tip (${NK.h.fmtMoney(unpaidSummary.unpaidTipAmt, unpaidSummary.tipCur)})` : "",
            unpaidSummary.unpaidOptEntries > 0 ? `${unpaidSummary.unpaidOptEntries} lượt Option chưa đóng` : ""
          ].filter(Boolean).join(" · ")}.
        </div>
        <button type="button" class="btn btn-xs btn-primary" data-action="go-ops-tips">Xem Tip &amp; Option</button>
      </div>
    ` : "";
    const timer = ui.timer;
    const firstTime = (realStops[0] && realStops[0].time) || tour.contacts.busStartTime || "";
    const pendingNotes = (tour.quickNotes || []).filter((n) => !n.done);
    const fin = store.calcFinance(tour);

    const preList = (tour.checklists && tour.checklists.pre) || [];
    const preDone = preList.filter((x) => x.done).length;
    const postList = (tour.checklists && tour.checklists.post) || [];
    const postDone = postList.filter((x) => x.done).length;

    const readyItems = [
      { lbl: `Checklist (${preDone}/${preList.length})`, ok: preList.length > 0 && preDone === preList.length },
      { lbl: `Nhóm (${(tour.groups || []).length})`, ok: (tour.groups || []).length > 0 },
      { lbl: "Tiền mang đi", ok: fin.startVnd > 0 },
      { lbl: "Đồng bộ mây", ok: Boolean(NK.sync && NK.sync.isSignedIn && NK.sync.isSignedIn()) }
    ];
    const readyCount = readyItems.filter((x) => x.ok).length;

    // Real-date countdown bar
    let dateBarHtml = "";
    if (sched.phase === "upcoming") {
      dateBarHtml = `
        <div class="date-status-bar upcoming">
          <div>
            ${icon("i-calendar", "icon-sm")}
            <strong>Hôm nay ${esc(sched.todayStr)}</strong> · <strong>${esc(sched.label)}</strong> (${esc(sched.depStr)}) · <span class="num">${readyCount}/4 sẵn sàng</span>
            <div class="text-xs" style="opacity:0.9;margin-top:2px;">Đang xem trước <strong>Ngày ${dayIdx + 1}</strong> để chuẩn bị — chưa đến ngày khởi hành.</div>
            <div class="readiness-row">
              ${readyItems.map((it) => `<span class="readiness-chip ${it.ok ? "done" : ""}">${it.ok ? "✓" : "○"} ${esc(it.lbl)}</span>`).join("")}
            </div>
          </div>
          <button type="button" class="btn btn-xs" style="background:var(--surface);color:var(--text);" data-action="go-ops-checklist" data-stage="pre">
            Checklist Trước tour (${preDone}/${preList.length})
          </button>
        </div>
      `;
    } else if (sched.phase === "active") {
      dateBarHtml = `
        <div class="date-status-bar">
          <div>
            ${icon("i-calendar", "icon-sm")}
            <strong>Hôm nay ${esc(sched.todayStr)}</strong> · <strong>${esc(sched.label)}</strong>
          </div>
          ${dayIdx !== sched.currentDayIndex ? `
            <button type="button" class="btn btn-xs btn-primary" data-action="select-day" data-day="${sched.currentDayIndex}">
              Về đúng hôm nay (Ngày ${sched.dayNumber})
            </button>
          ` : `<span class="badge badge-primary">Đúng ngày hôm nay</span>`}
        </div>
      `;
    } else if (sched.phase === "ended") {
      dateBarHtml = `
        <div class="date-status-bar ended">
          <div>
            ${icon("i-calendar", "icon-sm")}
            <strong>Hôm nay ${esc(sched.todayStr)}</strong> · ${esc(sched.label)} (${esc(sched.endStr)})
          </div>
          <div class="btn-row" style="gap:5px;">
            <button type="button" class="btn btn-xs" data-action="go-ops-checklist" data-stage="post">Checklist Sau tour (${postDone}/${postList.length})</button>
            <button type="button" class="btn btn-xs btn-primary" data-action="go-vault-summary">Tổng hợp tour</button>
          </div>
        </div>
      `;
    }

    // Compact day selector with real calendar dates
    const dayPills = tour.days.length > 1 ? `
      <div class="day-strip" aria-label="Chọn ngày">
        ${tour.days.map((d, i) => renderDayPill(tour, d, i, i === dayIdx, sched.currentDayIndex, false)).join("")}
      </div>
    ` : "";

    const viewingLabel = sched.phase === "upcoming" ? `Xem trước Ngày ${dayIdx + 1}` : (dayIdx === sched.currentDayIndex ? "Hôm nay" : `Ngày ${dayIdx + 1}`);

    return `
      ${dateBarHtml}
      ${dualClockHtml}
      ${dayPills}

      <!-- 1. Today Brief (5 concise lines) -->
      <section class="brief-card">
        <div class="card-header" style="margin-bottom:6px;">
          <h1 class="brief-title" style="margin:0;">${esc(day.title)}</h1>
          <span class="badge ${tour.finance.settled ? "badge-success" : ""}">${tour.finance.settled ? "Đã quyết toán" : "Chưa quyết toán"}</span>
        </div>
        <div class="brief-lines">
          <div class="brief-line">
            ${icon("i-check-square", "icon-sm")}
            <span><strong>Tiến độ:</strong> ${doneCount}/${realStops.length} điểm đã xong${currentStop ? ` · Tiếp theo: <strong>${esc(currentStop.title)}</strong>` : ""}</span>
          </div>
          <div class="brief-line">
            ${icon("i-clock", "icon-sm")}
            <span><strong>Giờ xe:</strong> ${firstTime ? esc(firstTime) : "Chưa ghi"}${tour.contacts.driverHourLimit ? ` · Giới hạn tài xế ${esc(tour.contacts.driverHourLimit)}h/ngày` : ""}${tour.contacts.busPlate ? ` · Xe ${esc(tour.contacts.busPlate)}` : ""}</span>
          </div>
          <div class="brief-line">
            ${icon("i-shield", "icon-sm")}
            <span><strong>Giấy tờ (${esc(viewingLabel)}):</strong> ${docsToday.length ? `<span class="fw-700" style="color:var(--danger);">${esc(docsToday.join(", "))}</span>` : "Không có điểm yêu cầu hộ chiếu/visa"}</span>
          </div>
          <div class="brief-line">
            ${icon("i-bed", "icon-sm")}
            <span><strong>Khách sạn tối nay:</strong> ${hotelTonight ? `${esc(hotelTonight.title)}${hotelTonight.distanceCenter ? ` (${esc(hotelTonight.distanceCenter)})` : ""}` : "Chưa có trong lịch ngày này"}</span>
          </div>
          <div class="brief-line">
            ${icon("i-wallet", "icon-sm")}
            <span><strong>Chi hôm nay:</strong> <span class="num fw-600">${NK.h.fmtMoney(fin.todayOutVnd, "VND")}</span> <button type="button" class="btn btn-xs btn-soft" style="margin-left:6px;" data-action="go-tab" data-tab="finance">+ Ghi chi tiêu</button></span>
          </div>
          ${specialGuests.length ? `
            <div class="brief-line">
              ${icon("i-users", "icon-sm")}
              <span><strong>Lưu ý đoàn (${specialGuests.length}):</strong> ${esc(specialGuests.slice(0, 3).map((x) => `${x.name} (${x.note})`).join(" · "))}${specialGuests.length > 3 ? ` +${specialGuests.length - 3}` : ""}</span>
            </div>
          ` : ""}
          ${tour.visaType && hasFlightToday ? `
            <div class="brief-line">
              ${icon("i-file", "icon-sm")}
              <span><strong>Visa đoàn:</strong> ${esc(tour.visaType)}${tour.visaType === "Visa đoàn tờ rời" ? " — giữ tờ gốc & xếp hàng đúng STT" : ""}</span>
            </div>
          ` : ""}
          ${dailyCashNote ? `
            <div class="brief-line">
              ${icon("i-wallet", "icon-sm")}
              <span><strong>Tiền mặt cầm sáng nay:</strong> ${esc(dailyCashNote)}</span>
            </div>
          ` : ""}
        </div>

        ${birthdaysToday.length ? `
          <div class="alert-strip success">
            <div><strong>Sinh nhật hôm nay:</strong> ${esc(birthdaysToday.map((g) => g.name).join(", "))}! Nhớ gửi lời chúc hoặc chuẩn bị bánh nhỏ.</div>
          </div>
        ` : ""}

        ${backupStale ? `
          <div class="alert-strip" style="justify-content:space-between;align-items:center;">
            <div><strong>Nhắc sao lưu:</strong> Đã hơn 14 ngày chưa tải file <code>.json</code> dự phòng.</div>
            <button type="button" class="btn btn-xs btn-primary" data-action="export-full-backup">Sao lưu ngay</button>
          </div>
        ` : ""}

        ${day.dayAlert ? `
          <div class="alert-strip info">
            ${icon("i-alert", "icon-sm")}
            <div>${esc(day.dayAlert)}</div>
          </div>
        ` : ""}

        ${tour.groupPhotoPlan && !tour.groupPhotoPlan.done && tour.groupPhotoPlan.note && Number(tour.groupPhotoPlan.dayIndex) === dayIdx ? `
          <div class="alert-strip info" style="justify-content:space-between;align-items:center;">
            <div>${icon("i-camera", "icon-sm")} <strong>Ảnh đoàn (nhớ mang Banner!):</strong> ${esc(tour.groupPhotoPlan.note)}</div>
            <button type="button" class="btn btn-xs btn-primary" data-action="toggle-group-photo-done">Đã chụp</button>
          </div>
        ` : ""}

        ${tomorrowDoc ? `
          <div class="alert-strip danger">
            ${icon("i-shield", "icon-sm")}
            <div><strong>Nhắc tối nay (cho ngày mai):</strong> ${esc(tomorrowDoc.items.join(" · "))}</div>
          </div>
        ` : ""}

        ${unpaidAlertHtml}

        ${reminders.length ? `
          <div class="alert-strip">
            ${icon("i-alert", "icon-sm")}
            <div>
              <strong>Cần kiểm tra cuối ngày:</strong>
              ${reminders.map((r) => `<div style="margin-top:2px;">• ${esc(r)}</div>`).join("")}
            </div>
          </div>
        ` : ""}
      </section>

      <!-- 2. Quick Operational Tools -->
      <div class="grid-4-tools" style="margin-top:12px;">
        <div class="tool-tile">
          <div class="tool-tile-label">${icon("i-clock", "icon-sm")} Hẹn khách</div>
          <div class="tool-tile-val">
            <span>${timer.remainingSec > 0 ? fmtCountdown(timer.remainingSec) : "00:00"}</span>
            ${timer.remainingSec > 0 ? `
              <button type="button" class="btn btn-xs" data-action="timer-toggle">${timer.running ? "Dừng" : "Chạy"}</button>
            ` : ""}
          </div>
          <div class="btn-row" style="gap:4px;">
            <button type="button" class="btn btn-xs" data-action="timer-start" data-min="30">30p</button>
            <button type="button" class="btn btn-xs" data-action="timer-start" data-min="45">45p</button>
            <button type="button" class="btn btn-xs" data-action="timer-start" data-min="60">60p</button>
            <button type="button" class="btn btn-xs" data-action="open-timer-modal">Khác</button>
          </div>
        </div>

        <div class="tool-tile">
          <div class="tool-tile-label">${icon("i-users", "icon-sm")} Khách lên xe</div>
          <div class="tool-tile-val">
            <span>${boardedPax}${activePax || totalPax ? "/" + (ui.headcountByGroup ? activePax : totalPax) : ""}</span>
            <div class="stepper">
              <button type="button" data-action="adj-headcount" data-delta="-1" aria-label="Giảm 1 khách">−</button>
              <button type="button" data-action="adj-headcount" data-delta="1" aria-label="Tăng 1 khách">+</button>
            </div>
          </div>
          <div class="btn-row" style="gap:4px;">
            ${splitPax > 0 ? `<span class="badge badge-warn" style="font-size:10.5px;">${splitPax} tách đoàn</span>` : ""}
            <button type="button" class="btn btn-xs btn-ghost" data-action="go-groups-board">Điểm danh nhóm →</button>
          </div>
        </div>

        <div class="tool-tile">
          <div class="tool-tile-label">${icon("i-briefcase", "icon-sm")} Hành lý</div>
          <div class="tool-tile-val">
            <span>${Number(tour.luggageCount) || 0} <span class="text-xs muted fw-600">kiện</span></span>
            <div class="stepper">
              <button type="button" data-action="adj-luggage" data-delta="-1" aria-label="Giảm 1 kiện">−</button>
              <button type="button" data-action="adj-luggage" data-delta="1" aria-label="Tăng 1 kiện">+</button>
            </div>
          </div>
          <div class="text-xs muted">Cốp xe / gửi sảnh</div>
        </div>

        <div class="tool-tile">
          <div class="tool-tile-label">${icon("i-message", "icon-sm")} Dặn khách</div>
          <div class="text-xs muted" style="flex:1;">Ghép sẵn lịch &amp; bảng chữ phóng to.</div>
          <div class="btn-row" style="gap:4px;">
            <button type="button" class="btn btn-xs btn-soft" style="flex:1;" data-action="open-zalo-brief" data-day="${Math.min(dayIdx + 1, tour.days.length - 1)}">Tin Zalo</button>
            <button type="button" class="btn btn-xs" data-action="open-signboard-modal" title="Phóng to chữ / Xuất ảnh PNG">${icon("i-maximize", "icon-sm")} Chữ to</button>
          </div>
        </div>
      </div>

      <!-- 2b. Bus Card (#18) -->
      ${(() => {
        const c = tour.contacts || {};
        const busCached = c.busPhotoId ? NK.db.getCachedPhoto(c.busPhotoId) : null;
        return `
          <section class="card card-tight" style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
              ${c.busPhotoId ? `<img ${busCached ? `src="${busCached}" data-loaded="${esc(c.busPhotoId)}"` : ""} data-photo-id="${esc(c.busPhotoId)}" alt="Xe đoàn" style="width:40px;height:40px;border-radius:6px;object-fit:cover;cursor:pointer;border:1px solid var(--border);flex-shrink:0;" data-action="open-lightbox" data-caption="${esc("Xe đoàn" + (c.busPlate ? " · " + c.busPlate : ""))}">` : `${icon("i-route", "icon-sm")}`}
              <div style="min-width:0;">
                <div class="text-sm fw-600" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Xe đoàn: ${esc(c.busPlate || "(chưa ghi biển số)")}</div>
                <div class="text-xs muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.driverName || "Chưa có tên tài xế")}${c.driverPhone ? ` · ${esc(c.driverPhone)}` : ""}</div>
              </div>
            </div>
            <div class="btn-row" style="gap:4px;flex-shrink:0;">
              <label class="btn btn-xs" style="cursor:pointer;" title="Chụp biển số xe hoặc vị trí bãi đỗ">
                ${icon("i-camera", "icon-sm")} ${c.busPhotoId ? "Đổi ảnh" : "Bãi xe"}
                <input type="file" accept="image/*" capture="environment" class="sr-only" data-action="upload-bus-photo">
              </label>
              ${c.driverPhone ? `<a class="btn btn-xs btn-primary" href="tel:${esc(c.driverPhone.replace(/\s+/g, ""))}">${icon("i-phone", "icon-sm")} Gọi</a>` : `<button type="button" class="btn btn-xs btn-ghost" data-action="open-edit-contacts">Nhập</button>`}
            </div>
          </section>
        `;
      })()}

      <!-- 2c. Quick 5-second departure sweep (#37) -->
      ${(() => {
        const items = NK.QUICK_SWEEP_ITEMS || [];
        const checked = Array.isArray(tour.quickSweep) ? tour.quickSweep : [];
        const done = items.filter((_, i) => checked.includes(i)).length;
        return `
          <details class="fold" style="margin-top:10px;">
            <summary>
              <span>${icon("i-check-square", "icon-sm")} <strong>Quét 5 giây trước khi rời điểm / KS</strong> <span class="text-xs muted">· ${done}/${items.length}</span></span>
            </summary>
            <div class="fold-body" style="padding-top:6px;">
              ${items.map((lbl, i) => `
                <label class="check-row" style="padding:4px 0;cursor:pointer;margin:0;">
                  <input type="checkbox" class="check-box" ${checked.includes(i) ? "checked" : ""} data-action="toggle-quick-sweep" data-index="${i}">
                  <span class="check-text text-sm ${checked.includes(i) ? "done" : ""}">${esc(lbl)}</span>
                </label>
              `).join("")}
              ${done > 0 ? `<button type="button" class="btn btn-xs" style="margin-top:6px;" data-action="reset-quick-sweep">Bỏ tích dùng lại</button>` : ""}
            </div>
          </details>
        `;
      })()}

      <!-- 3. Quick Notes / Tonight Reminders -->
      ${pendingNotes.length ? `
        <section class="card card-tight" style="margin-top:12px;">
          <div class="card-header" style="margin-bottom:4px;">
            <h2 class="card-title text-sm">${icon("i-note", "icon-sm")} Ghi chú nóng (${pendingNotes.length})</h2>
            <button type="button" class="btn btn-xs btn-ghost" data-action="open-quick-note">+ Thêm</button>
          </div>
          ${pendingNotes.slice(0, 5).map((n) => `
            <div class="check-row" style="padding:6px 0;">
              <input type="checkbox" class="check-box" data-action="toggle-quick-note" data-id="${esc(n.id)}" aria-label="Đánh dấu xong">
              <div class="check-text text-sm">
                ${n.forTonight ? `<span class="badge badge-warn" style="margin-right:4px;">Dặn tối nay</span>` : ""}
                ${esc(n.text)}
                ${n.createdAt ? `<span class="text-xs muted num" style="margin-left:4px;">(${esc(NK.h.formatHmFromDate(n.createdAt))})</span>` : ""}
              </div>
              <button type="button" class="btn btn-xs btn-ghost muted" data-action="qn-to-incident" data-id="${esc(n.id)}" title="Chuyển thành Sự cố">→ Sự cố</button>
              <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-quick-note" data-id="${esc(n.id)}" title="Xóa">×</button>
            </div>
          `).join("")}
        </section>
      ` : ""}

      <!-- 4. Active Day Stops -->
      <div class="section-heading">
        <h2>Lịch trình ${esc(`Ngày ${dayIdx + 1}`)}</h2>
        <div class="btn-row">
          ${currentStop && !ui.reorderMode ? `<button type="button" class="btn btn-xs" data-action="jump-current-stop" title="Cuộn tới điểm đang đi / tiếp theo">↓ Điểm hiện tại</button>` : ""}
          <button type="button" class="btn btn-xs ${ui.reorderMode ? "btn-primary" : ""}" data-action="toggle-reorder">
            ${icon("i-arrow-up-down", "icon-sm")} ${ui.reorderMode ? "Xong đảo lịch" : "Đảo lịch"}
          </button>
          <button type="button" class="btn btn-xs btn-primary" data-action="open-add-stop" data-day="${dayIdx}">
            ${icon("i-plus", "icon-sm")} Thêm điểm
          </button>
        </div>
      </div>

      ${renderStopList(tour, dayIdx, ui.reorderMode)}
    `;
  }

  function renderItineraryPanel(tour, panel) {
    const { esc, icon } = NK.h;
    if (panel === "contacts") {
      const c = tour.contacts || {};
      const callRow = (label, name, phone, extra) => `
        <div class="contact-row">
          <div style="min-width:0;">
            <div class="text-xs muted fw-600">${esc(label)}</div>
            <div class="fw-600">${esc(name || "(chưa nhập)")} ${extra ? `<span class="text-xs muted">· ${esc(extra)}</span>` : ""}</div>
            ${phone ? `<div class="text-sm muted num">${esc(phone)}</div>` : ""}
          </div>
          ${phone ? `<a class="btn btn-sm btn-primary" href="tel:${esc(phone.replace(/\s+/g, ""))}">${icon("i-phone", "icon-sm")} Gọi</a>` : `<span class="text-xs muted">Chưa có SĐT</span>`}
        </div>
      `;
      return `
        <section class="card" style="margin-bottom:12px;">
          <div class="card-header">
            <h3 class="card-title">${icon("i-phone", "icon-sm")} Đầu mối gọi nhanh của Tour</h3>
            <button type="button" class="btn btn-xs" data-action="open-edit-contacts">Chỉnh sửa</button>
          </div>
          ${callRow("Tài xế & Xe", c.driverName, c.driverPhone, [c.busPlate, c.driverHourLimit ? `tối đa ${c.driverHourLimit}h/ngày` : ""].filter(Boolean).join(", "))}
          ${callRow("Điều hành công ty", c.operatorName, c.operatorPhone)}
          ${callRow("Local Guide", c.localGuideName, c.localGuidePhone)}
          ${callRow("Lễ tân khách sạn đang ở", c.hotelName, c.hotelPhone)}
          ${(c.embassyPhone || c.insuranceHotline || c.insurancePolicy) ? `
            <div class="divider"></div>
            ${c.embassyPhone ? callRow("Đại sứ quán / Lãnh sự quán", "Đường dây nóng", c.embassyPhone) : ""}
            ${(c.insuranceHotline || c.insurancePolicy) ? callRow("Bảo hiểm du lịch", c.insurancePolicy ? `Mã HĐ: ${c.insurancePolicy}` : "Hotline", c.insuranceHotline) : ""}
          ` : ""}
          ${(() => {
            const em = NK.h.getEmergencyNumbers(tour);
            return `
              <div class="divider"></div>
              <div class="text-xs muted fw-700" style="margin-bottom:6px;">Số khẩn cấp — ${esc(em.country)}</div>
              <div class="btn-row" style="gap:6px;">
                ${em.list.map(([lbl, num]) => `<a class="btn btn-xs" href="tel:${esc(num)}">${icon("i-phone", "icon-sm")} ${esc(lbl)}: <strong>${esc(num)}</strong></a>`).join("")}
              </div>
            `;
          })()}
        </section>
      `;
    }

    if (panel === "flights") {
      const renderF = (label, f) => {
        const ac = f ? [f.aircraftMaker, f.aircraftModel].filter(Boolean).join(" ") : "";
        const bag = f && (f.baggageChecked || f.baggageCarry)
          ? [f.baggageChecked ? `Ký gửi ${f.baggageChecked}` : "", f.baggageCarry ? `Xách tay ${f.baggageCarry}` : ""].filter(Boolean).join(" · ")
          : (f && f.baggage) || "";
        const svcs = f && Array.isArray(f.flightServices) ? f.flightServices : [];
        return `
          <div class="stat-box">
            <div class="stat-label">${esc(label)}</div>
            <div class="fw-700">${esc((f && f.flightNo) || "(chưa nhập)")} ${f && f.terminal ? `· ${esc(f.terminal)}` : ""}</div>
            <div class="text-sm" style="margin-top:4px;display:flex;flex-direction:column;gap:2px;">
              ${f && (f.airline || ac) ? `<div><strong>Hãng / Máy bay:</strong> ${esc([f.airline, ac].filter(Boolean).join(" · "))}</div>` : ""}
              ${f && f.time ? `<div><strong>Giờ bay:</strong> ${esc(f.time)}</div>` : ""}
              ${f && f.gatePickup ? `<div><strong>Cổng / Đón xe:</strong> ${esc(f.gatePickup)}</div>` : ""}
              ${bag ? `<div><strong>Hành lý:</strong> ${esc(bag)}</div>` : ""}
              ${f && (f.mealType || f.mealNote) ? `<div><strong>Suất ăn:</strong> ${esc([f.mealType, f.mealNote].filter(Boolean).join(" — "))}</div>` : ""}
              ${f && (f.seatComfort || f.seatNote) ? `<div><strong>Chỗ ngồi:</strong> ${esc([f.seatComfort, f.seatNote].filter(Boolean).join(" — "))}</div>` : ""}
              ${(svcs.length || (f && f.flightServiceNote)) ? `<div><strong>Phục vụ:</strong> ${esc([...svcs, f && f.flightServiceNote].filter(Boolean).join(" — "))}</div>` : ""}
              ${f && f.businessPerks ? `<div><strong>Ưu đãi Thương gia:</strong> ${esc(f.businessPerks)}</div>` : ""}
              ${f && f.taxRefund ? `<div><strong>Hoàn thuế:</strong> ${esc(f.taxRefund)}</div>` : ""}
              ${f && f.note ? `<div class="muted">${esc(f.note)}</div>` : ""}
            </div>
          </div>
        `;
      };
      return `
        <section class="card" style="margin-bottom:12px;">
          <div class="card-header">
            <h3 class="card-title">${icon("i-plane", "icon-sm")} Sân bay / Chuyến bay &amp; Cửa khẩu</h3>
            <button type="button" class="btn btn-xs" data-action="open-edit-flights">Chỉnh sửa</button>
          </div>
          <div class="grid-2">
            ${renderF("Chiều đi / Nhập cảnh", tour.flightOut)}
            ${renderF("Chiều về / Xuất cảnh", tour.flightBack)}
          </div>
        </section>
      `;
    }

    if (panel === "docs") {
      const docs = tour.quickDocs || [];
      return `
        <section class="card" style="margin-bottom:12px;">
          <div class="card-header">
            <h3 class="card-title">${icon("i-file", "icon-sm")} Tài liệu nóng (QR, vé, danh sách phòng)</h3>
            <label class="btn btn-xs btn-primary" style="cursor:pointer;">
              ${icon("i-plus", "icon-sm")} Thêm ảnh
              <input type="file" accept="image/*" multiple class="sr-only" data-action="upload-quick-doc">
            </label>
          </div>
          ${docs.length ? `
            <div class="photo-grid">
              ${docs.map((p) => {
                const cached = NK.db.getCachedPhoto(p.id);
                return `
                  <div class="photo-thumb">
                    <div class="photo-thumb-img-wrap" data-action="open-lightbox" data-photo-id="${esc(p.id)}" data-caption="${esc(p.caption || "Tài liệu nóng")}">
                      <img ${cached ? `src="${cached}" data-loaded="${esc(p.id)}"` : ""} data-photo-id="${esc(p.id)}" alt="${esc(p.caption || "Tài liệu")}">
                      <button type="button" class="photo-del-btn" data-action="delete-quick-doc" data-photo-id="${esc(p.id)}" title="Xóa">×</button>
                    </div>
                    <input type="text" class="photo-caption-input" value="${esc(p.caption || "")}" placeholder="Chú thích..." data-action="rename-quick-doc" data-photo-id="${esc(p.id)}">
                  </div>
                `;
              }).join("")}
            </div>
          ` : `<p class="text-sm muted" style="margin:0;">Ghim 3–5 ảnh mã QR vé đoàn, vé máy bay hoặc bảng phân phòng để mở 1 chạm khi không có mạng.</p>`}
        </section>
      `;
    }
    return "";
  }

  function renderItinerary() {
    const store = NK.store;
    const ui = NK.ui;
    const { esc, icon, buildRouteLinks } = NK.h;
    const tour = store.getActiveTour();
    if (!tour) return renderEmptyNoTour();

    const dayIdx = tour.activeDayIndex;
    const day = store.getActiveDay(tour);
    const routeLinks = buildRouteLinks(day.stops);
    const diffs = store.computeItineraryDiff(tour);
    const sched = NK.h.getTourScheduleStatus(tour);
    const p = ui.itineraryPanel;

    return `
      <!-- Utility Pills -->
      <div class="btn-row" style="margin-bottom:10px;gap:6px;">
        <button type="button" class="btn btn-sm ${p === "contacts" ? "btn-primary" : ""}" data-action="toggle-itin-panel" data-panel="contacts">
          ${icon("i-phone", "icon-sm")} Gọi nhanh
        </button>
        <button type="button" class="btn btn-sm ${p === "flights" ? "btn-primary" : ""}" data-action="toggle-itin-panel" data-panel="flights">
          ${icon("i-plane", "icon-sm")} Chuyến bay
        </button>
        <button type="button" class="btn btn-sm ${p === "docs" ? "btn-primary" : ""}" data-action="toggle-itin-panel" data-panel="docs">
          ${icon("i-file", "icon-sm")} Tài liệu nóng (${(tour.quickDocs || []).length})
        </button>
        <button type="button" class="btn btn-sm" data-action="open-tour-manager">
          ${icon("i-edit", "icon-sm")} Quản lý tour
        </button>
      </div>

      ${p ? renderItineraryPanel(tour, p) : ""}

      <!-- Day Tabs -->
      <div class="day-strip">
        ${tour.days.map((d, i) => renderDayPill(tour, d, i, i === dayIdx, sched.currentDayIndex, true)).join("")}
        <button type="button" class="day-pill" data-action="add-day">+ Thêm ngày</button>
      </div>

      <!-- Selected Day Header & Actions -->
      <section class="card card-tight" style="margin-bottom:12px;">
        <div class="card-header" style="margin-bottom:6px;">
          <div style="min-width:0;">
            <h2 class="card-title" style="font-size:16px;">${esc(day.title)}</h2>
            ${day.subtitle ? `<div class="text-xs muted" style="margin-top:2px;">${esc(day.subtitle)}</div>` : ""}
          </div>
          <div class="btn-row" style="gap:4px;">
            <button type="button" class="btn btn-xs" data-action="open-shift-day-modal" data-day="${dayIdx}" title="Dời giờ các điểm còn lại trong ngày">${icon("i-clock", "icon-sm")} Dời giờ</button>
            ${tour.days.length > 1 ? `<button type="button" class="btn btn-xs" data-action="open-swap-days-modal" data-day="${dayIdx}" title="Hoán đổi toàn bộ 2 ngày cho nhau">${icon("i-arrow-up-down", "icon-sm")} Đổi 2 ngày</button>` : ""}
            <button type="button" class="btn btn-xs btn-ghost" data-action="open-edit-day" data-day="${dayIdx}">${icon("i-edit", "icon-sm")} Sửa ngày</button>
          </div>
        </div>
        ${day.dayAlert ? `<div class="alert-strip info" style="margin-top:6px;margin-bottom:8px;">${icon("i-alert", "icon-sm")} <div>${esc(day.dayAlert)}</div></div>` : ""}
        <div class="btn-row">
          <button type="button" class="btn btn-sm ${ui.reorderMode ? "btn-primary" : ""}" data-action="toggle-reorder">
            ${icon("i-arrow-up-down", "icon-sm")} ${ui.reorderMode ? "Xong đảo lịch" : "Đảo lịch trình"}
          </button>
          ${routeLinks.count > 0 ? `
            <a class="btn btn-sm" href="${esc(routeLinks.google)}" target="_blank" rel="noopener">
              ${icon("i-route", "icon-sm")} Google Maps (${routeLinks.count})
            </a>
            <a class="btn btn-sm" href="${esc(routeLinks.amap)}" target="_blank" rel="noopener">
              ${icon("i-map-pin", "icon-sm")} Amap
            </a>
          ` : ""}
          <button type="button" class="btn btn-sm" data-action="open-diff-modal">
            ${icon("i-history", "icon-sm")} Gốc / Thực tế${diffs.length ? ` (${diffs.length})` : ""}
          </button>
          <button type="button" class="btn btn-sm" data-action="open-zalo-brief" data-day="${dayIdx}">
            ${icon("i-message", "icon-sm")} Tin Zalo
          </button>
          <button type="button" class="btn btn-sm" data-action="open-compact-itinerary" data-day="${dayIdx}" title="Xem lịch trình siêu gọn để chụp màn hình gửi khách">
            ${icon("i-maximize", "icon-sm")} Xem gọn
          </button>
          <button type="button" class="btn btn-sm" data-action="jump-current-stop" title="Về đúng ngày & điểm đang đi">
            ${icon("i-map-pin", "icon-sm")} Điểm hiện tại
          </button>
        </div>
        ${ui.reorderMode ? `
          <div class="alert-strip info" style="margin-top:8px;">
            <div><strong>Chế độ đảo lịch:</strong> Bấm <strong>↑ / ↓</strong> để đổi thứ tự trong ngày hoặc chọn mục <strong>Chuyển</strong> để dời điểm sang ngày khác. Mọi thay đổi sẽ tự động lưu vào lịch sử <em>Gốc / Thực tế</em>.</div>
          </div>
        ` : ""}
      </section>

      ${renderStopList(tour, dayIdx, ui.reorderMode)}

      <div style="margin-top:12px;">
        <button type="button" class="btn btn-primary" style="width:100%;white-space:normal;text-align:center;padding:8px 14px;" data-action="open-add-stop" data-day="${dayIdx}">
          ${icon("i-plus", "icon-sm")} Thêm điểm mới (Tham quan / KS / Nhà hàng / Bay)
        </button>
      </div>
    `;
  }

  NK.views = NK.views || {};
  NK.views.renderEmptyNoTour = renderEmptyNoTour;
  NK.views.renderToday = renderToday;
  NK.views.renderItinerary = renderItinerary;
})(window);
