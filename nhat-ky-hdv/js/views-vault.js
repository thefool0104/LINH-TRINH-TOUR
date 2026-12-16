/* ==========================================================================
   views-vault.js — Renderers for "Kho & Tổng hợp" tab
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});

  function renderVaultPlaces() {
    const state = NK.store.getState();
    const ui = NK.ui;
    const { esc, icon, relativeTime, isStale } = NK.h;
    const places = state.places || [];

    const cities = Array.from(new Set(places.map((p) => (p.city || "").trim()).filter(Boolean))).sort();
    const q = (ui.kbQuery || "").trim().toLowerCase();

    const filtered = places.filter((p) => {
      if (ui.kbTypeFilter !== "all" && p.type !== ui.kbTypeFilter) return false;
      if (ui.kbCityFilter !== "all" && (p.city || "").trim() !== ui.kbCityFilter) return false;
      if (ui.kbPrefFilter === "good" && p.preference !== "good") return false;
      if (ui.kbPrefFilter === "avoid" && p.preference !== "avoid") return false;
      if (ui.kbPrefFilter === "planb" && !p.isPlanB) return false;
      if (q) {
        const blob = [p.title, p.localName, p.city, p.address, p.summary, p.notes, p.pros, p.cons, p.airline, p.flightNo, p.aircraftMaker, p.aircraftModel, p.mealType, p.businessPerks, (p.tags || []).join(" "), (p.routes || []).join(" ")].join(" ").toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

    const renderPlaceCard = (p) => {
      const tm = NK.STOP_TYPES[p.type] || NK.STOP_TYPES.sight;
      const stale = isStale(p.updatedAt, 120);
      const maps = NK.h.singleMapLinks(p);
      return `
        <article class="compare-card" style="border-left:3.5px solid var(--type-${esc(p.type)});">
          <div class="stop-top">
            <div class="stop-meta-left">
              <span class="badge ${tm.badge}">${icon(tm.icon, "icon-sm")} ${esc(tm.label)}</span>
              ${p.city ? `<span class="badge">${esc(p.city)}</span>` : ""}
              ${p.rating ? `<span class="badge">${"★".repeat(p.rating)}</span>` : ""}
              ${p.preference === "good" ? `<span class="badge badge-success">Nên quay lại</span>` : ""}
              ${p.preference === "avoid" ? `<span class="badge badge-danger">Cần né</span>` : ""}
              ${p.isPlanB ? `<span class="badge badge-warn">Plan B</span>` : ""}
            </div>
            <div class="btn-row" style="gap:3px;">
              <button type="button" class="btn btn-xs" data-action="copy-place" data-id="${esc(p.id)}" title="Copy thông tin gửi nhanh">${icon("i-copy", "icon-sm")}</button>
              <button type="button" class="btn btn-xs" data-action="open-place" data-id="${esc(p.id)}">Mở</button>
            </div>
          </div>

          <div style="cursor:pointer;" data-action="open-place" data-id="${esc(p.id)}">
            <div class="fw-700" style="font-size:15px;">${esc(p.title)}</div>
            ${p.localName ? `<div class="text-xs muted">${esc(p.localName)}</div>` : ""}
          </div>

          ${p.type === "hotel" ? `
            <div class="text-xs" style="display:flex;flex-direction:column;gap:2px;">
              ${p.distanceCenter ? `<div><strong>Cách TT:</strong> ${esc(p.distanceCenter)}</div>` : ""}
              ${p.pros ? `<div><strong style="color:var(--success);">Ưu:</strong> ${esc(p.pros)}</div>` : ""}
              ${p.cons ? `<div><strong style="color:var(--danger);">Khuyết:</strong> ${esc(p.cons)}</div>` : ""}
            </div>
          ` : p.type === "flight" ? `
            <div class="text-xs" style="display:flex;flex-direction:column;gap:2px;">
              ${(p.airline || p.aircraftMaker || p.aircraftModel) ? `<div><strong>Hãng / Máy bay:</strong> ${esc([p.airline, [p.aircraftMaker, p.aircraftModel].filter(Boolean).join(" ")].filter(Boolean).join(" · "))}</div>` : ""}
              ${(p.baggageChecked || p.baggageCarry) ? `<div><strong>Hành lý:</strong> ${esc([p.baggageChecked ? `KG ${p.baggageChecked}` : "", p.baggageCarry ? `XT ${p.baggageCarry}` : ""].filter(Boolean).join(" · "))}</div>` : ""}
              ${(p.mealType || p.seatComfort) ? `<div><strong>Trải nghiệm:</strong> ${esc([p.mealType ? `Ăn: ${p.mealType}` : "", p.seatComfort ? `Ghế: ${p.seatComfort}` : ""].filter(Boolean).join(" · "))}</div>` : ""}
              ${p.businessPerks ? `<div><strong>Thương gia:</strong> ${esc(p.businessPerks)}</div>` : ""}
            </div>
          ` : `
            ${p.summary ? `<div class="text-xs muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${esc(p.summary)}</div>` : ""}
            ${p.wcNote ? `<div class="text-xs"><strong>WC:</strong> ${esc(p.wcNote)}</div>` : ""}
            ${p.tasteSpeed ? `<div class="text-xs"><strong>Khẩu vị:</strong> ${esc(p.tasteSpeed)}</div>` : ""}
          `}

          <div class="btn-row" style="justify-content:space-between;margin-top:4px;font-size:11.5px;color:var(--text-muted);">
            <div class="btn-row" style="gap:5px;">
              <span>${icon("i-camera", "icon-sm")} ${(p.photos || []).length}</span>
              ${(() => {
                const vs = NK.store.getPlaceVisitStats(p);
                return vs.count > 0 ? `<span class="badge" style="font-size:10.5px;padding:1px 6px;">Đi ${vs.count} lần</span>` : "";
              })()}
              ${maps.isPinned ? `<span class="badge badge-success" style="font-size:10.5px;padding:1px 6px;">${icon("i-map-pin", "icon-sm")} ${maps.pinCount} ghim</span>` : ""}
              ${maps.google ? `<a class="btn btn-xs" href="${esc(maps.google)}" target="_blank" rel="noopener">Google</a>` : ""}
              ${maps.amap ? `<a class="btn btn-xs" href="${esc(maps.amap)}" target="_blank" rel="noopener">Amap</a>` : ""}
              ${(maps.google || maps.amap) ? `<button type="button" class="btn btn-xs btn-ghost" data-action="copy-place-map-link" data-id="${esc(p.id)}" title="Copy link bản đồ gửi nhóm Zalo" aria-label="Copy link bản đồ">${icon("i-copy", "icon-sm")}</button>` : ""}
            </div>
            <span class="${stale ? "fw-600" : ""}" style="${stale ? "color:var(--warn);" : ""}">
              ${stale ? "⚠ " : ""}${esc(relativeTime(p.updatedAt))}
            </span>
          </div>
        </article>
      `;
    };

    let bodyHtml = "";
    if (ui.kbViewMode === "routes") {
      // Group by route name ("Cẩm nang theo Tuyến")
      const routeMap = new Map();
      for (const p of filtered) {
        const routes = (p.routes && p.routes.length) ? p.routes : ["Chưa gắn tuyến"];
        for (const r of routes) {
          if (!routeMap.has(r)) routeMap.set(r, []);
          routeMap.get(r).push(p);
        }
      }
      if (!routeMap.size) {
        bodyHtml = `<div class="empty-state" style="padding:24px;"><p style="margin:0;">Chưa có dữ liệu điểm nào theo tuyến.</p></div>`;
      } else {
        bodyHtml = Array.from(routeMap.entries()).map(([routeName, list]) => {
          const hotels = list.filter((x) => x.type === "hotel");
          const sights = list.filter((x) => x.type === "sight");
          const meals = list.filter((x) => x.type === "meal" || x.type === "rest");
          return `
            <details class="fold" open>
              <summary><span><strong>${esc(routeName)}</strong> <span class="text-xs muted">· ${sights.length} tham quan, ${hotels.length} KS, ${meals.length} ăn uống</span></span></summary>
              <div class="fold-body" style="padding-top:10px;">
                <div class="compare-grid">${list.map(renderPlaceCard).join("")}</div>
              </div>
            </details>
          `;
        }).join("");
      }
    } else {
      const compareHint = ui.kbCityFilter !== "all"
        ? `<div class="text-xs muted" style="margin-bottom:8px;">Đang hiển thị chế độ <strong>So sánh theo khu vực: ${esc(ui.kbCityFilter)}</strong> (${filtered.length} địa điểm).</div>`
        : "";
      bodyHtml = filtered.length
        ? `${compareHint}<div class="compare-grid">${filtered.map(renderPlaceCard).join("")}</div>`
        : `<div class="empty-state" style="padding:24px;"><p style="margin:0;">Không tìm thấy địa điểm nào trong kho cá nhân.</p></div>`;
    }

    return `
      <section class="card card-tight" style="margin-bottom:12px;">
        <div class="input-group" style="margin-bottom:8px;">
          <input type="search" class="input input-sm" value="${esc(ui.kbQuery)}" placeholder="Tìm điểm tham quan, khách sạn, nhà hàng, tag..." data-action="kb-search">
          <button type="button" class="btn btn-sm btn-primary" data-action="open-add-place">${icon("i-plus", "icon-sm")} Thêm</button>
        </div>
        <div class="btn-row" style="justify-content:space-between;">
          <div class="chip-group">
            ${[
              ["all", "Tất cả"],
              ["sight", "Tham quan"],
              ["hotel", "Khách sạn"],
              ["meal", "Nhà hàng"],
              ["rest", "Trạm dừng"],
              ["flight", "Chuyến bay"],
              ["medical", "Y tế / Thuốc"]
            ].map(([k, lbl]) => `
              <button type="button" class="chip ${ui.kbTypeFilter === k ? "selected" : ""}" data-action="kb-type" data-val="${k}">${lbl}</button>
            `).join("")}
          </div>
        </div>
        <div class="btn-row" style="margin-top:8px;">
          <select class="select select-sm" style="width:auto;min-width:140px;" data-action="kb-city" aria-label="Lọc theo thành phố">
            <option value="all">Mọi thành phố</option>
            ${cities.map((c) => `<option value="${esc(c)}" ${ui.kbCityFilter === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
          </select>
          <select class="select select-sm" style="width:auto;" data-action="kb-pref" aria-label="Lọc theo đánh giá">
            <option value="all" ${ui.kbPrefFilter === "all" ? "selected" : ""}>Mọi nhãn</option>
            <option value="good" ${ui.kbPrefFilter === "good" ? "selected" : ""}>Nên quay lại</option>
            <option value="avoid" ${ui.kbPrefFilter === "avoid" ? "selected" : ""}>Cần né</option>
            <option value="planb" ${ui.kbPrefFilter === "planb" ? "selected" : ""}>Điểm dự phòng (Plan B)</option>
          </select>
          <button type="button" class="btn btn-xs ${ui.kbViewMode === "routes" ? "btn-primary" : ""}" data-action="kb-toggle-routes">
            ${ui.kbViewMode === "routes" ? "Đang xem theo Tuyến" : "Gom theo Tuyến"}
          </button>
        </div>
      </section>

      ${bodyHtml}

      <!-- Souvenir / specialty reference prices (#77) -->
      ${(() => {
        const list = state.souvenirPrices || [];
        return `
          <details class="fold" style="margin-top:12px;">
            <summary>
              <span>${icon("i-bookmark", "icon-sm")} <strong>Giá đặc sản / Quà tham khảo</strong> <span class="text-xs muted">· ${list.length} mục</span></span>
            </summary>
            <div class="fold-body" style="padding-top:8px;">
              <form class="grid-3" data-action="add-souvenir-form" style="margin-bottom:8px;gap:6px;">
                <input type="text" name="name" class="input input-sm" placeholder="VD: Chà là đỏ siêu thị" required>
                <input type="text" name="price" class="input input-sm" placeholder="VD: ~25 RMB / gói" required>
                <div class="input-group" style="gap:4px;">
                  <input type="text" name="city" class="input input-sm" placeholder="TP (VD: Bắc Kinh)">
                  <button type="submit" class="btn btn-sm btn-primary">+ Thêm</button>
                </div>
              </form>
              ${list.length ? list.map((it) => `
                <div class="contact-row">
                  <div class="text-sm"><strong>${esc(it.name)}</strong> — <span class="num">${esc(it.price)}</span>${it.city ? ` <span class="badge">${esc(it.city)}</span>` : ""}</div>
                  <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-souvenir" data-id="${esc(it.id)}" title="Xóa">×</button>
                </div>
              `).join("") : `<p class="text-xs muted" style="margin:0;">Ghi chú giá quà/đặc sản tham khảo để trả lời khách nhanh.</p>`}
            </div>
          </details>
        `;
      })()}
    `;
  }

  function renderVaultSummary() {
    const tour = NK.store.getActiveTour();
    if (!tour) return NK.views.renderEmptyNoTour();
    const { esc, icon } = NK.h;
    const pr = tour.postReview || { issues: "", lessons: "", vehicleNotes: "", vehicleRating: 0 };
    const md = NK.store.generateTourMarkdown(tour);

    const lessons = NK.store.collectTourLessons(tour);

    return `
      <!-- 0. Auto-gathered Lessons Summary (#48) -->
      <section class="card" style="border-left:3.5px solid var(--warn, #D97706);">
        <div class="card-header">
          <h3 class="card-title">${icon("i-bookmark", "icon-sm")} Tóm tắt Rút kinh nghiệm (${lessons.length})</h3>
          ${lessons.length ? `<button type="button" class="btn btn-xs" data-action="copy-tour-lessons">${icon("i-copy", "icon-sm")} Copy</button>` : ""}
        </div>
        ${lessons.length ? lessons.map((l) => `
          <div class="text-sm" style="padding:4px 0;border-bottom:1px solid var(--border);">
            <span class="badge badge-warn" style="margin-right:4px;">${esc(l.source)}</span> ${esc(l.text)}
          </div>
        `).join("") : `<p class="text-xs muted" style="margin:0;">Tự gom các bài học từ Sự cố, Tổng kết và các điểm bạn gắn dấu <strong>★ Rút kinh nghiệm</strong>.</p>`}
      </section>

      <!-- 1. Incidents Log -->
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-alert", "icon-sm")} Nhật ký Sự cố &amp; Cách xử lý (${(tour.incidents || []).length})</h3>
          <button type="button" class="btn btn-xs btn-primary" data-action="open-add-incident">${icon("i-plus", "icon-sm")} Ghi sự cố</button>
        </div>
        ${(tour.incidents || []).length ? tour.incidents.map((inc) => `
          <div class="check-row" style="flex-direction:column;gap:4px;">
            <div class="btn-row" style="justify-content:space-between;width:100%;">
              <span class="badge badge-danger">${tour.days[inc.dayIndex] ? esc(`Ngày ${inc.dayIndex + 1}`) : "Tour"}</span>
              <div class="btn-row" style="gap:4px;">
                <button type="button" class="badge ${inc.reportedAt ? "badge-success" : ""}" data-action="toggle-incident-reported" data-id="${esc(inc.id)}" title="Đánh dấu đã báo điều hành">${inc.reportedAt ? `✓ Báo ĐH ${NK.h.formatHmFromDate(inc.reportedAt)}` : "Chưa báo ĐH"}</button>
                <button type="button" class="btn btn-xs" data-action="copy-incident" data-id="${esc(inc.id)}">${icon("i-copy", "icon-sm")} Copy gửi nhanh</button>
                <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-incident" data-id="${esc(inc.id)}">×</button>
              </div>
            </div>
            <div class="text-sm"><strong>Sự cố:</strong> ${esc(inc.what)}</div>
            ${inc.action ? `<div class="text-sm"><strong>Đã xử lý:</strong> ${esc(inc.action)}</div>` : ""}
            ${inc.lesson ? `<div class="text-sm muted"><strong>Bài học:</strong> ${esc(inc.lesson)}</div>` : ""}
          </div>
        `).join("") : `<p class="text-sm muted" style="margin:0;">Chưa có sự cố nào được ghi nhận trong chuyến này.</p>`}
      </section>

      <!-- 2. Post-tour personal review & vehicle evaluation -->
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-edit", "icon-sm")} Tổng kết sau tour (Cá nhân)</h3>
        </div>
        <div class="field">
          <label>Những vấn đề đã xảy ra chung</label>
          <textarea class="textarea" placeholder="Tóm tắt các phát sinh trong chuyến đi..." data-action="update-post-review" data-field="issues">${esc(pr.issues || "")}</textarea>
        </div>
        <div class="field">
          <label>Lưu ý rút kinh nghiệm cho lần sau</label>
          <textarea class="textarea" placeholder="Điều gì cần làm khác đi ở đoàn sau?" data-action="update-post-review" data-field="lessons">${esc(pr.lessons || "")}</textarea>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Đánh giá Xe &amp; Tài xế (${esc(tour.contacts.busPlate || "chưa ghi biển số")})</label>
            <div class="stars">
              ${[1, 2, 3, 4, 5].map((n) => `
                <button type="button" class="star-btn ${(pr.vehicleRating || 0) >= n ? "on" : ""}" data-action="set-vehicle-rating" data-val="${n}" aria-label="${n} sao">★</button>
              `).join("")}
            </div>
          </div>
          <div class="field">
            <label>Nhận xét xe (máy lạnh, cốp, thái độ/đúng giờ)</label>
            <input type="text" class="input input-sm" value="${esc(pr.vehicleNotes || "")}" placeholder="VD: Xe mới, máy lạnh mát, bác tài rất đúng giờ" data-action="update-post-review" data-field="vehicleNotes">
          </div>
        </div>
      </section>

      <!-- 3. Full Auto-generated Personal Summary -->
      <section class="card">
        <div class="card-header" style="flex-wrap:wrap;margin-bottom:6px;">
          <h3 class="card-title">${icon("i-file", "icon-sm")} Bản tổng hợp cuối tour (Cá nhân)</h3>
          <div class="btn-row">
            <button type="button" class="btn btn-xs btn-primary" data-action="export-tour-html" data-id="${esc(tour.id)}">${icon("i-image", "icon-sm")} Xuất .html (kèm ảnh)</button>
            <button type="button" class="btn btn-xs" data-action="export-tour-json" data-id="${esc(tour.id)}">${icon("i-download", "icon-sm")} Xuất riêng tour (.json)</button>
            <button type="button" class="btn btn-xs" data-action="export-tour-md">${icon("i-download", "icon-sm")} Xuất .md</button>
            <button type="button" class="btn btn-xs" data-action="copy-tour-md">${icon("i-copy", "icon-sm")} Copy chữ</button>
          </div>
        </div>
        <p class="text-xs muted" style="margin:0 0 8px;">
          <strong>.html:</strong> nhấp đúp mở đọc hoặc in PDF (có đủ ảnh, không cần mở app) · <strong>.json:</strong> lưu riêng tour này (kèm ảnh, chi tiêu, nhóm) để nạp lại vào app bất cứ lúc nào · <strong>.md:</strong> bản chữ gọn để cất vào kho <code>TOUR CHECKER</code>.
        </p>
        <div class="summary-box">${esc(md)}</div>
      </section>
    `;
  }

  function renderVaultPhotos() {
    const ui = NK.ui;
    const { esc, icon } = NK.h;
    const allEntries = NK.store.collectPhotoEntries(ui.photoScope === "tour");
    const filtered = allEntries.filter((x) => {
      if (ui.photoFilter === "all") return true;
      if (ui.photoFilter === "meal") return x.category === "meal" || x.category === "rest";
      return x.category === ui.photoFilter;
    });

    return `
      <section class="card card-tight" style="margin-bottom:12px;">
        <div class="btn-row" style="justify-content:space-between;margin-bottom:8px;">
          <span class="fw-700 text-sm">${icon("i-image", "icon-sm")} Thư viện ảnh (${filtered.length})</span>
          <div class="btn-row">
            <button type="button" class="btn btn-xs ${ui.photoScope === "tour" ? "btn-primary" : ""}" data-action="photo-scope" data-val="tour">Tour hiện tại</button>
            <button type="button" class="btn btn-xs ${ui.photoScope === "all" ? "btn-primary" : ""}" data-action="photo-scope" data-val="all">Tất cả tour</button>
          </div>
        </div>
        <div class="chip-group">
          ${[
            ["all", "Tất cả"],
            ["hotel", "Khách sạn"],
            ["sight", "Tham quan"],
            ["meal", "Nhà hàng"],
            ["receipt", "Hóa đơn"],
            ["doc", "Tài liệu / Sự cố"]
          ].map(([k, lbl]) => `
            <button type="button" class="chip ${ui.photoFilter === k ? "selected" : ""}" data-action="photo-filter" data-val="${k}">${lbl}</button>
          `).join("")}
        </div>
      </section>

      ${filtered.length ? `
        <div class="photo-grid">
          ${filtered.map((p) => {
            const cached = NK.db.getCachedPhoto(p.id);
            return `
              <div class="photo-thumb">
                <div class="photo-thumb-img-wrap" data-action="open-lightbox" data-photo-id="${esc(p.id)}" data-caption="${esc(p.caption + " — " + p.source)}">
                  <img ${cached ? `src="${cached}" data-loaded="${esc(p.id)}"` : ""} data-photo-id="${esc(p.id)}" alt="${esc(p.caption)}">
                </div>
                <div style="padding:5px 7px;">
                  <div class="text-xs fw-600" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.caption)}</div>
                  <div style="font-size:10.5px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.source)}</div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : `
        <div class="empty-state" style="padding:28px;">
          <p style="margin:0;">Chưa có ảnh nào trong mục này. Mở bất kỳ điểm dừng, khách sạn hoặc khoản chi tiêu để chụp ảnh nhanh.</p>
        </div>
      `}
    `;
  }

  function renderVaultContacts() {
    const state = NK.store.getState();
    const ui = NK.ui;
    const { esc, icon } = NK.h;
    const contacts = state.trustedContacts || [];
    const cities = Array.from(new Set(contacts.map((c) => (c.city || "").trim()).filter(Boolean))).sort();
    const filtered = contacts.filter((c) => ui.contactCityFilter === "all" || (c.city || "").trim() === ui.contactCityFilter);

    return `
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-phone", "icon-sm")} Danh bạ địa phương tin cậy (${filtered.length})</h3>
          <button type="button" class="btn btn-xs btn-primary" data-action="open-add-contact">${icon("i-plus", "icon-sm")} Thêm</button>
        </div>
        ${cities.length ? `
          <div style="margin-bottom:8px;">
            <select class="select select-sm" style="width:auto;" data-action="contact-city">
              <option value="all">Mọi thành phố</option>
              ${cities.map((c) => `<option value="${esc(c)}" ${ui.contactCityFilter === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
        ${filtered.length ? filtered.map((c) => `
          <div class="contact-row">
            <div style="min-width:0;flex:1;">
              <div class="btn-row" style="gap:6px;">
                <span class="fw-700">${esc(c.name)}</span>
                ${c.role ? `<span class="badge">${esc(c.role)}</span>` : ""}
                ${c.city ? `<span class="badge">${esc(c.city)}</span>` : ""}
                ${c.rating ? `<span class="text-xs">${"★".repeat(c.rating)}</span>` : ""}
              </div>
              ${c.phone ? `<div class="text-sm num muted">${esc(c.phone)}</div>` : ""}
              ${c.note ? `<div class="text-xs muted">${esc(c.note)}</div>` : ""}
            </div>
            <div class="btn-row" style="gap:4px;">
              ${c.phone ? `<a class="btn btn-sm btn-primary" href="tel:${esc(c.phone.replace(/\s+/g, ""))}">${icon("i-phone", "icon-sm")} Gọi</a>` : ""}
              <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-contact" data-id="${esc(c.id)}" title="Xóa">×</button>
            </div>
          </div>
        `).join("") : `<p class="text-sm muted" style="margin:0;">Lưu SĐT những tài xế chạy tốt, nhân viên nhà hàng nhiệt tình, local guide hoặc phòng khám/nhà thuốc uy tín bạn từng gặp.</p>`}
      </section>

      <!-- Returning / VIP guests (#98) -->
      ${(() => {
        const vips = state.vipGuests || [];
        return `
          <details class="fold" style="margin-top:12px;">
            <summary>
              <span>${icon("i-users", "icon-sm")} <strong>Khách quen / VIP</strong> <span class="text-xs muted">· ${vips.length} khách</span></span>
            </summary>
            <div class="fold-body" style="padding-top:8px;">
              <form class="grid-3" data-action="add-vip-form" style="margin-bottom:8px;gap:6px;">
                <input type="text" name="name" class="input input-sm" placeholder="Tên khách (VD: Cô Lan)" required>
                <input type="tel" name="phone" class="input input-sm" placeholder="SĐT (tùy chọn)">
                <div class="input-group" style="gap:4px;">
                  <input type="text" name="note" class="input input-sm" placeholder="Sở thích / ghi chú" required>
                  <button type="submit" class="btn btn-sm btn-primary">+ Thêm</button>
                </div>
              </form>
              ${vips.length ? vips.map((v) => `
                <div class="contact-row">
                  <div class="text-sm"><strong>${esc(v.name)}</strong>${v.phone ? ` <span class="text-xs muted num">(${esc(v.phone)})</span>` : ""} — ${esc(v.note)}</div>
                  <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-vip" data-id="${esc(v.id)}" title="Xóa">×</button>
                </div>
              `).join("") : `<p class="text-xs muted" style="margin:0;">Lưu sở thích khách quen (chỗ ngồi, đồ uống, tuyến từng đi) để gặp lại nhớ ngay.</p>`}
            </div>
          </details>
        `;
      })()}
    `;
  }

  function renderVaultStats() {
    const state = NK.store.getState();
    const { esc, icon, fmtMoney, fmtSignedVnd, fmtDateShort } = NK.h;
    const tours = state.tours || [];
    const totalDays = tours.reduce((s, t) => s + (t.days ? t.days.length : 0), 0);
    const settledCount = tours.filter((t) => t.finance && t.finance.settled).length;
    let totalIncome = 0;
    let totalPersonal = 0;
    let totalTourOut = 0;

    tours.forEach((t) => {
      const fin = NK.store.calcFinance(t);
      totalIncome += fin.declaredIncomeVnd;
      totalPersonal += fin.personalOutVnd;
      totalTourOut += fin.tourOutVnd;
    });
    const totalNet = totalIncome - totalPersonal;
    const photoCount = NK.store.collectAllPhotoIds(state).length;

    const topHotels = (state.places || [])
      .filter((p) => p.type === "hotel" && (p.rating >= 4 || p.preference === "good"))
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .slice(0, 5);

    return `
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-bar-chart", "icon-sm")} Thống kê cá nhân tổng hợp</h3>
        </div>
        <div class="grid-3">
          <div class="stat-box">
            <div class="stat-label">Tổng số tour</div>
            <div class="stat-value">${tours.length} <span class="text-xs muted fw-600">(${totalDays} ngày)</span></div>
            <div class="stat-sub">Đã quyết toán: ${settledCount}/${tours.length}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Tổng thu nhập tour</div>
            <div class="stat-value pos">${fmtMoney(totalIncome, "VND")}</div>
            <div class="stat-sub">Chi đoàn: ${fmtMoney(totalTourOut, "VND")}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Lãi / Lỗ ròng (sau chi cá nhân)</div>
            <div class="stat-value ${totalNet >= 0 ? "pos" : "neg"}">${fmtSignedVnd(totalNet)}</div>
            <div class="stat-sub">Chi cá nhân: ${fmtMoney(totalPersonal, "VND")}</div>
          </div>
        </div>

        <div class="divider"></div>
        <div class="fw-700 text-sm" style="margin-bottom:6px;">Lịch sử các chuyến đi &amp; trạng thái quyết toán</div>
        ${tours.length ? tours.map((t) => {
          const fin = NK.store.calcFinance(t);
          return `
            <div class="contact-row">
              <div style="min-width:0;flex:1;cursor:pointer;" data-action="switch-tour" data-id="${esc(t.id)}">
                <div class="fw-600 text-sm">${esc(t.title)}</div>
                <div class="text-xs muted">${fmtDateShort(t.departureDate)} · ${t.days.length} ngày · Ròng: <span class="num">${fmtSignedVnd(fin.netAfterPersonalVnd)}</span></div>
              </div>
              <span class="badge ${t.finance.settled ? "badge-success" : "badge-warn"}">${t.finance.settled ? "Đã quyết toán" : "Chưa quyết toán"}</span>
            </div>
          `;
        }).join("") : `<p class="text-sm muted">Chưa có tour nào.</p>`}

        ${topHotels.length ? `
          <div class="divider"></div>
          <div class="fw-700 text-sm" style="margin-bottom:6px;">Khách sạn đánh giá cao</div>
          ${topHotels.map((h) => `
            <div class="text-sm" style="padding:3px 0;cursor:pointer;" data-action="open-place" data-id="${esc(h.id)}">
              • <strong>${esc(h.title)}</strong> ${h.city ? `(${esc(h.city)})` : ""} — ${h.rating ? "★".repeat(h.rating) : "Nên quay lại"}
            </div>
          `).join("")}
        ` : ""}
      </section>

      <!-- Backup & Restore -->
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-download", "icon-sm")} Sao lưu &amp; Khôi phục dữ liệu</h3>
          <span class="badge">${(state.places || []).length} điểm · ${photoCount} ảnh</span>
        </div>
        <p class="text-sm muted" style="margin-top:0;">
          Dữ liệu đang được lưu trực tiếp trên thiết bị này (<strong>${NK.db.isUsingFallback() ? "localStorage (dự phòng)" : "IndexedDB offline"}</strong>).
          Bạn nên định kỳ xuất 1 file <code>.json</code> cất vào Google Drive hoặc Zalo Cloud cá nhân để không bao giờ mất dữ liệu khi đổi máy.
        </p>
        <div class="field">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input type="checkbox" id="backup-include-photos" checked style="width:18px;height:18px;accent-color:var(--primary);">
            <span>Bao gồm toàn bộ ảnh đã chụp (${photoCount} ảnh) trong file sao lưu</span>
          </label>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary btn-sm" data-action="export-full-backup">${icon("i-download", "icon-sm")} Xuất file sao lưu (.json)</button>
          <label class="btn btn-sm" style="cursor:pointer;">
            ${icon("i-upload", "icon-sm")} Nhập / Khôi phục file (.json)
            <input type="file" accept=".json,application/json" class="sr-only" data-action="import-full-backup">
          </label>
          ${(() => {
            const meta = NK.db.getPreImportMeta ? NK.db.getPreImportMeta() : null;
            if (!meta || !meta.savedAt) return "";
            return `<button type="button" class="btn btn-sm btn-soft" data-action="restore-pre-import" title="Khôi phục bản tự chụp trước lần nhập JSON gần nhất">${icon("i-undo", "icon-sm")} Bản trước khi nhập (${esc(NK.h.fmtDateTime(meta.savedAt))})</button>`;
          })()}
        </div>
        <div class="field-hint">Tự động nhận diện cả 3 loại file <code>.json</code> và luôn <strong>tự chụp 1 bản dự phòng</strong> trước khi nhập/thay thế.</div>

        <div class="divider"></div>
        <div class="btn-row" style="justify-content:space-between;margin-bottom:8px;gap:6px;">
          <span id="storage-stats-line" class="text-xs muted">Đang lưu: ${tours.length} tour · ${(state.places || []).length} điểm Kho · ${photoCount} ảnh</span>
          <button type="button" class="btn btn-xs" data-action="cleanup-old-photos" title="Xóa ảnh cục bộ chỉ thuộc các tour đã kết thúc và đã quyết toán">${icon("i-trash", "icon-sm")} Dọn ảnh tour đã qua</button>
        </div>
        <div class="btn-row" style="justify-content:space-between;margin-bottom:8px;gap:6px;">
          <label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;font-weight:600;cursor:pointer;margin:0;">
            <input type="checkbox" ${state.largeText ? "checked" : ""} data-action="toggle-large-text" style="width:16px;height:16px;accent-color:var(--primary);">
            <span>Chế độ chữ to (115% — dễ đọc ngoài trời nắng)</span>
          </label>
        </div>
        <div class="btn-row" style="justify-content:space-between;">
          <div class="btn-row" style="gap:6px;">
            <span class="badge badge-primary">Phiên bản ${esc(NK.APP_VERSION || "v12")}</span>
            <button type="button" class="btn btn-xs" data-action="app-force-update">${icon("i-refresh", "icon-sm")} Cập nhật bản mới nhất</button>
          </div>
          <div class="btn-row" style="gap:6px;">
            <button type="button" class="btn btn-xs" data-action="load-sample-tour">Tải thêm tour mẫu</button>
            <button type="button" class="btn btn-xs btn-danger" data-action="reset-all-data">Xóa sạch toàn bộ dữ liệu</button>
          </div>
        </div>
        <div class="field-hint">Nút <strong>Cập nhật bản mới nhất</strong> chỉ xóa bộ nhớ đệm giao diện và tải lại — <strong>không</strong> làm mất tour, ảnh hay đăng nhập Supabase.</div>
      </section>

      <!-- Trash bin (30 days) -->
      ${(() => {
        const trash = state.trash || [];
        return `
          <details class="fold" style="margin-bottom:12px;">
            <summary>
              <span>${icon("i-trash", "icon-sm")} <strong>Thùng rác tạm (giữ 30 ngày)</strong> <span class="text-xs muted">· ${trash.length} mục</span></span>
            </summary>
            <div class="fold-body" style="padding-top:8px;">
              ${trash.length ? `
                <div style="margin-bottom:8px;">
                  ${trash.map((item) => `
                    <div class="contact-row">
                      <div style="min-width:0;flex:1;">
                        <div class="fw-600 text-sm"><span class="badge" style="margin-right:4px;">${item.kind === "tour" ? "Tour" : "Điểm Kho"}</span>${esc(item.label)}</div>
                        <div class="text-xs muted">${esc(item.meta || "")}${item.deletedAt ? ` · Xóa ${esc(NK.h.relativeTime(item.deletedAt))}` : ""}</div>
                      </div>
                      <div class="btn-row" style="gap:4px;flex-shrink:0;">
                        <button type="button" class="btn btn-xs btn-primary" data-action="trash-restore" data-id="${esc(item.id)}">Khôi phục</button>
                        <button type="button" class="btn btn-xs btn-danger" data-action="trash-delete" data-id="${esc(item.id)}">Xóa hẳn</button>
                      </div>
                    </div>
                  `).join("")}
                </div>
                <button type="button" class="btn btn-xs btn-danger" data-action="trash-empty">Dọn sạch thùng rác</button>
              ` : `<p class="text-xs muted" style="margin:0;">Thùng rác trống. Tour và điểm trong Kho khi xóa sẽ được giữ tạm 30 ngày tại đây.</p>`}
            </div>
          </details>
        `;
      })()}

      <!-- Cloud Sync (Supabase) -->
      <section class="card" id="sync-settings-card">
        ${renderSyncCardInner()}
      </section>
    `;
  }

  function renderSyncCardInner() {
    const { esc, icon } = NK.h;
    const sync = NK.sync;
    if (!sync) return "";
    const cfg = sync.loadConfig();
    const sess = sync.loadSession();
    const st = sync.getStatus();

    const badgeHtml = !st.signedIn
      ? `<span class="badge">Chưa kết nối</span>`
      : st.state === "syncing"
        ? `<span class="badge badge-primary">Đang đồng bộ...</span>`
        : st.state === "error"
          ? `<span class="badge badge-danger">Lỗi đồng bộ</span>`
          : !st.online
            ? `<span class="badge badge-warn">Đang offline</span>`
            : `<span class="badge badge-success">Đã kết nối</span>`;

    if (st.signedIn && sess && sess.user) {
      return `
        <div class="card-header">
          <h3 class="card-title">${icon("i-cloud", "icon-sm")} Đồng bộ Điện thoại ↔ Máy tính (Supabase)</h3>
          ${badgeHtml}
        </div>
        <div class="text-sm" style="margin-bottom:8px;">
          <div><strong>Tài khoản:</strong> ${esc(sess.user.email || "(đã đăng nhập)")}</div>
          <div class="text-xs muted" style="margin-top:2px;">${esc(st.message || "Dữ liệu & ảnh tự động đồng bộ an toàn theo tài khoản riêng của bạn.")}${st.pendingChanges ? ` · <strong>Đang chờ gửi: ${st.pendingChanges} thay đổi</strong>` : " · Đang chờ gửi: 0"}</div>
        </div>
        <div class="btn-row" style="margin-bottom:10px;">
          <button type="button" class="btn btn-sm btn-primary" data-action="sync-now" ${st.state === "syncing" ? "disabled" : ""}>${icon("i-refresh", "icon-sm")} Đồng bộ ngay</button>
          <button type="button" class="btn btn-sm" data-action="sync-copy-code">${icon("i-copy", "icon-sm")} Copy mã cấu hình sang máy khác</button>
        </div>
        <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;cursor:pointer;margin-bottom:4px;">
          <input type="checkbox" ${cfg.autoSync ? "checked" : ""} data-action="sync-toggle-auto" style="width:16px;height:16px;accent-color:var(--primary);">
          <span>Tự động đồng bộ sau 3 giây mỗi khi có thay đổi</span>
        </label>
        <details class="fold">
          <summary>Tùy chọn nâng cao (ghi đè / đăng xuất)</summary>
          <div class="fold-body" style="padding-top:10px;">
            <p class="text-xs muted" style="margin:0 0 8px;">Mặc định nút <strong>Đồng bộ ngay</strong> sẽ gộp thông minh 2 chiều (giữ bản mới hơn). Chỉ dùng 2 nút dưới khi bạn muốn ép 1 chiều:</p>
            <div class="btn-row">
              <button type="button" class="btn btn-xs" data-action="sync-push-force">${icon("i-upload", "icon-sm")} Đẩy máy này lên mây (ghi đè)</button>
              <button type="button" class="btn btn-xs" data-action="sync-pull-force">${icon("i-download", "icon-sm")} Tải từ mây về máy này (ghi đè)</button>
              <button type="button" class="btn btn-xs btn-danger" data-action="sync-sign-out">Đăng xuất</button>
            </div>
          </div>
        </details>
      `;
    }

    return `
      <div class="card-header">
        <h3 class="card-title">${icon("i-cloud", "icon-sm")} Đồng bộ Điện thoại ↔ Máy tính (Supabase)</h3>
        ${badgeHtml}
      </div>
      <p class="text-xs muted" style="margin:0 0 10px;">
        Đồng bộ tự động tour, kho điểm, checklist, chi tiêu và <strong>toàn bộ ảnh</strong> giữa điện thoại và máy tính bằng tài khoản Supabase miễn phí của riêng bạn (bảo mật Email/Mật khẩu + Row Level Security).
      </p>

      <div class="field">
        <label>Cài nhanh trên máy thứ 2 (dán mã <code>NKSYNC:...</code> copy từ máy kia)</label>
        <div class="input-group">
          <input type="text" id="sync-quick-code" class="input input-sm" placeholder="NKSYNC:...">
          <button type="button" class="btn btn-sm" data-action="sync-paste-code">Áp dụng mã</button>
        </div>
      </div>

      <form id="sync-auth-form" data-action="sync-auth-form">
        <div class="grid-2">
          <div class="field">
            <label for="sync-url">Project URL (Supabase)</label>
            <input type="url" id="sync-url" name="url" class="input input-sm" value="${esc(cfg.url)}" placeholder="https://xxxxx.supabase.co" autocomplete="off">
          </div>
          <div class="field">
            <label for="sync-key">Anon / Public Key</label>
            <input type="text" id="sync-key" name="anonKey" class="input input-sm" value="${esc(cfg.anonKey)}" placeholder="eyJ... hoặc sb_publishable_..." autocomplete="off">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label for="sync-email">Email đăng nhập của bạn</label>
            <input type="email" id="sync-email" name="email" class="input input-sm" value="${esc(cfg.email)}" placeholder="tenban@email.com">
          </div>
          <div class="field">
            <label for="sync-pass">Mật khẩu (tối thiểu 6 ký tự)</label>
            <input type="password" id="sync-pass" name="password" class="input input-sm" placeholder="••••••">
          </div>
        </div>
        <div class="btn-row" style="margin-top:10px;">
          <button type="button" class="btn btn-sm btn-primary" data-action="sync-sign-in">Đăng nhập &amp; Đồng bộ</button>
          <button type="button" class="btn btn-sm" data-action="sync-sign-up">Tạo tài khoản mới</button>
          <button type="button" class="btn btn-xs btn-ghost muted" data-action="sync-save-cfg">Chỉ lưu URL/Key</button>
        </div>
        ${st.state === "error" && st.message ? `<div class="alert-strip danger" style="margin-top:8px;"><div>${esc(st.message)}</div></div>` : ""}
      </form>

      <details class="fold">
        <summary>Hướng dẫn thiết lập Supabase miễn phí (3 phút, làm 1 lần)</summary>
        <div class="fold-body text-xs" style="padding-top:8px;line-height:1.6;">
          <div>1. Vào <strong>supabase.com</strong> → tạo 1 project miễn phí (chọn Region <strong>Singapore</strong> hoặc <strong>Hong Kong</strong>).</div>
          <div>2. Mở <strong>SQL Editor → New query</strong> → dán toàn bộ nội dung tệp <code>NHAT_KY_HDV/supabase-setup.sql</code> → bấm <strong>Run</strong>.</div>
          <div>3. (Tùy chọn) Vào <strong>Authentication → Providers → Email</strong> → tắt <em>Confirm email</em> để đăng ký dùng ngay.</div>
          <div>4. Vào <strong>Project Settings → API</strong> → copy <strong>Project URL</strong> và <strong>anon public key</strong> dán vào 2 ô trên.</div>
          <div>5. Nhập Email + Mật khẩu → bấm <strong>Tạo tài khoản mới</strong> (lần đầu) → bấm <strong>Copy mã cấu hình sang máy khác</strong> để dán sang điện thoại.</div>
        </div>
      </details>
    `;
  }

  function renderVault() {
    const sub = NK.ui.vaultSub;
    return `
      <div class="subtabs" role="tablist">
        <button type="button" class="subtab ${sub === "places" ? "active" : ""}" data-action="set-vault-sub" data-sub="places">Kho điểm</button>
        <button type="button" class="subtab ${sub === "summary" ? "active" : ""}" data-action="set-vault-sub" data-sub="summary">Tổng hợp tour</button>
        <button type="button" class="subtab ${sub === "photos" ? "active" : ""}" data-action="set-vault-sub" data-sub="photos">Thư viện ảnh</button>
        <button type="button" class="subtab ${sub === "contacts" ? "active" : ""}" data-action="set-vault-sub" data-sub="contacts">Danh bạ</button>
        <button type="button" class="subtab ${sub === "stats" ? "active" : ""}" data-action="set-vault-sub" data-sub="stats">Thống kê &amp; Lưu</button>
      </div>
      ${sub === "places" ? renderVaultPlaces()
        : sub === "summary" ? renderVaultSummary()
        : sub === "photos" ? renderVaultPhotos()
        : sub === "contacts" ? renderVaultContacts()
        : renderVaultStats()}
    `;
  }

  NK.views = NK.views || {};
  NK.views.renderVault = renderVault;
  NK.views.renderSyncCardInner = renderSyncCardInner;
})(window);
