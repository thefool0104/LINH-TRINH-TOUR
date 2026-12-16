/* ==========================================================================
   modals.js — Stop/Place editor, Tour manager, Search, Zalo, Diff, Lightbox
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});

  let editorCtx = null; // { mode: "stop"|"place", isNew, dayIndex, draft, syncToKb, pendingPhotoCaption }
  let tourCreateTab = "form"; // form | paste | json
  let parsedJsonPreview = null;

  function modalRoot(secondary) {
    return document.getElementById(secondary ? "secondary-modal-root" : "modal-root");
  }

  function closeModal(secondary) {
    const root = modalRoot(secondary);
    if (root) root.innerHTML = "";
    if (!secondary) {
      editorCtx = null;
      parsedJsonPreview = null;
    }
  }

  function closeAllModals() {
    closeModal(true);
    closeModal(false);
    closeLightbox();
  }

  function closeLightbox() {
    const lb = document.getElementById("lightbox-root");
    if (lb) lb.innerHTML = "";
  }

  async function openLightbox(photoId, caption) {
    const lb = document.getElementById("lightbox-root");
    if (!lb) return;
    const dataUrl = await NK.db.getPhoto(photoId);
    if (!dataUrl) {
      NK.h.toast("Không tìm thấy dữ liệu ảnh này.");
      return;
    }
    lb.innerHTML = `
      <div class="modal-backdrop lightbox-backdrop" data-action="close-lightbox">
        <div style="max-width:96vw;max-height:92dvh;display:flex;flex-direction:column;align-items:center;gap:10px;" data-stop-propagation="1">
          <img src="${dataUrl}" alt="${NK.h.esc(caption || "")}" style="max-width:94vw;max-height:80dvh;border-radius:10px;object-fit:contain;background:#000;">
          <div style="display:flex;align-items:center;gap:10px;color:#FFFFFF;font-size:14px;flex-wrap:wrap;justify-content:center;">
            <span>${NK.h.esc(caption || "")}</span>
            <button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.18);color:#FFFFFF;border:1px solid rgba(255,255,255,0.4);" data-action="annotate-photo" data-photo-id="${NK.h.esc(photoId)}" data-caption="${NK.h.esc(caption || "")}">${NK.h.icon("i-edit", "icon-sm")} Đánh dấu</button>
            <button type="button" class="btn btn-sm" style="background:#FFFFFF;color:#111;border:none;" data-action="close-lightbox">Đóng</button>
          </div>
        </div>
      </div>
    `;
  }

  function openAddressCard(stop) {
    const lb = document.getElementById("lightbox-root");
    if (!lb || !stop) return;
    const { esc, icon } = NK.h;
    lb.innerHTML = `
      <div class="address-card-overlay">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:13px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:0.05em;">Thẻ địa chỉ khách sạn</span>
          <button type="button" class="btn btn-sm" style="border-color:#0F172A;color:#0F172A;background:#FFF;" data-action="close-lightbox">Đóng</button>
        </div>
        <div class="address-card-content">
          ${stop.localName ? `<div class="address-card-local">${esc(stop.localName)}</div>` : ""}
          ${stop.localAddress ? `<div class="address-card-sub" style="font-weight:700;color:#0F172A;">${esc(stop.localAddress)}</div>` : ""}
          <div class="address-card-sub">${esc(stop.title)}</div>
          ${stop.address ? `<div class="address-card-sub" style="font-size:15px;color:#475569;">${esc(stop.address)}</div>` : ""}
          ${stop.phone ? `<a class="address-card-phone" href="tel:${esc(stop.phone.replace(/\s+/g, ""))}">${icon("i-phone")} ${esc(stop.phone)}</a>` : ""}
        </div>
        <div style="text-align:center;font-size:12.5px;color:#64748B;">
          Chụp màn hình thẻ này gửi cho khách cầm theo khi tự do buổi tối.
        </div>
      </div>
    `;
  }

  /* ---------- Stop / Place Detail Editor ---------- */
  function openStopEditor(mode, dayIndex, itemId, defaultType) {
    const store = NK.store;
    const h = NK.h;
    let draft;
    let isNew = false;

    if (mode === "place") {
      if (itemId) {
        const found = store.getState().places.find((p) => p.id === itemId);
        if (!found) return;
        draft = h.createEmptyStop(found.type, h.cloneDeep(found));
      } else {
        draft = h.createEmptyStop(defaultType || "sight");
        draft.id = h.uid("pl");
        isNew = true;
      }
    } else {
      const tour = store.getActiveTour();
      if (!tour) return;
      const day = tour.days[dayIndex];
      if (!day) return;
      if (itemId) {
        const found = day.stops.find((s) => s.id === itemId);
        if (!found) return;
        draft = h.createEmptyStop(found.type, h.cloneDeep(found));
      } else {
        draft = h.createEmptyStop(defaultType || "sight");
        isNew = true;
      }
    }

    editorCtx = {
      mode,
      isNew,
      dayIndex: dayIndex || 0,
      draft,
      syncToKb: mode === "place" ? true : (draft.type !== "transit"),
      pendingPhotoCaption: ""
    };
    renderStopEditor();
  }

  function syncDraftFromForm() {
    if (!editorCtx) return;
    const form = document.getElementById("stop-editor-form");
    if (!form) return;
    const d = editorCtx.draft;
    form.querySelectorAll("[data-df]").forEach((el) => {
      const f = el.getAttribute("data-df");
      if (el.type === "checkbox") {
        d[f] = el.checked;
      } else {
        d[f] = el.value;
      }
    });
    const tagsEl = form.querySelector("#df-tags-str");
    if (tagsEl) {
      d.tags = tagsEl.value.split(",").map((x) => x.trim()).filter(Boolean);
    }
    const syncEl = form.querySelector("#df-sync-kb");
    if (syncEl) editorCtx.syncToKb = syncEl.checked;
  }

  function renderStopEditor() {
    if (!editorCtx) return;
    const { esc, icon, relativeTime, singleMapLinks } = NK.h;
    const store = NK.store;
    const d = editorCtx.draft;
    const isPlace = editorCtx.mode === "place";
    const type = d.type;
    const kbMatch = (!isPlace && !editorCtx.isNew) || (!isPlace && d.title)
      ? store.findMatchingPlace(d)
      : null;
    const missingHotel = type === "hotel" ? store.getMissingHotelPhotos(d) : [];
    const maps = singleMapLinks(d);

    const allowedTypes = isPlace ? ["sight", "hotel", "meal", "rest", "flight"] : ["sight", "hotel", "meal", "rest", "flight", "transit"];
    const typeChips = allowedTypes.map((k) => {
      const m = NK.STOP_TYPES[k];
      return `<button type="button" class="chip ${type === k ? "selected" : ""}" data-action="ed-set-type" data-val="${k}">${icon(m.icon, "icon-sm")} ${esc(m.label)}</button>`;
    }).join("");

    const docChips = NK.DOC_OPTIONS.map((opt) => {
      const active = (d.docs || []).includes(opt);
      const cls = active ? ((opt === "Hộ chiếu gốc" || opt === "Visa") ? "selected-danger" : "selected") : "";
      return `<button type="button" class="chip ${cls}" data-action="ed-toggle-arr" data-field="docs" data-val="${esc(opt)}">${esc(opt)}</button>`;
    }).join("");

    const wcChips = NK.WC_OPTIONS.map((opt) => {
      const active = (d.wcTags || []).includes(opt);
      return `<button type="button" class="chip ${active ? "selected" : ""}" data-action="ed-toggle-arr" data-field="wcTags" data-val="${esc(opt)}">${esc(opt)}</button>`;
    }).join("");

    const ruleChips = (NK.RULE_TAG_OPTIONS || []).map((opt) => {
      const active = (d.ruleTags || []).includes(opt);
      return `<button type="button" class="chip ${active ? "selected" : ""}" style="font-size:11.5px;padding:3px 9px;" data-action="ed-toggle-arr" data-field="ruleTags" data-val="${esc(opt)}">${esc(opt)}</button>`;
    }).join("");

    const walkChips = NK.WALK_OPTIONS.map((opt) => `
      <button type="button" class="chip ${d.walkLevel === opt ? "selected" : ""}" data-action="ed-set-val" data-field="walkLevel" data-val="${esc(d.walkLevel === opt ? "" : opt)}">${esc(opt)}</button>
    `).join("");

    const photoSection = type !== "transit" ? `
      <div class="field" style="margin-top:12px;">
        <label>Ảnh thực tế (${(d.photos || []).length}) — tự nén nhẹ để xem nhanh offline</label>
        ${type === "hotel" && missingHotel.length ? `
          <div class="alert-strip" style="margin-top:0;margin-bottom:8px;">
            ${icon("i-camera", "icon-sm")}
            <div>
              <strong>Nhắc chụp ảnh khách sạn:</strong> bấm vào mục bên dưới để chụp và gắn chú thích tự động:
              <div class="btn-row" style="margin-top:6px;">
                ${missingHotel.map((lbl) => `
                  <button type="button" class="btn btn-xs" style="background:#FFF;color:#111;" data-action="ed-capture-labeled" data-caption="${esc(lbl)}">${icon("i-camera", "icon-sm")} ${esc(lbl)}</button>
                `).join("")}
              </div>
            </div>
          </div>
        ` : ""}
        <div class="btn-row" style="margin-bottom:8px;">
          <button type="button" class="btn btn-sm btn-primary" data-action="ed-trigger-camera">${icon("i-camera", "icon-sm")} Chụp ảnh nhanh</button>
          <button type="button" class="btn btn-sm" data-action="ed-trigger-gallery">${icon("i-image", "icon-sm")} Chọn từ máy</button>
          ${type === "meal" ? `<button type="button" class="btn btn-xs" data-action="ed-capture-labeled" data-caption="Mâm cơm thực tế">Chụp mâm cơm</button>` : ""}
          ${type === "sight" ? `<button type="button" class="btn btn-xs" data-action="ed-capture-labeled" data-caption="Góc chụp cả đoàn">Góc chụp đoàn</button>` : ""}
          ${type === "sight" ? `<button type="button" class="btn btn-xs" data-action="ed-capture-labeled" data-caption="Điểm đỗ xe / Tập trung">Chỗ đỗ xe</button>` : ""}
          <input type="file" id="ed-camera-input" accept="image/*" capture="environment" class="sr-only" data-action="ed-upload-photos">
          <input type="file" id="ed-gallery-input" accept="image/*" multiple class="sr-only" data-action="ed-upload-photos">
        </div>
        ${(d.photos || []).length ? `
          <div class="photo-grid">
            ${d.photos.map((p) => {
              const cached = NK.db.getCachedPhoto(p.id);
              return `
                <div class="photo-thumb">
                  <div class="photo-thumb-img-wrap" data-action="open-lightbox" data-photo-id="${esc(p.id)}" data-caption="${esc(p.caption || d.title)}">
                    <img ${cached ? `src="${cached}" data-loaded="${esc(p.id)}"` : ""} data-photo-id="${esc(p.id)}" alt="${esc(p.caption || "")}">
                    <button type="button" class="photo-del-btn" data-action="ed-del-photo" data-photo-id="${esc(p.id)}" title="Xóa ảnh">×</button>
                  </div>
                  <input type="text" class="photo-caption-input" value="${esc(p.caption || "")}" placeholder="Chú thích ngắn..." data-action="ed-photo-caption" data-photo-id="${esc(p.id)}">
                </div>
              `;
            }).join("")}
          </div>
        ` : ""}
      </div>
    ` : "";

    let typeSpecificCore = "";
    let typeSpecificMore = "";

    if (type === "sight") {
      typeSpecificCore = `
        <div class="field">
          <label>Thông tin ngắn ("30 giây cầm mic" trước khi tới điểm)</label>
          <textarea class="textarea" data-df="summary" placeholder="3 ý ngắn: Điểm này có gì đặc biệt? Cần nhắc khách điều gì?">${esc(d.summary)}</textarea>
        </div>
        <div class="field">
          <label>Giấy tờ cần mang</label>
          <div class="chip-group">${docChips}</div>
        </div>
        <div class="field">
          <label>Vị trí &amp; tình trạng nhà vệ sinh (WC)</label>
          <div class="chip-group" style="margin-bottom:6px;">${wcChips}</div>
          <input type="text" class="input input-sm" data-df="wcNote" value="${esc(d.wcNote)}" placeholder="VD: Bên trái cổng vào, miễn phí, nhiều buồng">
        </div>
        <div class="field">
          <label>Lưu ý đặc thù &amp; Điều cấm kỵ tại điểm</label>
          <div class="chip-group" style="margin-bottom:6px;">${ruleChips}</div>
          <textarea class="textarea" style="min-height:64px;" data-df="rules" placeholder="VD: Cấm mặc váy ngắn, cấm bật lửa/flycam, cấm chụp ảnh bên trong...">${esc(d.rules)}</textarea>
        </div>
        <div class="field">
          <label>Ghi chú cá nhân (để lần sau đọc lại nhớ ngay)</label>
          <textarea class="textarea" data-df="notes" placeholder="Kinh nghiệm thực tế, lối tắt, mẹo dẫn đoàn...">${esc(d.notes)}</textarea>
        </div>
      `;
      typeSpecificMore = `
        <div class="grid-2" style="margin-top:8px;">
          <div class="field">
            <label>Tên bản địa (nếu có)</label>
            <input type="text" class="input input-sm" data-df="localName" value="${esc(d.localName)}">
          </div>
          <div class="field">
            <label>Thành phố / Khu vực</label>
            <input type="text" class="input input-sm" data-df="city" value="${esc(d.city)}">
          </div>
        </div>
        <div class="field">
          <label>Địa chỉ</label>
          <input type="text" class="input input-sm" data-df="address" value="${esc(d.address)}">
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Thủ tục vào cổng / Đổi vé đoàn</label>
            <input type="text" class="input input-sm" data-df="ticketing" value="${esc(d.ticketing)}" placeholder="Cổng Đông/Tây? Đổi vé ở đâu? Có lối HDV riêng?">
          </div>
          <div class="field">
            <label>Trạng thái vé đặt trước</label>
            <select class="select select-sm" data-df="ticketStatus">
              ${(NK.TICKET_STATUS_OPTIONS || [""]).map((opt) => `<option value="${esc(opt)}" ${(d.ticketStatus || "") === opt ? "selected" : ""}>${opt ? esc(opt) : "-- Không áp dụng --"}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Giờ mở / đóng cửa (ngày nghỉ định kỳ)</label>
            <input type="text" class="input input-sm" data-df="hours" value="${esc(d.hours)}" placeholder="VD: 08:30–17:00, nghỉ thứ Hai">
          </div>
          <div class="field">
            <label>Giờ đẹp nhất nên có mặt (show/tàu/cáp)</label>
            <input type="text" class="input input-sm" data-df="bestTime" value="${esc(d.bestTime)}" placeholder="VD: Có mặt trước 40 phút">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Thời lượng tham quan TB</label>
            <input type="text" class="input input-sm" data-df="durationAvg" value="${esc(d.durationAvg)}" placeholder="VD: 1.5 – 2 tiếng (~3 km)">
          </div>
          <div class="field">
            <label>Mức độ đi bộ / bậc thang</label>
            <div class="chip-group">${walkChips}</div>
          </div>
        </div>
        <div class="field">
          <label>Lưu ý Người lớn tuổi &amp; Trẻ nhỏ</label>
          <input type="text" class="input input-sm" data-df="elderKids" value="${esc(d.elderKids)}" placeholder="Xe đẩy/xe lăn, ghế nghỉ, miễn/giảm vé trẻ <1m2, >60 tuổi...">
        </div>
        <div class="field">
          <label>Góc chụp ảnh tập thể cả đoàn (30–40 khách)</label>
          <input type="text" class="input input-sm" data-df="groupPhotoSpot" value="${esc(d.groupPhotoSpot)}" placeholder="Góc không ngược sáng, không chắn lối...">
        </div>
        <div class="field">
          <label>Chỗ ngồi chờ / Quán cà phê gần cổng</label>
          <input type="text" class="input input-sm" data-df="waitCafe" value="${esc(d.waitCafe)}" placeholder="Cho khách mệt ngồi đợi đoàn quay ra">
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Đặc sản / Mua sắm / Mẹo giá cả</label>
            <input type="text" class="input input-sm" data-df="shoppingTips" value="${esc(d.shoppingTips)}">
          </div>
          <div class="field">
            <label>Giá vé / Xe điện / Cáp treo thực tế</label>
            <input type="text" class="input input-sm" data-df="ticketPrices" value="${esc(d.ticketPrices)}">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Lưu ý theo mùa / thời tiết</label>
            <input type="text" class="input input-sm" data-df="seasonNote" value="${esc(d.seasonNote)}">
          </div>
          <div class="field">
            <label>Điểm thay thế dự phòng (Plan B)</label>
            <div class="input-group">
              <input type="text" class="input input-sm" data-df="planB" value="${esc(d.planB)}" placeholder="VD: Cung Vương Phủ nếu hết vé">
              ${!isPlace && !editorCtx.isNew && d.planB ? `<button type="button" class="btn btn-sm btn-soft" data-action="ed-swap-planb" title="Hoán đổi Plan B lên làm điểm chính">→ Đổi ngay</button>` : ""}
            </div>
          </div>
        </div>
        <div class="field">
          <label>Tủ gửi vali / Chỗ hút thuốc / Tiện ích thêm</label>
          <input type="text" class="input input-sm" data-df="luggageSmoking" value="${esc(d.luggageSmoking || "")}" placeholder="VD: Cấm hút thuốc toàn khu · Có tủ gửi đồ cổng Đông">
        </div>
        <div class="grid-2">
          <div class="field">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" data-df="isPlanB" ${d.isPlanB ? "checked" : ""} style="width:17px;height:17px;accent-color:var(--primary);">
              <span>Đánh dấu là <strong>Điểm dự phòng (Plan B)</strong></span>
            </label>
          </div>
          <div class="field">
            <label>Shopping bắt buộc — số phút tối thiểu</label>
            <div class="input-group" style="align-items:center;">
              <button type="button" class="chip ${(d.tags || []).some((x) => /shopping/i.test(x)) ? "selected" : ""}" data-action="ed-toggle-shopping">Shopping</button>
              <input type="number" class="input input-sm num" min="10" max="240" data-df="shopMinMins" value="${Number(d.shopMinMins) || 60}" style="max-width:90px;">
              <span class="text-xs muted">phút</span>
            </div>
          </div>
        </div>
      `;
    } else if (type === "hotel") {
      typeSpecificCore = `
        <div class="grid-2">
          <div class="field">
            <label>Tên khách sạn (bản địa / tiếng Anh)</label>
            <input type="text" class="input input-sm" data-df="localName" value="${esc(d.localName)}" placeholder="Dùng để in trên Thẻ địa chỉ">
          </div>
          <div class="field">
            <label>Khoảng cách tới trung tâm</label>
            <input type="text" class="input input-sm" data-df="distanceCenter" value="${esc(d.distanceCenter)}" placeholder="VD: ~8 km (~20 phút xe)">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Địa chỉ bản địa (cho taxi đọc)</label>
            <input type="text" class="input input-sm" data-df="localAddress" value="${esc(d.localAddress)}">
          </div>
          <div class="field">
            <label>SĐT Lễ tân</label>
            <div class="input-group">
              <input type="tel" class="input input-sm" data-df="phone" value="${esc(d.phone)}" placeholder="Số điện thoại lễ tân">
              ${d.phone ? `<a class="btn btn-sm" href="tel:${esc(d.phone.replace(/\s+/g, ""))}">${icon("i-phone", "icon-sm")}</a>` : ""}
            </div>
          </div>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>Wi-Fi / Mật khẩu (tự chèn Zalo)</label>
            <input type="text" class="input input-sm" data-df="hotelWifi" value="${esc(d.hotelWifi || "")}" placeholder="VD: Hotel_5G / 88888888">
          </div>
          <div class="field">
            <label>Giờ &amp; tầng ăn sáng</label>
            <input type="text" class="input input-sm" data-df="hotelBreakfast" value="${esc(d.hotelBreakfast || "")}" placeholder="VD: 06:30–09:30 · Tầng 2">
          </div>
          <div class="field">
            <label>Giờ trả phòng (Check-out)</label>
            <input type="text" class="input input-sm" data-df="hotelCheckout" value="${esc(d.hotelCheckout || "")}" placeholder="VD: 12:00">
          </div>
        </div>
        <div class="field">
          <label>Đặc điểm nhanh của khách sạn</label>
          <div class="chip-group">
            ${(NK.HOTEL_FEATURE_OPTIONS || []).map((opt) => `<button type="button" class="chip ${(d.hotelFeatures || []).includes(opt) ? "selected" : ""}" style="font-size:11.5px;padding:3px 9px;" data-action="ed-toggle-arr" data-field="hotelFeatures" data-val="${esc(opt)}">${esc(opt)}</button>`).join("")}
          </div>
        </div>
        <div class="grid-3">
          <div class="field"><label>Phòng HDV</label><input type="text" class="input input-sm" data-df="roomHdv" value="${esc(d.roomHdv || "")}" placeholder="VD: 508"></div>
          <div class="field"><label>Phòng Local Guide</label><input type="text" class="input input-sm" data-df="roomLocal" value="${esc(d.roomLocal || "")}" placeholder="VD: 509"></div>
          <div class="field"><label>Phòng Tài xế</label><input type="text" class="input input-sm" data-df="roomDriver" value="${esc(d.roomDriver || "")}" placeholder="VD: 204"></div>
        </div>
        <div class="field">
          <label>Dặn dò của khách sạn đối với khách</label>
          <textarea class="textarea" data-df="hotelGuestNotes" placeholder="Giờ ăn sáng, mật khẩu Wi-Fi, thẻ từ, tiền cọc phòng, City Tax, thang máy, bàn chải...">${esc(d.hotelGuestNotes)}</textarea>
        </div>
        <div class="grid-2">
          <div class="field">
            <label style="color:var(--success);">Ưu thế (Ưu điểm)</label>
            <textarea class="textarea" style="min-height:68px;" data-df="pros" placeholder="Phòng rộng, sạch, ăn sáng ngon, gần trung tâm...">${esc(d.pros)}</textarea>
          </div>
          <div class="field">
            <label style="color:var(--danger);">Khuyết điểm</label>
            <textarea class="textarea" style="min-height:68px;" data-df="cons" placeholder="Thang máy chậm, cách âm kém, xa trung tâm...">${esc(d.cons)}</textarea>
          </div>
        </div>
        <div class="btn-row" style="margin-bottom:4px;">
          <button type="button" class="btn btn-sm" data-action="ed-show-address-card">${icon("i-maximize", "icon-sm")} Hiện thẻ địa chỉ cỡ lớn</button>
        </div>
      `;
      typeSpecificMore = `
        <div class="grid-2" style="margin-top:8px;">
          <div class="field">
            <label>Thành phố / Khu vực</label>
            <input type="text" class="input input-sm" data-df="city" value="${esc(d.city)}" placeholder="Để lọc & so sánh khách sạn cùng TP">
          </div>
          <div class="field">
            <label>Địa chỉ tiếng Việt / tiếng Anh</label>
            <input type="text" class="input input-sm" data-df="address" value="${esc(d.address)}">
          </div>
        </div>
        <div class="field">
          <label>Quanh đây buổi tối có gì? (ăn uống, chợ đêm, siêu thị, hiệu thuốc)</label>
          <input type="text" class="input input-sm" data-df="nearbyEvening" value="${esc(d.nearbyEvening)}">
        </div>
        <div class="field">
          <label>Lưu ý theo mùa (máy sưởi / điều hòa)</label>
          <input type="text" class="input input-sm" data-df="seasonNote" value="${esc(d.seasonNote)}">
        </div>
        <div class="field">
          <label>Ghi chú cá nhân khác</label>
          <textarea class="textarea" style="min-height:60px;" data-df="notes">${esc(d.notes)}</textarea>
        </div>
      `;
    } else if (type === "meal" || type === "rest") {
      typeSpecificCore = `
        <div class="field">
          <label>${type === "rest" ? "Đồ ăn / Cà phê / Mức độ sạch sẽ" : "Khẩu vị & Tốc độ lên món"}</label>
          <div class="chip-group" style="margin-bottom:6px;">
            ${(NK.TASTE_OPTIONS || []).map((opt) => `<button type="button" class="chip ${d.tasteTag === opt ? "selected" : ""}" style="font-size:11.5px;padding:3px 9px;" data-action="ed-set-val" data-field="tasteTag" data-val="${esc(d.tasteTag === opt ? "" : opt)}">${esc(opt)}</button>`).join("")}
          </div>
          <textarea class="textarea" data-df="tasteSpeed" placeholder="${type === "rest" ? "Có cà phê, đồ ăn nóng không? Sạch sẽ không?" : "Hợp khẩu vị khách Việt không? Lên món nhanh/chậm? Món nào nên dặn bếp?"}">${esc(d.tasteSpeed)}</textarea>
        </div>
        <div class="field">
          <label>Tình trạng nhà vệ sinh (WC) cho đoàn</label>
          <div class="chip-group" style="margin-bottom:6px;">${wcChips}</div>
          <input type="text" class="input input-sm" data-df="wcNote" value="${esc(d.wcNote)}" placeholder="Số buồng, vị trí, có đủ cho đoàn 30–40 khách không?">
        </div>
        <div class="field">
          <label>Chỗ đỗ xe &amp; Bữa ăn riêng cho HDV / Tài xế</label>
          <input type="text" class="input input-sm" data-df="parkingStaff" value="${esc(d.parkingStaff)}" placeholder="Xe 45 chỗ vào được không? Có phòng riêng / mâm nội bộ?">
        </div>
        <div class="field">
          <label>Ghi chú cá nhân</label>
          <textarea class="textarea" style="min-height:60px;" data-df="notes">${esc(d.notes)}</textarea>
        </div>
      `;
      typeSpecificMore = `
        <div class="grid-3" style="margin-top:8px;">
          <div class="field">
            <label>Tên bản địa</label>
            <input type="text" class="input input-sm" data-df="localName" value="${esc(d.localName)}">
          </div>
          <div class="field">
            <label>Thành phố / Tuyến đường</label>
            <input type="text" class="input input-sm" data-df="city" value="${esc(d.city)}">
          </div>
          <div class="field">
            <label>SĐT liên hệ</label>
            <input type="tel" class="input input-sm" data-df="phone" value="${esc(d.phone)}">
          </div>
        </div>
        <div class="field">
          <label>Địa chỉ</label>
          <input type="text" class="input input-sm" data-df="address" value="${esc(d.address)}">
        </div>
      `;
    } else if (type === "flight") {
      const makerChips = NK.AIRCRAFT_MAKERS.map((opt) => `
        <button type="button" class="chip ${d.aircraftMaker === opt ? "selected" : ""}" data-action="ed-set-val" data-field="aircraftMaker" data-val="${esc(d.aircraftMaker === opt ? "" : opt)}">${esc(opt)}</button>
      `).join("");
      const mealChips = NK.FLIGHT_MEAL_OPTIONS.map((opt) => `
        <button type="button" class="chip ${d.mealType === opt ? "selected" : ""}" data-action="ed-set-val" data-field="mealType" data-val="${esc(d.mealType === opt ? "" : opt)}">${esc(opt)}</button>
      `).join("");
      const seatChips = NK.SEAT_COMFORT_OPTIONS.map((opt) => `
        <button type="button" class="chip ${d.seatComfort === opt ? "selected" : ""}" data-action="ed-set-val" data-field="seatComfort" data-val="${esc(d.seatComfort === opt ? "" : opt)}">${esc(opt)}</button>
      `).join("");
      const svcChips = NK.FLIGHT_SERVICE_OPTIONS.map((opt) => {
        const active = (d.flightServices || []).includes(opt);
        return `<button type="button" class="chip ${active ? "selected" : ""}" data-action="ed-toggle-arr" data-field="flightServices" data-val="${esc(opt)}">${esc(opt)}</button>`;
      }).join("");

      typeSpecificCore = `
        <div class="grid-3">
          <div class="field">
            <label>Hãng bay</label>
            <input type="text" class="input input-sm" data-df="airline" value="${esc(d.airline)}" placeholder="VD: Air China (CA)">
          </div>
          <div class="field">
            <label>Số hiệu chuyến bay</label>
            <input type="text" class="input input-sm" data-df="flightNo" value="${esc(d.flightNo)}" placeholder="VD: CA884">
          </div>
          <div class="field">
            <label>Nhà ga (T1/T2)</label>
            <input type="text" class="input input-sm" data-df="terminal" value="${esc(d.terminal)}" placeholder="VD: T2 Quốc tế">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Cửa ra tàu bay (Gate)</label>
            <input type="text" class="input input-sm" data-df="flightGate" value="${esc(d.flightGate || "")}" placeholder="VD: E12">
          </div>
          <div class="field">
            <label>Băng chuyền hành lý (Belt)</label>
            <input type="text" class="input input-sm" data-df="flightBelt" value="${esc(d.flightBelt || "")}" placeholder="VD: Belt 4">
          </div>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>Mã đặt chỗ (PNR)</label>
            <input type="text" class="input input-sm" data-df="flightPnr" value="${esc(d.flightPnr || "")}" placeholder="VD: ABC123" style="text-transform:uppercase;">
          </div>
          <div class="field">
            <label>Giờ đóng quầy</label>
            <input type="text" class="input input-sm num" data-df="flightCheckinClose" value="${esc(d.flightCheckinClose || "")}" placeholder="VD: 22:45">
          </div>
          <div class="field">
            <label>Giờ lên bay (Boarding)</label>
            <input type="text" class="input input-sm num" data-df="flightBoarding" value="${esc(d.flightBoarding || "")}" placeholder="VD: 23:05">
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Hành lý ký gửi (kg / kiện / kích thước)</label>
            <input type="text" class="input input-sm" data-df="baggageChecked" value="${esc(d.baggageChecked)}" placeholder="VD: 23 kg (1 kiện ≤ 158 cm)">
          </div>
          <div class="field">
            <label>Hành lý xách tay (kg / kiện)</label>
            <input type="text" class="input input-sm" data-df="baggageCarry" value="${esc(d.baggageCarry)}" placeholder="VD: 5 kg (1 kiện)">
          </div>
        </div>
        ${d.baggage && !d.baggageChecked && !d.baggageCarry ? `<div class="text-xs muted" style="margin:-6px 0 10px;">Ghi chú hành lý cũ: ${esc(d.baggage)}</div>` : ""}
        <div class="grid-2">
          <div class="field">
            <label>Loại máy bay</label>
            <div class="chip-group" style="margin-bottom:6px;">${makerChips}</div>
            <input type="text" class="input input-sm" data-df="aircraftModel" value="${esc(d.aircraftModel)}" placeholder="Đời máy bay (VD: A321, B787-9, A350...)">
          </div>
          <div class="field">
            <label>Chỗ ngồi &amp; độ rộng thoải mái</label>
            <div class="chip-group" style="margin-bottom:6px;">${seatChips}</div>
            <input type="text" class="input input-sm" data-df="seatNote" value="${esc(d.seatNote)}" placeholder="VD: Sơ đồ 3-3, hàng thoát hiểm rộng...">
          </div>
        </div>
        <div class="field">
          <label>Suất ăn trên máy bay</label>
          <div class="chip-group" style="margin-bottom:6px;">${mealChips}</div>
          <input type="text" class="input input-sm" data-df="mealNote" value="${esc(d.mealNote)}" placeholder="VD: Cơm gà/mì bò nóng, có bánh mì, dễ ăn hay không...">
        </div>
        <div class="field">
          <label>Phục vụ trên bay gồm những gì?</label>
          <div class="chip-group" style="margin-bottom:6px;">${svcChips}</div>
          <input type="text" class="input input-sm" data-df="flightServiceNote" value="${esc(d.flightServiceNote)}" placeholder="Thái độ tiếp viên, dịch vụ bổ sung...">
        </div>
        <div class="field">
          <label>Ưu đãi hạng Thương gia / Thẻ thành viên</label>
          <textarea class="textarea" style="min-height:60px;" data-df="businessPerks" placeholder="Phòng chờ Lotus/VIP, ký gửi thêm, ưu tiên check-in/lên máy bay, nâng hạng...">${esc(d.businessPerks)}</textarea>
        </div>
      `;
      typeSpecificMore = `
        <div class="field" style="margin-top:8px;">
          <label>Giấy tờ cần mang</label>
          <div class="chip-group">${docChips}</div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Vị trí hoàn thuế (Tax Refund)</label>
            <input type="text" class="input input-sm" data-df="taxRefund" value="${esc(d.taxRefund)}">
          </div>
          <div class="field">
            <label>Phòng chờ / Gửi vali / Hút thuốc</label>
            <input type="text" class="input input-sm" data-df="luggageSmoking" value="${esc(d.luggageSmoking || "")}" placeholder="VD: Phòng chờ tầng 3, gửi vali cổng D">
          </div>
        </div>
        <div class="field">
          <label>Thủ tục sân bay (XNC, vân tay, tàu nội khu...)</label>
          <textarea class="textarea" style="min-height:54px;" data-df="airportProc" placeholder="VD: Máy lấy vân tay bên trái, đi tàu điện sang khu E mất 10p...">${esc(d.airportProc || "")}</textarea>
        </div>
        <div class="field">
          <label>Tóm tắt / Quầy check-in / Điểm hẹn</label>
          <textarea class="textarea" data-df="summary">${esc(d.summary)}</textarea>
        </div>
        <div class="field">
          <label>Lưu ý an ninh / Hải quan</label>
          <div class="chip-group" style="margin-bottom:6px;">${ruleChips}</div>
          <textarea class="textarea" style="min-height:60px;" data-df="rules">${esc(d.rules)}</textarea>
        </div>
        <div class="field">
          <label>Ghi chú cá nhân khác</label>
          <textarea class="textarea" style="min-height:60px;" data-df="notes">${esc(d.notes)}</textarea>
        </div>
      `;
    } else if (type === "medical") {
      typeSpecificCore = `
        <div class="grid-2">
          <div class="field"><label>Thành phố / Khu vực</label><input type="text" class="input input-sm" data-df="city" value="${esc(d.city)}" placeholder="VD: Bắc Kinh"></div>
          <div class="field"><label>SĐT liên hệ / Cấp cứu</label><input type="tel" class="input input-sm" data-df="phone" value="${esc(d.phone)}"></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Địa chỉ</label><input type="text" class="input input-sm" data-df="address" value="${esc(d.address)}"></div>
          <div class="field"><label>Địa chỉ bản địa (cho taxi đọc)</label><input type="text" class="input input-sm" data-df="localAddress" value="${esc(d.localAddress)}"></div>
        </div>
        <div class="field"><label>Giờ mở cửa (VD: 24/24)</label><input type="text" class="input input-sm" data-df="hours" value="${esc(d.hours)}" placeholder="VD: Mở 24/24"></div>
        <div class="field"><label>Ghi chú (hiệu thuốc / bệnh viện)</label><textarea class="textarea" data-df="notes" placeholder="Có nói tiếng Anh không? Gần khách sạn nào? Nhận bảo hiểm?...">${esc(d.notes)}</textarea></div>
      `;
    } else if (type === "transit") {
      typeSpecificCore = `
        <div class="grid-3">
          <div class="field">
            <label>Quãng đường</label>
            <input type="text" class="input input-sm" data-df="distance" value="${esc(d.distance)}" placeholder="VD: ~140 km">
          </div>
          <div class="field">
            <label>Thời lượng dự kiến</label>
            <input type="text" class="input input-sm" data-df="duration" value="${esc(d.duration)}" placeholder="VD: ~3 tiếng">
          </div>
          <div class="field">
            <label>Chạy xe thực tế</label>
            <input type="text" class="input input-sm" data-df="actualDrive" value="${esc(d.actualDrive || "")}" placeholder="VD: 2h45">
          </div>
        </div>
        <div class="field">
          <label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer;">
            <input type="checkbox" data-df="noWcStretch" ${d.noWcStretch ? "checked" : ""} style="width:16px;height:16px;accent-color:var(--primary);">
            <span>Chặng dài <strong>không có trạm dừng WC</strong> (nhắc khách đi trước khi lên xe)</span>
          </label>
        </div>
        <div class="field">
          <label>Ghi chú cung đường</label>
          <textarea class="textarea" data-df="summary">${esc(d.summary)}</textarea>
        </div>
        <div class="field">
          <label>Gợi ý dừng WC</label>
          <input type="text" class="input input-sm" data-df="wcNote" value="${esc(d.wcNote)}">
        </div>
      `;
    }

    const ratingBlock = ["sight", "hotel", "meal", "rest", "flight", "medical"].includes(type) ? `
      <div class="field" style="margin-top:8px;">
        <label>Thời tiết thực tế (tùy chọn)</label>
        <div class="chip-group">
          ${(NK.WEATHER_OPTIONS || []).map((w) => `<button type="button" class="chip ${d.weather === w ? "selected" : ""}" style="font-size:11.5px;padding:3px 9px;" data-action="ed-set-val" data-field="weather" data-val="${esc(d.weather === w ? "" : w)}">${esc(w)}</button>`).join("")}
        </div>
      </div>
      <div class="field">
        <label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer;">
          <input type="checkbox" data-df="isLessonStar" ${d.isLessonStar ? "checked" : ""} style="width:16px;height:16px;accent-color:var(--primary);">
          <span>Gắn dấu <strong>★ Rút kinh nghiệm</strong> (tự gom vào trang tóm tắt cuối tour)</span>
        </label>
      </div>
      <div class="grid-2" style="margin-top:8px;">
        <div class="field">
          <label>Chấm điểm cá nhân</label>
          <div class="stars">
            ${[1, 2, 3, 4, 5].map((n) => `
              <button type="button" class="star-btn ${(d.rating || 0) >= n ? "on" : ""}" data-action="ed-set-rating" data-val="${n}">★</button>
            `).join("")}
            ${d.rating ? `<button type="button" class="btn btn-xs btn-ghost muted" data-action="ed-set-rating" data-val="0">Xóa</button>` : ""}
          </div>
        </div>
        <div class="field">
          <label>Nhãn cá nhân</label>
          <div class="chip-group">
            <button type="button" class="chip ${d.preference === "good" ? "selected-success" : ""}" data-action="ed-set-val" data-field="preference" data-val="${d.preference === "good" ? "" : "good"}">Nên quay lại</button>
            <button type="button" class="chip ${d.preference === "avoid" ? "selected-danger" : ""}" data-action="ed-set-val" data-field="preference" data-val="${d.preference === "avoid" ? "" : "avoid"}">Cần né</button>
          </div>
        </div>
      </div>
      <div class="field">
        <label for="df-tags-str">Thẻ tìm kiếm (Tags, ngăn cách bằng dấu phẩy)</label>
        <input type="text" id="df-tags-str" class="input input-sm" value="${esc((d.tags || []).join(", "))}" placeholder="VD: UNESCO, An ninh chặt, Bắc Kinh">
      </div>
    ` : "";

    const pins = NK.h.getStopPins(d);
    const defaultPinLabel = type === "hotel" ? "Cửa khách sạn" : "Cổng vào";
    const gpsBlock = type !== "transit" ? `
      <div class="pin-box">
        <div class="card-header" style="margin-bottom:6px;">
          <span class="fw-700 text-sm">${icon("i-map-pin", "icon-sm")} Bản đồ &amp; Ghim vị trí (${pins.length})</span>
          <div class="btn-row" style="gap:4px;">
            ${maps.google ? `<a class="btn btn-xs ${maps.isPinned ? "btn-soft" : ""}" href="${esc(maps.google)}" target="_blank" rel="noopener">${maps.isPinned ? "Google (ghim)" : "Tìm Google"}</a>` : ""}
            ${maps.amap ? `<a class="btn btn-xs ${maps.isPinned ? "btn-soft" : ""}" href="${esc(maps.amap)}" target="_blank" rel="noopener">${maps.isPinned ? "Amap (ghim)" : "Tìm Amap"}</a>` : ""}
            ${(maps.google || maps.amap) ? `<button type="button" class="btn btn-xs" data-action="ed-copy-map-link" title="Copy link bản đồ gửi nhóm Zalo">${icon("i-copy", "icon-sm")} Copy link</button>` : ""}
          </div>
        </div>

        <div class="chip-group" style="margin-bottom:6px;">
          ${NK.PIN_LABEL_OPTIONS.map((lbl) => `
            <button type="button" class="chip" style="padding:3px 9px;font-size:11.5px;" data-action="ed-pin-label-chip" data-val="${esc(lbl)}">${esc(lbl)}</button>
          `).join("")}
        </div>
        <div class="input-group" style="margin-bottom:8px;">
          <input type="text" id="ed-pin-label" class="input input-sm" value="${esc(defaultPinLabel)}" placeholder="Nhãn ghim (VD: Chỗ xe đỗ cổng sau)">
          <button type="button" class="btn btn-sm btn-primary" data-action="ed-pin-gps">${icon("i-map-pin", "icon-sm")} Ghim vị trí đang đứng</button>
        </div>

        ${pins.length ? `
          <div style="margin-bottom:8px;">
            ${pins.map((p) => {
              const lk = NK.h.pinMapLinks(p.lat, p.lng, `${d.localName || d.title || ""} - ${p.label}`.replace(/^\s*-\s*/, ""));
              return `
                <div class="pin-row">
                  <div style="min-width:0;">
                    <div class="fw-600 text-sm">${esc(p.label)}</div>
                    <div class="text-xs muted num">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div>
                  </div>
                  <div class="btn-row" style="gap:4px;">
                    <a class="btn btn-xs btn-soft" href="${esc(lk.google)}" target="_blank" rel="noopener">Google</a>
                    <a class="btn btn-xs btn-soft" href="${esc(lk.amap)}" target="_blank" rel="noopener">Amap</a>
                    <a class="btn btn-xs" href="${esc(lk.amapDir)}" target="_blank" rel="noopener" title="Chỉ đường bằng Amap (xe ô tô)">Dẫn đường</a>
                    <button type="button" class="btn btn-xs btn-ghost muted" data-action="ed-del-pin" data-pin-id="${esc(p.id)}" title="Xóa ghim">×</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        ` : `<div class="text-xs muted" style="margin-bottom:8px;">Chưa có ghim GPS nào. Khi tới nơi bấm <strong>Ghim vị trí đang đứng</strong> (hỗ trợ chuẩn <code>wgs84</code> cho Amap để không lệch tọa độ ở Trung Quốc).</div>`}

        <div class="input-group">
          <input type="text" id="ed-pin-paste" class="input input-sm" placeholder="Hoặc dán tọa độ (39.9163, 116.3972) / link Google Maps, Amap...">
          <button type="button" class="btn btn-sm" data-action="ed-pin-paste">Thêm ghim</button>
        </div>
      </div>
    ` : "";

    const statusBar = !isPlace ? `
      <div class="grid-3" style="margin-bottom:10px;">
        <div class="field">
          <label>Trạng thái</label>
          <select class="select select-sm" data-df="status">
            ${Object.entries(NK.STOP_STATUSES).map(([k, v]) => `<option value="${k}" ${d.status === k ? "selected" : ""}>${esc(v.label)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Giờ dự kiến</label>
          <input type="text" class="input input-sm num" data-df="time" value="${esc(d.time)}" placeholder="VD: 08:30">
        </div>
        <div class="field">
          <label>Giờ thực tế (tự ghi khi đổi trạng thái)</label>
          <div class="input-group">
            <input type="text" class="input input-sm num" data-df="actualStartTime" value="${esc(d.actualStartTime)}" placeholder="Đến">
            <input type="text" class="input input-sm num" data-df="actualEndTime" value="${esc(d.actualEndTime)}" placeholder="Xong">
          </div>
        </div>
      </div>
    ` : "";

    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel modal-lg" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">${editorCtx.isNew ? (isPlace ? "Thêm vào Kho cá nhân" : "Thêm điểm dừng mới") : esc(d.title || "Chi tiết điểm")}</h2>
            <div class="btn-row" style="gap:4px;">
              ${!isPlace && (type === "flight" || d.time) ? `<button type="button" class="btn btn-xs" data-action="ed-export-ics" title="Xuất file lịch (.ics) để điện thoại tự báo thức">${icon("i-calendar", "icon-sm")} .ics</button>` : ""}
              ${!editorCtx.isNew && type !== "transit" ? `<button type="button" class="btn btn-xs" data-action="ed-copy-stop" title="Copy nhanh gửi công ty/đồng nghiệp">${icon("i-copy", "icon-sm")} Copy</button>` : ""}
              <button type="button" class="icon-btn" data-action="close-modal" aria-label="Đóng">${icon("i-x")}</button>
            </div>
          </div>

          <form id="stop-editor-form" class="modal-body" data-action="ed-save-form">
            ${kbMatch && kbMatch.id !== d.placeId ? `
              <div class="alert-strip info" style="margin-top:0;margin-bottom:12px;justify-content:space-between;align-items:center;">
                <div>
                  <strong>Tìm thấy trong Kho cá nhân:</strong> "${esc(kbMatch.title)}" (cập nhật ${esc(relativeTime(kbMatch.updatedAt))}, ${(kbMatch.photos || []).length} ảnh).
                </div>
                <button type="button" class="btn btn-xs btn-primary" data-action="ed-apply-kb" data-place-id="${esc(kbMatch.id)}">Nạp ghi chú cũ</button>
              </div>
            ` : ""}

            <div class="field">
              <div class="btn-row" style="justify-content:space-between;margin-bottom:4px;">
                <label style="margin:0;">Loại điểm</label>
                ${editorCtx.isNew && !isPlace && (store.getState().places || []).length ? `<button type="button" class="btn btn-xs btn-soft" data-action="ed-pick-from-kb">${icon("i-archive", "icon-sm")} Chọn từ Kho của tôi</button>` : ""}
              </div>
              <div class="chip-group">${typeChips}</div>
            </div>

            <div class="field">
              <label for="df-title">Tên điểm / Tiêu đề *</label>
              <input type="text" id="df-title" class="input fw-600" data-df="title" value="${esc(d.title)}" placeholder="VD: Cố Cung, Khách sạn ABC..." required>
            </div>

            ${statusBar}
            ${typeSpecificCore}
            ${photoSection}
            ${gpsBlock}

            ${typeSpecificMore || ratingBlock ? `
              <details class="fold">
                <summary>Thông tin chi tiết hơn (đánh giá, thủ tục, tags...)</summary>
                <div class="fold-body">
                  ${typeSpecificMore}
                  ${ratingBlock}
                </div>
              </details>
            ` : ""}

            ${!isPlace && ["sight", "hotel", "meal", "rest", "flight", "medical"].includes(type) ? `
              <div class="field" style="margin-top:12px;">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                  <input type="checkbox" id="df-sync-kb" ${editorCtx.syncToKb ? "checked" : ""} style="width:17px;height:17px;accent-color:var(--primary);">
                  <span>Tự động lưu / cập nhật ghi chú &amp; ảnh này vào <strong>Kho dữ liệu cá nhân</strong></span>
                </label>
              </div>
            ` : ""}
          </form>

          <div class="modal-footer">
            <div>
              ${!editorCtx.isNew ? `<button type="button" class="btn btn-sm btn-danger" data-action="ed-delete">${icon("i-trash", "icon-sm")} Xóa</button>` : ""}
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
              <button type="submit" form="stop-editor-form" class="btn btn-sm btn-primary">${icon("i-check", "icon-sm")} Lưu thay đổi</button>
            </div>
          </div>
        </div>
      </div>
    `;
    NK.db.hydratePhotoElements(modalRoot());
  }

  function getEditorCtx() {
    return editorCtx;
  }

  /* ---------- Tour Manager & Create/Import Modal ---------- */
  function openTourManager() {
    const state = NK.store.getState();
    const { esc, icon, fmtDateShort } = NK.h;
    const tours = state.tours || [];
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Danh sách Tour (${tours.length})</h2>
            <button type="button" class="icon-btn" data-action="close-modal" aria-label="Đóng">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <div class="btn-row" style="margin-bottom:12px;">
              <button type="button" class="btn btn-primary btn-sm" data-action="open-tour-create">${icon("i-plus", "icon-sm")} Tạo / Nhập tour mới</button>
            </div>
            ${tours.length ? tours.map((t) => {
              const active = t.id === state.activeTourId;
              const sched = NK.h.getTourScheduleStatus(t);
              const schedBadge = sched.shortLabel
                ? `<span class="badge ${sched.phase === "upcoming" ? "badge-warn" : sched.phase === "active" ? "badge-primary" : ""}">${esc(sched.shortLabel)}</span>`
                : "";
              return `
                <div class="card card-tight" style="border-color:${active ? "var(--primary)" : "var(--border)"};background:${active ? "var(--primary-soft)" : "var(--surface)"};">
                  <div class="stop-top">
                    <div style="min-width:0;flex:1;cursor:pointer;" data-action="switch-tour" data-id="${esc(t.id)}">
                      <div class="fw-700">${esc(t.title)}</div>
                      <div class="text-xs muted">${fmtDateShort(t.departureDate)} · ${t.days.length} ngày · ${NK.store.getTotalPax(t)} khách</div>
                    </div>
                    <div class="btn-row" style="gap:4px;justify-content:flex-end;">
                      ${schedBadge}
                      ${active ? `<span class="badge badge-primary">Đang mở</span>` : `<button type="button" class="btn btn-xs btn-primary" data-action="switch-tour" data-id="${esc(t.id)}">Mở</button>`}
                      <span class="badge ${t.finance.settled ? "badge-success" : ""}">${t.finance.settled ? "Đã QT" : "Chưa QT"}</span>
                    </div>
                  </div>
                  <div class="btn-row" style="margin-top:8px;">
                    <button type="button" class="btn btn-xs" data-action="clone-tour" data-id="${esc(t.id)}">${icon("i-copy", "icon-sm")} Nhân bản</button>
                    <button type="button" class="btn btn-xs" data-action="export-tour-json" data-id="${esc(t.id)}">${icon("i-download", "icon-sm")} Xuất (.json)</button>
                    <button type="button" class="btn btn-xs" data-action="open-tour-edit" data-id="${esc(t.id)}">${icon("i-edit", "icon-sm")} Sửa tên</button>
                    <button type="button" class="btn btn-xs btn-danger" data-action="delete-tour" data-id="${esc(t.id)}">${icon("i-trash", "icon-sm")} Xóa</button>
                  </div>
                </div>
              `;
            }).join("") : `<p class="text-sm muted">Chưa có tour nào.</p>`}
          </div>
          <div class="modal-footer">
            <span class="text-xs muted">Nhân bản giữ nguyên lịch trình &amp; ghi chú, làm mới checklist và chi tiêu.</span>
            <button type="button" class="btn btn-sm" data-action="close-modal">Đóng</button>
          </div>
        </div>
      </div>
    `;
  }

  function openTourCreateModal(defaultTab) {
    tourCreateTab = defaultTab || "form";
    parsedJsonPreview = null;
    renderTourCreateModal();
  }

  function renderTourCreateModal() {
    const { esc, icon, todayIso } = NK.h;
    const t = tourCreateTab;
    const curOpts = NK.DEFAULT_CURRENCIES.filter((c) => c !== "VND").map((c) => `<option value="${c}">${c}</option>`).join("");

    let body = "";
    if (t === "form") {
      body = `
        <form id="tc-form" data-action="tc-submit-form">
          <div class="field">
            <label>Tên tour *</label>
            <input type="text" name="title" class="input" placeholder="VD: Hà Nội – Bắc Kinh 20/12" required>
          </div>
          <div class="grid-2">
            <div class="field">
              <label>Tên tuyến (để gom cẩm nang)</label>
              <input type="text" name="route" class="input" placeholder="VD: Hà Nội – Bắc Kinh">
            </div>
            <div class="field">
              <label>Ngày khởi hành</label>
              <input type="date" name="departureDate" class="input" value="${todayIso()}">
            </div>
          </div>
          <div class="grid-3">
            <div class="field">
              <label>Số ngày</label>
              <input type="number" name="numDays" class="input num" min="1" max="30" value="5">
            </div>
            <div class="field">
              <label>Ngoại tệ chính</label>
              <select name="primaryForeign" class="select">${curOpts}</select>
            </div>
            <div class="field">
              <label>Tỷ giá (→ VND)</label>
              <input type="number" name="rate" class="input num" value="4200">
            </div>
          </div>
          <div class="grid-2">
            <div class="field">
              <label>Số lượng nhóm khách (VD: 7)</label>
              <input type="number" name="numGroups" class="input num" min="0" max="60" value="0" placeholder="Để 0 nếu chưa chia nhóm">
            </div>
            <div class="field">
              <label>Múi giờ địa phương</label>
              <select name="tzOffset" class="select">${tzOffsetOptions("")}</select>
            </div>
          </div>
          <div class="field">
            <label>Loại visa đoàn (tùy chọn)</label>
            <select name="visaType" class="select">
              <option value="">-- Không chọn --</option>
              ${(NK.VISA_TYPES || []).map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("")}
            </select>
          </div>
        </form>
      `;
    } else if (t === "paste") {
      body = `
        <form id="tc-form" data-action="tc-submit-paste">
          <div class="grid-2">
            <div class="field">
              <label>Tên tour *</label>
              <input type="text" name="title" class="input" placeholder="VD: Thượng Hải – Hàng Châu – Ô Trấn" required>
            </div>
            <div class="field">
              <label>Ngày khởi hành</label>
              <input type="date" name="departureDate" class="input" value="${todayIso()}">
            </div>
          </div>
          <div class="field">
            <label>Dán lịch trình từ Zalo / Word *</label>
            <textarea name="rawText" class="textarea" style="min-height:190px;" required placeholder="Ngày 1: Hà Nội – Bắc Kinh&#10;08:30 Bay CA884 từ Nội Bài T2&#10;14:00 Ăn trưa tại nhà hàng&#10;16:00 Nhận phòng khách sạn ABC&#10;&#10;Ngày 2: Thiên An Môn – Cố Cung&#10;08:00 Quảng trường Thiên An Môn (cần hộ chiếu gốc)&#10;09:30 Cố Cung"></textarea>
            <div class="field-hint">Tự động tách các dòng bắt đầu bằng "Ngày 1", "Đêm 1", giờ "08:30", nhận diện điểm tham quan / khách sạn / nhà hàng / chuyến bay và tự nạp ghi chú cũ nếu đã có trong Kho!</div>
          </div>
        </form>
      `;
    } else {
      let previewHtml = `<p class="text-sm muted">Chọn bất kỳ file <code>.json</code> nào — app sẽ <strong>tự động nhận diện</strong>:<br>• <strong>Lịch trình tour mới</strong> (VD: từ <code>DU_LIEU/</code> hoặc <code>CONG_CU_HANH_TRINH/JSON/</code>)<br>• <strong>Hồ sơ riêng 1 tour</strong> (<code>Ho-so-tour_...json</code> kèm ảnh, chi tiêu, nhóm)<br>• <strong>File sao lưu toàn bộ</strong> (<code>Sao-luu_Nhat-ky-HDV_...json</code> — cho chọn gộp thêm hoặc thay thế)</p>`;
      const pv = parsedJsonPreview;
      if (pv) {
        const fname = pv.filename ? `<div class="text-xs muted" style="margin-bottom:4px;">Tệp: <code>${esc(pv.filename)}</code></div>` : "";
        if (pv.kind === "itinerary") {
          const p = pv.parsed;
          previewHtml = `
            <div class="alert-strip success" style="flex-direction:column;gap:4px;">
              <div>${fname}<span class="badge badge-success" style="margin-bottom:4px;">Lịch trình tour mới</span><br>
                <strong>${esc(p.title)}</strong><br>
                Số ngày: <strong>${p.days.length}</strong> · Tổng số điểm: <strong>${p.days.reduce((s, d) => s + d.stops.length, 0)}</strong> · Tỷ giá: <strong>1 ${esc(p.primaryForeign)} = ${NK.h.fmtNum((p.rates && p.rates[p.primaryForeign]) || 0)} ₫</strong>${p.tipConfig && p.tipConfig.ratePerPax ? ` · Tip: <strong>${p.tipConfig.ratePerPax} ${esc(p.tipConfig.currency)}/khách</strong>` : ""}
              </div>
              <div class="text-xs">Sẽ tự động gộp <strong>Mẫu Checklist Hệ thống</strong> và nạp ghi chú cũ từ Kho cá nhân.</div>
            </div>
          `;
        } else if (pv.kind === "tour-archive") {
          const exists = (NK.store.getState().tours || []).some((x) => x.id === pv.payload.tour.id);
          previewHtml = `
            <div class="alert-strip info" style="flex-direction:column;gap:6px;">
              <div>${fname}<span class="badge badge-primary" style="margin-bottom:4px;">Hồ sơ 1 tour đã lưu</span><br>
                <strong>${esc(pv.title)}</strong><br>
                <strong>${pv.dayCount} ngày</strong> · <strong>${pv.stopCount} điểm</strong> · <strong>${pv.expenseCount} khoản chi tiêu</strong> · <strong>${pv.photoCount} ảnh</strong>
              </div>
              ${exists ? `
                <div style="display:flex;flex-direction:column;gap:4px;font-size:13px;margin-top:2px;">
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="radio" name="importMode" value="copy" checked> Thêm thành <strong>bản riêng</strong> (giữ nguyên tour đang có)</label>
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="radio" name="importMode" value="replace"> <strong>Cập nhật / thay thế</strong> tour trùng trên máy</label>
                </div>
              ` : `<div class="text-xs">Sẽ thêm tour này (kèm toàn bộ ảnh, chi tiêu, nhóm, checklist) vào danh sách mà <strong>không</strong> ảnh hưởng các tour khác.</div>`}
            </div>
          `;
        } else if (pv.kind === "backup") {
          previewHtml = `
            <div class="alert-strip" style="flex-direction:column;gap:6px;">
              <div>${fname}<span class="badge badge-warn" style="margin-bottom:4px;">File sao lưu toàn bộ hệ thống</span><br>
                Chứa <strong>${pv.tourCount} tour</strong> · <strong>${pv.placeCount} điểm kho</strong> · <strong>${pv.photoCount} ảnh</strong>
              </div>
              <div style="display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--text);margin-top:2px;">
                <label style="display:flex;align-items:flex-start;gap:6px;cursor:pointer;"><input type="radio" name="importMode" value="merge" checked style="margin-top:3px;"> <span><strong>Gộp thêm (Khuyên dùng):</strong> giữ nguyên dữ liệu hiện có trên máy, chỉ thêm các tour / điểm / mẫu chưa có.</span></label>
                <label style="display:flex;align-items:flex-start;gap:6px;cursor:pointer;"><input type="radio" name="importMode" value="replace" style="margin-top:3px;"> <span><strong>Khôi phục toàn bộ:</strong> thay thế hoàn toàn dữ liệu hiện có trên máy bằng file này.</span></label>
              </div>
            </div>
          `;
        }
      }
      body = `
        <form id="tc-form" data-action="tc-submit-json">
          <div class="field">
            <label>Chọn file JSON (lịch trình, hồ sơ 1 tour, hoặc sao lưu toàn bộ)</label>
            <input type="file" accept=".json,application/json" class="input" data-action="tc-json-file">
          </div>
          ${previewHtml}
        </form>
      `;
    }

    const submitLabel = t !== "json" ? "Tạo tour"
      : (parsedJsonPreview && parsedJsonPreview.kind === "backup") ? "Thực hiện nhập"
      : (parsedJsonPreview && parsedJsonPreview.kind === "tour-archive") ? "Nhập hồ sơ tour"
      : "Tạo tour";

    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Tạo / Nhập tour mới</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <div class="subtabs">
              <button type="button" class="subtab ${t === "form" ? "active" : ""}" data-action="tc-set-tab" data-tab="form">Tạo bằng Form</button>
              <button type="button" class="subtab ${t === "paste" ? "active" : ""}" data-action="tc-set-tab" data-tab="paste">Dán Zalo / Word</button>
              <button type="button" class="subtab ${t === "json" ? "active" : ""}" data-action="tc-set-tab" data-tab="json">Nhập file JSON</button>
            </div>
            ${body}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="tc-form" class="btn btn-sm btn-primary" ${t === "json" && !parsedJsonPreview ? "disabled" : ""}>${icon("i-check", "icon-sm")} ${esc(submitLabel)}</button>
          </div>
        </div>
      </div>
    `;
  }

  function setTourCreateTab(tab) {
    tourCreateTab = tab;
    renderTourCreateModal();
  }

  function setParsedJsonPreview(data) {
    parsedJsonPreview = data;
    renderTourCreateModal();
  }

  function openJsonImportWithPreview(info) {
    tourCreateTab = "json";
    parsedJsonPreview = info;
    renderTourCreateModal();
  }

  function getParsedJsonPreview() {
    return parsedJsonPreview;
  }

  function openTourEditModal(tourId) {
    const t = NK.store.getState().tours.find((x) => x.id === tourId);
    if (!t) return;
    const { esc, icon } = NK.h;
    modalRoot(true).innerHTML = `
      <div class="modal-backdrop" data-action="close-secondary-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Sửa thông tin tour</h2>
            <button type="button" class="icon-btn" data-action="close-secondary-modal">${icon("i-x")}</button>
          </div>
          <form id="te-form" class="modal-body" data-action="te-submit" data-id="${esc(t.id)}">
            <div class="field"><label>Tên tour *</label><input type="text" name="title" class="input" value="${esc(t.title)}" required></div>
            <div class="field"><label>Tên tuyến</label><input type="text" name="route" class="input" value="${esc(t.route || "")}"></div>
            <div class="grid-2">
              <div class="field"><label>Ngày khởi hành</label><input type="date" name="departureDate" class="input" value="${esc(t.departureDate || "")}"></div>
              <div class="field"><label>Thời lượng</label><input type="text" name="durationText" class="input" value="${esc(t.durationText || "")}" placeholder="VD: 6 Ngày 5 Đêm"></div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Múi giờ địa phương</label>
                <select name="tzOffset" class="select">${tzOffsetOptions(t.tzOffset)}</select>
              </div>
              <div class="field">
                <label>Loại visa đoàn</label>
                <select name="visaType" class="select">
                  <option value="">-- Không chọn --</option>
                  ${(NK.VISA_TYPES || []).map((v) => `<option value="${esc(v)}" ${t.visaType === v ? "selected" : ""}>${esc(v)}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="field">
              <label>Thanh ghim vàng cố định (hiện trên mọi tab — để trống để ẩn)</label>
              <input type="text" name="stickyAlert" class="input input-sm" value="${esc(t.stickyAlert || "")}" placeholder="VD: Nhóm 5 mang thuốc cần tủ lạnh mini / 13:00 đổi xe">
            </div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-secondary-modal">Hủy</button>
            <button type="submit" form="te-form" class="btn btn-sm btn-primary">Lưu</button>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- Edit Day / Contacts / Flights ---------- */
  function openEditDayModal(dayIndex) {
    const tour = NK.store.getActiveTour();
    const day = tour && tour.days[dayIndex];
    if (!day) return;
    const { esc, icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Sửa Ngày ${dayIndex + 1}</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="day-form" class="modal-body" data-action="save-day-form" data-day="${dayIndex}">
            <div class="field"><label>Tiêu đề ngày *</label><input type="text" name="title" class="input" value="${esc(day.title)}" required></div>
            <div class="field"><label>Mô tả ngắn</label><input type="text" name="subtitle" class="input" value="${esc(day.subtitle || "")}"></div>
            <div class="field"><label>Lưu ý quan trọng của ngày</label><textarea name="dayAlert" class="textarea">${esc(day.dayAlert || "")}</textarea></div>
          </form>
          <div class="modal-footer">
            ${tour.days.length > 1 ? `<button type="button" class="btn btn-sm btn-danger" data-action="delete-day" data-day="${dayIndex}">Xóa ngày</button>` : "<span></span>"}
            <div class="btn-row">
              <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
              <button type="submit" form="day-form" class="btn btn-sm btn-primary">Lưu</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function openEditContactsModal() {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const c = tour.contacts || {};
    const { esc, icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Đầu mối gọi nhanh của Tour</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="contacts-form" class="modal-body" data-action="save-contacts-form">
            <div class="grid-2">
              <div class="field"><label>Tên tài xế</label><input type="text" name="driverName" class="input input-sm" value="${esc(c.driverName || "")}"></div>
              <div class="field"><label>SĐT tài xế</label><input type="tel" name="driverPhone" class="input input-sm" value="${esc(c.driverPhone || "")}"></div>
            </div>
            <div class="grid-3">
              <div class="field"><label>Biển số xe</label><input type="text" name="busPlate" class="input input-sm" value="${esc(c.busPlate || "")}"></div>
              <div class="field"><label>Giờ xe lăn bánh</label><input type="text" name="busStartTime" class="input input-sm" value="${esc(c.busStartTime || "")}" placeholder="07:30"></div>
              <div class="field"><label>Giới hạn giờ/ngày</label><input type="number" name="driverHourLimit" class="input input-sm" value="${esc(c.driverHourLimit || "10")}"></div>
            </div>
            <div class="divider"></div>
            <div class="grid-2">
              <div class="field"><label>Điều hành công ty</label><input type="text" name="operatorName" class="input input-sm" value="${esc(c.operatorName || "")}"></div>
              <div class="field"><label>SĐT điều hành</label><input type="tel" name="operatorPhone" class="input input-sm" value="${esc(c.operatorPhone || "")}"></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>Local Guide</label><input type="text" name="localGuideName" class="input input-sm" value="${esc(c.localGuideName || "")}"></div>
              <div class="field"><label>SĐT Local Guide</label><input type="tel" name="localGuidePhone" class="input input-sm" value="${esc(c.localGuidePhone || "")}"></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>Khách sạn đang ở</label><input type="text" name="hotelName" class="input input-sm" value="${esc(c.hotelName || "")}"></div>
              <div class="field"><label>SĐT lễ tân</label><input type="tel" name="hotelPhone" class="input input-sm" value="${esc(c.hotelPhone || "")}"></div>
            </div>
            <div class="divider"></div>
            <div class="grid-3">
              <div class="field"><label>Hotline ĐSQ / Lãnh sự</label><input type="tel" name="embassyPhone" class="input input-sm" value="${esc(c.embassyPhone || "")}" placeholder="Tự nhập"></div>
              <div class="field"><label>Hotline bảo hiểm</label><input type="tel" name="insuranceHotline" class="input input-sm" value="${esc(c.insuranceHotline || "")}" placeholder="SĐT khẩn cấp"></div>
              <div class="field"><label>Mã HĐ bảo hiểm</label><input type="text" name="insurancePolicy" class="input input-sm" value="${esc(c.insurancePolicy || "")}" placeholder="Số hợp đồng"></div>
            </div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="contacts-form" class="btn btn-sm btn-primary">Lưu đầu mối</button>
          </div>
        </div>
      </div>
    `;
  }

  function openEditFlightsModal() {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const o = tour.flightOut || {};
    const b = tour.flightBack || {};
    const { esc, icon } = NK.h;
    const block = (p, label, f) => {
      const svcs = Array.isArray(f.flightServices) ? f.flightServices : [];
      return `
        <div class="fw-700 text-sm" style="margin-bottom:6px;">${label}</div>
        <div class="grid-3">
          <div class="field"><label>Hãng bay</label><input type="text" name="${p}_airline" class="input input-sm" value="${esc(f.airline || "")}" placeholder="Air China (CA)"></div>
          <div class="field"><label>Số hiệu bay</label><input type="text" name="${p}_flightNo" class="input input-sm" value="${esc(f.flightNo || "")}"></div>
          <div class="field"><label>Giờ bay / hạ cánh</label><input type="text" name="${p}_time" class="input input-sm" value="${esc(f.time || "")}"></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>Nhà ga (T1/T2)</label><input type="text" name="${p}_terminal" class="input input-sm" value="${esc(f.terminal || "")}"></div>
          <div class="field"><label>Hành lý ký gửi</label><input type="text" name="${p}_baggageChecked" class="input input-sm" value="${esc(f.baggageChecked || "")}" placeholder="23 kg (1 kiện)"></div>
          <div class="field"><label>Hành lý xách tay</label><input type="text" name="${p}_baggageCarry" class="input input-sm" value="${esc(f.baggageCarry || "")}" placeholder="5 kg (1 kiện)"></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Quầy check-in / Cổng đón xe</label><input type="text" name="${p}_gatePickup" class="input input-sm" value="${esc(f.gatePickup || "")}"></div>
          <div class="field">
            <label>Loại máy bay (Boeing / Airbus &amp; đời)</label>
            <div class="input-group">
              <select name="${p}_aircraftMaker" class="select select-sm" style="width:105px;">
                <option value="">--</option>
                ${NK.AIRCRAFT_MAKERS.map((m) => `<option value="${esc(m)}" ${f.aircraftMaker === m ? "selected" : ""}>${esc(m)}</option>`).join("")}
              </select>
              <input type="text" name="${p}_aircraftModel" class="input input-sm" value="${esc(f.aircraftModel || "")}" placeholder="A321, B787...">
            </div>
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Suất ăn trên máy bay</label>
            <div class="input-group">
              <select name="${p}_mealType" class="select select-sm" style="width:118px;">
                <option value="">--</option>
                ${NK.FLIGHT_MEAL_OPTIONS.map((m) => `<option value="${esc(m)}" ${f.mealType === m ? "selected" : ""}>${esc(m)}</option>`).join("")}
              </select>
              <input type="text" name="${p}_mealNote" class="input input-sm" value="${esc(f.mealNote || "")}" placeholder="Ghi chú món ăn...">
            </div>
          </div>
          <div class="field">
            <label>Chỗ ngồi &amp; độ rộng</label>
            <div class="input-group">
              <select name="${p}_seatComfort" class="select select-sm" style="width:118px;">
                <option value="">--</option>
                ${NK.SEAT_COMFORT_OPTIONS.map((m) => `<option value="${esc(m)}" ${f.seatComfort === m ? "selected" : ""}>${esc(m)}</option>`).join("")}
              </select>
              <input type="text" name="${p}_seatNote" class="input input-sm" value="${esc(f.seatNote || "")}" placeholder="VD: 3-3, rộng/chật...">
            </div>
          </div>
        </div>
        <div class="field">
          <label>Phục vụ trên bay</label>
          <div class="chip-group" style="margin-bottom:5px;">
            ${NK.FLIGHT_SERVICE_OPTIONS.map((s) => `
              <label style="display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:500;padding:4px 9px;border:1px solid var(--border-strong);border-radius:999px;cursor:pointer;margin:0;">
                <input type="checkbox" name="${p}_flightServices" value="${esc(s)}" ${svcs.includes(s) ? "checked" : ""}> ${esc(s)}
              </label>
            `).join("")}
          </div>
          <input type="text" name="${p}_flightServiceNote" class="input input-sm" value="${esc(f.flightServiceNote || "")}" placeholder="Ghi chú phục vụ / tiếp viên...">
        </div>
        <div class="grid-2">
          <div class="field"><label>Ưu đãi Thương gia / Thẻ thành viên</label><input type="text" name="${p}_businessPerks" class="input input-sm" value="${esc(f.businessPerks || "")}" placeholder="Phòng chờ, thêm kg, ưu tiên..."></div>
          <div class="field"><label>Hoàn thuế / Lưu ý khác</label><input type="text" name="${p}_note" class="input input-sm" value="${esc(f.note || "")}"></div>
        </div>
      `;
    };
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel modal-lg" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Sân bay / Chuyến bay &amp; Cửa khẩu</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="flights-form" class="modal-body" data-action="save-flights-form">
            ${block("out", "Chiều đi / Nhập cảnh", o)}
            <div class="divider"></div>
            ${block("back", "Chiều về / Xuất cảnh", b)}
            <div class="divider"></div>
            <label style="display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;cursor:pointer;">
              <input type="checkbox" name="saveFlightsToKb" checked style="width:17px;height:17px;accent-color:var(--primary);">
              <span>Lưu / cập nhật ghi chú hãng bay này vào <strong>Kho cá nhân → Chuyến bay</strong></span>
            </label>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="flights-form" class="btn btn-sm btn-primary">Lưu thông tin</button>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- Diff, Zalo, Timer, Quick Note, Global Search ---------- */
  function openDiffModal() {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const diffs = NK.store.computeItineraryDiff(tour);
    const logs = tour.changeLog || [];
    const { esc, icon, fmtDateTime } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">So sánh Lịch trình Gốc / Thực tế</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <div class="fw-700 text-sm" style="margin-bottom:6px;">Các điểm sai khác so với bản gốc (${diffs.length})</div>
            ${diffs.length ? diffs.map((d) => `
              <div class="check-row" style="padding:6px 0;">
                <span class="badge ${d.kind === "removed" || d.kind === "cancelled" ? "badge-danger" : d.kind === "added" ? "badge-success" : "badge-warn"}">${esc(d.label)}</span>
                <span class="text-sm">${esc(d.text)}</span>
              </div>
            `).join("") : `<p class="text-sm muted">Lịch trình hiện tại giống hệt bản gốc.</p>`}

            <div class="divider"></div>
            <div class="fw-700 text-sm" style="margin-bottom:6px;">Lịch sử đảo lịch (${logs.length})</div>
            ${logs.length ? logs.map((l) => `
              <div class="text-sm" style="padding:5px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                <div>
                  <span class="text-xs muted num">${fmtDateTime(l.at)}</span> — ${esc(l.text)}
                  ${l.reason ? `<div class="text-xs muted">Lý do: ${esc(l.reason)}</div>` : ""}
                </div>
                <button type="button" class="badge ${l.reportedAt ? "badge-success" : ""}" style="flex-shrink:0;" data-action="toggle-log-reported" data-id="${esc(l.id)}">${l.reportedAt ? `✓ Báo ĐH ${NK.h.formatHmFromDate(l.reportedAt)}` : "Báo ĐH"}</button>
              </div>
            `).join("") : `<p class="text-sm muted">Chưa có thao tác đảo lịch nào.</p>`}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-xs" data-action="reset-orig-snapshot">Đặt lịch hiện tại làm bản gốc</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="close-modal">Đóng</button>
          </div>
        </div>
      </div>
    `;
  }

  function openZaloBriefModal(dayIndex) {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const idx = Math.max(0, Math.min(dayIndex, tour.days.length - 1));
    const msg = NK.store.generateZaloBrief(tour, idx);
    const { esc, icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Soạn tin nhắn dặn khách (Zalo)</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <div class="field">
              <label>Chọn nhanh mẫu tin</label>
              <div class="chip-group">
                <button type="button" class="chip selected" style="font-size:11.5px;padding:3px 9px;" data-action="zalo-tpl" data-kind="brief">Lịch ngày này</button>
                <button type="button" class="chip" style="font-size:11.5px;padding:3px 9px;" data-action="zalo-tpl" data-kind="before-flight">Trước ngày bay</button>
                <button type="button" class="chip" style="font-size:11.5px;padding:3px 9px;" data-action="zalo-tpl" data-kind="checkout">Check-out</button>
                <button type="button" class="chip" style="font-size:11.5px;padding:3px 9px;" data-action="zalo-tpl" data-kind="bus-call">Hẹn ra xe</button>
                <button type="button" class="chip" style="font-size:11.5px;padding:3px 9px;" data-action="zalo-tpl" data-kind="thank-you">Kết tour</button>
              </div>
            </div>
            <div class="field">
              <label>Chọn ngày muốn gửi</label>
              <select class="select select-sm" data-action="zalo-change-day">
                ${tour.days.map((d, i) => `<option value="${i}" ${i === idx ? "selected" : ""}>${esc(d.title)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Nội dung (có thể chỉnh sửa trước khi copy)</label>
              <textarea id="zalo-text" class="textarea" style="min-height:260px;">${esc(msg)}</textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="export-zalo-png" title="Tạo ảnh chữ to gửi nhóm Zalo">${icon("i-image", "icon-sm")} Tải ảnh PNG</button>
            <div class="btn-row" style="gap:6px;">
              <button type="button" class="btn btn-sm" data-action="close-modal">Đóng</button>
              <button type="button" class="btn btn-sm btn-primary" data-action="copy-zalo-text">${icon("i-copy", "icon-sm")} Copy dán vào Zalo</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function openQuickNoteModal() {
    const tour = NK.store.getActiveTour();
    if (!tour) {
      NK.h.toast("Hãy tạo hoặc chọn 1 tour trước.");
      return;
    }
    const notes = tour.quickNotes || [];
    const { esc, icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Ghi chú nóng / Dặn khách tối nay</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <form id="qn-form" data-action="save-quick-note-form">
              <div class="field">
                <textarea id="qn-textarea" name="text" class="textarea" style="min-height:72px;" placeholder="VD: Phòng 402 mất chìa khóa / Mai dặn khách mang ô..." required autofocus></textarea>
              </div>
              <div class="btn-row" style="justify-content:space-between;gap:6px;">
                <div style="display:flex;flex-direction:column;gap:4px;">
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;font-weight:600;margin:0;">
                    <input type="checkbox" name="forTonight" checked style="width:16px;height:16px;accent-color:var(--primary);">
                    Gắn nhãn "Dặn khách tối nay"
                  </label>
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12.5px;font-weight:500;margin:0;">
                    <input type="checkbox" name="pinSticky" style="width:15px;height:15px;accent-color:var(--primary);">
                    Ghim thành thanh vàng trên mọi tab
                  </label>
                </div>
                <div class="btn-row" style="gap:5px;">
                  <button type="button" id="btn-qn-voice" class="btn btn-sm" data-action="voice-quick-note" title="Đọc giọng nói tiếng Việt">${icon("i-mic", "icon-sm")} Nói</button>
                  <button type="submit" class="btn btn-sm btn-primary">${icon("i-plus", "icon-sm")} Lưu</button>
                </div>
              </div>
            </form>
            ${notes.length ? `
              <div class="divider"></div>
              <div class="fw-700 text-xs muted" style="text-transform:uppercase;margin-bottom:4px;">Danh sách ghi chú (${notes.length})</div>
              ${notes.map((n) => `
                <div class="check-row" style="padding:6px 0;">
                  <input type="checkbox" class="check-box" ${n.done ? "checked" : ""} data-action="toggle-quick-note" data-id="${esc(n.id)}" data-refresh-modal="qn">
                  <div class="check-text text-sm ${n.done ? "done" : ""}">
                    ${n.forTonight ? `<span class="badge badge-warn" style="margin-right:4px;">Tối nay</span>` : ""}
                    ${esc(n.text)}
                    ${n.createdAt ? `<span class="text-xs muted num" style="margin-left:4px;">(${esc(NK.h.fmtDateTime(n.createdAt))})</span>` : ""}
                  </div>
                  <button type="button" class="btn btn-xs btn-ghost muted" data-action="qn-to-incident" data-id="${esc(n.id)}" data-refresh-modal="qn" title="Chuyển thành Sự cố">→ Sự cố</button>
                  <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-quick-note" data-id="${esc(n.id)}" data-refresh-modal="qn">×</button>
                </div>
              `).join("")}
            ` : ""}
          </div>
          <div class="modal-footer">
            <span></span>
            <button type="button" class="btn btn-sm" data-action="close-modal">Đóng</button>
          </div>
        </div>
      </div>
    `;
    const ta = modalRoot().querySelector("textarea");
    if (ta) setTimeout(() => ta.focus(), 40);
  }

  function openTimerModal() {
    const { icon, esc } = NK.h;
    const t = NK.ui.timer;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Hẹn giờ tập trung đoàn</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="timer-form" class="modal-body" data-action="timer-custom-form">
            <div class="grid-2">
              <div class="field"><label>Số phút</label><input type="number" name="minutes" class="input num" min="1" max="360" value="45" required></div>
              <div class="field"><label>Ghi chú điểm hẹn</label><input type="text" name="label" class="input" value="${esc(t.label || "Tập trung đoàn")}" placeholder="VD: Cổng Thần Vũ"></div>
            </div>
          </form>
          <div class="modal-footer">
            <div class="btn-row" style="gap:5px;">
              ${t.remainingSec > 0 ? `<button type="button" class="btn btn-sm btn-danger" data-action="timer-stop">Tắt đồng hồ</button>` : ""}
              <button type="button" class="btn btn-sm" data-action="export-timer-ics" title="Xuất sang Lịch iPhone/Google Calendar để tự báo thức kể cả khi khóa máy">${icon("i-calendar", "icon-sm")} Lịch (.ics)</button>
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
              <button type="submit" form="timer-form" class="btn btn-sm btn-primary">Bắt đầu đếm ngược</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function openGlobalSearchModal() {
    const { icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel modal-lg" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <div class="input-group" style="flex:1;">
              <input type="search" id="global-search-input" class="input" placeholder="Tìm khách sạn, điểm tham quan, SĐT, ghi chú, chi tiêu..." autocomplete="off" autofocus>
            </div>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div style="padding:0 16px 8px;">
            <div class="chip-group">
              ${[["all", "Tất cả"], ["tour", "Tour này"], ["places", "Kho"], ["contacts", "Danh bạ"], ["finance", "Chi tiêu"]].map(([k, lbl]) => `
                <button type="button" class="chip ${(NK.ui.searchScope || "all") === k ? "selected" : ""}" style="font-size:11.5px;padding:3px 9px;" data-action="gs-set-scope" data-scope="${k}">${lbl}</button>
              `).join("")}
            </div>
          </div>
          <div class="modal-body" id="global-search-results">
            <p class="text-sm muted" style="text-align:center;margin:24px 0;">Gõ từ khóa (VD: <em>hộ chiếu, cọc phòng, vịt quay, bậc thang, ăn chay</em>) để tìm trên toàn bộ ứng dụng.</p>
          </div>
        </div>
      </div>
    `;
    const inp = document.getElementById("global-search-input");
    if (inp) {
      setTimeout(() => inp.focus(), 40);
      inp.addEventListener("input", () => renderGlobalSearchResults(inp.value));
    }
  }

  function renderGlobalSearchResults(raw) {
    const box = document.getElementById("global-search-results");
    if (!box) return;
    const q = String(raw || "").trim().toLowerCase();
    const { esc, fmtMoney } = NK.h;
    if (!q) {
      box.innerHTML = `<p class="text-sm muted" style="text-align:center;margin:24px 0;">Gõ từ khóa để tìm kiếm.</p>`;
      return;
    }
    const state = NK.store.getState();
    const scope = (NK.ui && NK.ui.searchScope) || "all";
    const activeTour = NK.store.getActiveTour();
    const hits = [];

    if (scope === "all" || scope === "places") {
      for (const p of (state.places || [])) {
        const blob = [p.title, p.localName, p.city, p.address, p.summary, p.notes, p.wcNote, p.hotelGuestNotes, p.pros, p.cons, p.airline, p.flightNo, p.aircraftMaker, p.aircraftModel, p.businessPerks, (p.tags || []).join(" ")].join(" ").toLowerCase();
        if (blob.includes(q)) {
          hits.push({ group: "Kho cá nhân", title: p.title, sub: [p.city, p.summary || p.pros || p.notes].filter(Boolean).join(" · "), action: `data-action="gs-open-place" data-id="${esc(p.id)}"` });
        }
      }
    }

    const toursToScan = scope === "tour" ? (activeTour ? [activeTour] : []) : (state.tours || []);
    if (scope === "all" || scope === "tour" || scope === "finance") {
      for (const t of toursToScan) {
        if (scope !== "finance") {
          t.days.forEach((d, di) => {
            d.stops.forEach((s) => {
              const blob = [s.title, s.localName, s.summary, s.notes, s.rules, s.wcNote, s.hotelGuestNotes, s.airline, s.flightNo, s.aircraftMaker, s.aircraftModel, s.businessPerks, (s.docs || []).join(" ")].join(" ").toLowerCase();
              if (blob.includes(q)) {
                hits.push({ group: `Lịch trình · ${t.title}`, title: s.title, sub: `${d.title}${s.notes ? " · " + s.notes : ""}`, action: `data-action="gs-open-stop" data-tour="${esc(t.id)}" data-day="${di}" data-stop="${esc(s.id)}"` });
              }
            });
          });
          (t.groups || []).forEach((g) => {
            const blob = [g.name, g.guestNames, g.rooms, g.note, g.phone].join(" ").toLowerCase();
            if (blob.includes(q)) {
              hits.push({ group: `Nhóm · ${t.title}`, title: `${g.name} (${g.pax} kh)`, sub: [g.rooms, g.note].filter(Boolean).join(" · "), action: `data-action="gs-go-tab" data-tour="${esc(t.id)}" data-tab="ops" data-sub="groups"` });
            }
          });
        }
        (t.finance.expenses || []).forEach((e) => {
          if (`${e.note || ""} ${e.tag || ""}`.toLowerCase().includes(q)) {
            hits.push({ group: `Chi tiêu · ${t.title}`, title: e.note, sub: fmtMoney(e.amount, e.currency), action: `data-action="gs-go-tab" data-tour="${esc(t.id)}" data-tab="finance"` });
          }
        });
        if (scope !== "finance") {
          (t.incidents || []).forEach((inc) => {
            if (`${inc.what} ${inc.action} ${inc.lesson}`.toLowerCase().includes(q)) {
              hits.push({ group: `Sự cố · ${t.title}`, title: inc.what, sub: inc.action || inc.lesson || "", action: `data-action="gs-go-tab" data-tour="${esc(t.id)}" data-tab="vault" data-sub="summary"` });
            }
          });
        }
      }
    }

    if (scope === "all" || scope === "contacts") {
      for (const c of (state.trustedContacts || [])) {
        if (`${c.name} ${c.role} ${c.city} ${c.phone} ${c.note}`.toLowerCase().includes(q)) {
          hits.push({ group: "Danh bạ tin cậy", title: c.name, sub: [c.role, c.city, c.phone].filter(Boolean).join(" · "), action: `data-action="gs-go-tab" data-tab="vault" data-sub="contacts"` });
        }
      }
    }

    if (!hits.length) {
      box.innerHTML = `<p class="text-sm muted" style="text-align:center;margin:24px 0;">Không tìm thấy kết quả nào cho "<strong>${esc(raw)}</strong>".</p>`;
      return;
    }

    box.innerHTML = hits.slice(0, 40).map((h) => `
      <div class="contact-row" style="cursor:pointer;" ${h.action}>
        <div style="min-width:0;">
          <div class="text-xs muted">${esc(h.group)}</div>
          <div class="fw-600 text-sm">${esc(h.title)}</div>
          ${h.sub ? `<div class="text-xs muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(h.sub)}</div>` : ""}
        </div>
        <span class="text-xs muted">Mở →</span>
      </div>
    `).join("");
  }

  /* ---------- Add Option / Incident / Trusted Contact ---------- */
  function openAddOptionModal() {
    const tour = NK.store.getActiveTour();
    const cur = (tour && tour.finance.primaryForeign) || "RMB";
    const currencies = NK.store.getTourCurrencies(tour);
    const { icon, esc } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Thêm Option Tour / Vé mua thêm</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="opt-form" class="modal-body" data-action="save-option-form">
            <div class="field"><label>Tên dịch vụ *</label><input type="text" name="name" class="input" placeholder="VD: Show diễn buổi tối / Du thuyền" required></div>
            <div class="grid-3">
              <div class="field"><label>Giá thu khách</label><input type="number" step="any" name="sellPrice" class="input num" value="0"></div>
              <div class="field"><label>Giá gốc</label><input type="number" step="any" name="costPrice" class="input num" value="0"></div>
              <div class="field">
                <label>Tiền tệ</label>
                <div class="input-group">
                  <select id="opt-currency-select" name="currency" class="select">${currencies.map((c) => `<option value="${esc(c)}" ${c === cur ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
                  <button type="button" class="btn btn-sm" style="padding:0 9px;" data-action="open-currency-modal" data-secondary="1" title="Thêm loại tiền mới / sửa tỷ giá" aria-label="Thêm loại tiền">+</button>
                </div>
              </div>
            </div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="opt-form" class="btn btn-sm btn-primary">Tạo Option</button>
          </div>
        </div>
      </div>
    `;
  }

  function openCurrencyModal(secondary) {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const { esc, icon } = NK.h;
    const isSec = Boolean(secondary);
    const closeAct = isSec ? "close-secondary-modal" : "close-modal";
    const currencies = NK.store.getTourCurrencies(tour).filter((c) => c !== "VND");
    const bagSet = new Set(NK.store.getBagCurrencies(tour));
    const rates = NK.store.getEffectiveRates(tour);
    const pf = (tour.finance && tour.finance.primaryForeign) || "RMB";
    const presets = (NK.EXTRA_CURRENCY_PRESETS || []).filter((c) => !currencies.includes(c));

    modalRoot(isSec).innerHTML = `
      <div class="modal-backdrop" data-action="${closeAct}">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Loại tiền tệ &amp; Tỷ giá (→ VND)</h2>
            <button type="button" class="icon-btn" data-action="${closeAct}" aria-label="Đóng">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <form id="cur-add-form" data-action="add-currency-form" data-secondary="${isSec ? "1" : "0"}">
              ${presets.length ? `
                <div class="field">
                  <label>Chọn nhanh mã phổ biến</label>
                  <div class="chip-group">
                    ${presets.map((c) => `<button type="button" class="chip" style="padding:3px 9px;font-size:11.5px;" data-action="cur-preset-chip" data-val="${esc(c)}">${esc(c)}</button>`).join("")}
                  </div>
                </div>
              ` : ""}
              <div class="grid-2">
                <div class="field">
                  <label for="cur-new-code">Mã tiền tệ (2–6 chữ cái) *</label>
                  <input type="text" id="cur-new-code" name="code" class="input input-sm" maxlength="6" placeholder="VD: TWD, HKD, SGD..." style="text-transform:uppercase;" required>
                </div>
                <div class="field">
                  <label for="cur-new-rate">Tỷ giá: 1 mã = ? VND *</label>
                  <input type="number" step="any" id="cur-new-rate" name="rate" class="input input-sm num" min="0" placeholder="VD: 790" required>
                </div>
              </div>
              <div class="field" style="display:flex;flex-direction:column;gap:5px;">
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500;cursor:pointer;margin:0;">
                  <input type="checkbox" name="showInBag" checked style="width:15px;height:15px;accent-color:var(--primary);">
                  <span>Hiện trong ví tiền mang đi / ngày về của tour này</span>
                </label>
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:500;cursor:pointer;margin:0;">
                  <input type="checkbox" name="saveGlobal" checked style="width:15px;height:15px;accent-color:var(--primary);">
                  <span>Lưu vào hệ thống để dùng cho các tour sau</span>
                </label>
              </div>
              <button type="submit" class="btn btn-sm btn-primary">${icon("i-plus", "icon-sm")} Thêm / Cập nhật loại tiền</button>
            </form>

            <div class="divider"></div>
            <div class="fw-700 text-sm" style="margin-bottom:6px;">Danh sách tỷ giá của tour hiện tại (VND = 1)</div>
            <div style="display:flex;flex-direction:column;gap:4px;">
              ${currencies.map((c) => {
                const isDefault = (NK.DEFAULT_CURRENCIES || []).includes(c);
                const canDelete = c !== pf && c !== "USD" && !isDefault;
                const prevR = NK.store.getPreviousTourRate(c, tour.id);
                return `
                  <div class="check-row" style="align-items:center;padding:6px 0;">
                    <div style="width:62px;">
                      <div class="fw-700 text-sm">${esc(c)}</div>
                      ${prevR ? `<div class="muted num" style="font-size:10px;">Trước: ${NK.h.fmtNum(prevR)}</div>` : ""}
                    </div>
                    <span class="text-xs muted">1 ${esc(c)} =</span>
                    <input type="number" step="any" class="input input-sm num" style="flex:1;min-width:90px;text-align:right;" value="${Number(rates[c]) || 0}" data-action="update-rate" data-cur="${esc(c)}" aria-label="Tỷ giá ${esc(c)}">
                    <span class="text-xs muted">₫</span>
                    <label style="display:inline-flex;align-items:center;gap:3px;font-size:11.5px;margin:0 0 0 6px;cursor:pointer;" title="Hiện ở ví mang đi / ngày về">
                      <input type="checkbox" ${bagSet.has(c) ? "checked" : ""} ${c === pf || c === "USD" ? "disabled" : ""} data-action="cur-toggle-bag" data-cur="${esc(c)}">
                      Ví
                    </label>
                    ${canDelete ? `<button type="button" class="btn btn-xs btn-ghost muted" data-action="cur-delete" data-cur="${esc(c)}" data-secondary="${isSec ? "1" : "0"}" title="Xóa mã ${esc(c)}">×</button>` : `<span style="width:24px;"></span>`}
                  </div>
                `;
              }).join("")}
            </div>
          </div>
          <div class="modal-footer">
            <span class="text-xs muted">Tỷ giá áp dụng cho Chi tiêu, Tiền Tip và Option Tour.</span>
            <button type="button" class="btn btn-sm btn-primary" data-action="${closeAct}">Xong</button>
          </div>
        </div>
      </div>
    `;
  }

  function openAddIncidentModal() {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const { icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Ghi nhận Sự cố &amp; Cách xử lý</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="inc-form" class="modal-body" data-action="save-incident-form">
            <div class="field">
              <label>Xảy ra vào ngày</label>
              <select name="dayIndex" class="select select-sm">
                ${tour.days.map((d, i) => `<option value="${i}" ${i === tour.activeDayIndex ? "selected" : ""}>Ngày ${i + 1}: ${NK.h.esc(d.title)}</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Chọn nhanh mẫu sự cố</label>
              <div class="chip-group">
                ${(NK.INCIDENT_TEMPLATES || []).map((tpl) => `<button type="button" class="chip" style="font-size:11.5px;padding:3px 9px;" data-action="inc-fill-tpl" data-key="${NK.h.esc(tpl.key)}">${NK.h.esc(tpl.label)}</button>`).join("")}
              </div>
            </div>
            <div class="field"><label>Chuyện gì đã xảy ra? *</label><textarea id="inc-what" name="what" class="textarea" required placeholder="VD: Khách làm rơi hộ chiếu / Xe hỏng giữa đường..."></textarea></div>
            <div class="field"><label>Đã xử lý như thế nào?</label><textarea id="inc-action" name="action" class="textarea" placeholder="Các bước xử lý, thời gian/chi phí phát sinh..."></textarea></div>
            <div class="field"><label>Bài học rút ra cho lần sau</label><textarea name="lesson" class="textarea" style="min-height:60px;"></textarea></div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="inc-form" class="btn btn-sm btn-primary">Lưu sự cố</button>
          </div>
        </div>
      </div>
    `;
  }

  function openAddContactModal() {
    const { icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Thêm đầu mối địa phương tin cậy</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="tc2-form" class="modal-body" data-action="save-contact-form">
            <div class="grid-2">
              <div class="field"><label>Họ tên *</label><input type="text" name="name" class="input" required></div>
              <div class="field"><label>Vai trò</label><input type="text" name="role" class="input" placeholder="Tài xế / Local Guide / Nhà hàng / Phòng khám"></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>Thành phố / Khu vực</label><input type="text" name="city" class="input" placeholder="VD: Bắc Kinh"></div>
              <div class="field"><label>Số điện thoại</label><input type="tel" name="phone" class="input"></div>
            </div>
            <div class="grid-2">
              <div class="field"><label>Đánh giá (1–5 sao)</label><select name="rating" class="select"><option value="5">5 sao</option><option value="4">4 sao</option><option value="3">3 sao</option><option value="0">Không đánh giá</option></select></div>
              <div class="field"><label>Ghi chú ngắn</label><input type="text" name="note" class="input" placeholder="Chạy êm, đúng giờ, nhiệt tình..."></div>
            </div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="tc2-form" class="btn btn-sm btn-primary">Lưu danh bạ</button>
          </div>
        </div>
      </div>
    `;
  }

  function openMoveDayReasonModal(fromDay, stopIndex, toDay) {
    const tour = NK.store.getActiveTour();
    const stop = tour && tour.days[fromDay] && tour.days[fromDay].stops[stopIndex];
    if (!stop) return;
    const { esc, icon } = NK.h;
    modalRoot(true).innerHTML = `
      <div class="modal-backdrop" data-action="cancel-move-day">
        <div class="modal-panel" data-stop-propagation="1">
          <div class="modal-header">
            <h2 class="modal-title">Chuyển điểm sang Ngày ${toDay + 1}</h2>
            <button type="button" class="icon-btn" data-action="cancel-move-day">${icon("i-x")}</button>
          </div>
          <form id="mv-reason-form" class="modal-body" data-action="confirm-move-day" data-from="${fromDay}" data-index="${stopIndex}" data-to="${toDay}">
            <p class="text-sm" style="margin-top:0;">Chuyển <strong>${esc(stop.title)}</strong> từ <em>Ngày ${fromDay + 1}</em> sang <em>Ngày ${toDay + 1}</em>.</p>
            <div class="field">
              <label>Lý do đổi lịch (tùy chọn — lưu vào nhật ký Gốc / Thực tế)</label>
              <input type="text" name="reason" id="mv-reason-input" class="input" placeholder="VD: Trời mưa, kẹt xe, hết vé...">
              <div class="chip-group" style="margin-top:6px;">
                ${["Trời mưa / Thời tiết", "Kẹt xe", "Hết vé / Đóng cửa", "Tối ưu đường đi"].map((r) => `
                  <button type="button" class="chip" data-action="fill-mv-reason" data-val="${esc(r)}">${esc(r)}</button>
                `).join("")}
              </div>
            </div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="cancel-move-day">Hủy</button>
            <button type="submit" form="mv-reason-form" class="btn btn-sm btn-primary">Xác nhận chuyển</button>
          </div>
        </div>
      </div>
    `;
  }

  function tzOffsetOptions(currentVal) {
    const cur = (currentVal === "" || currentVal === undefined || currentVal === null) ? "" : String(Number(currentVal));
    const opts = [
      ["", "Tự động theo ngoại tệ chính"],
      ["7", "UTC+7 (Việt Nam / Thái Lan)"],
      ["8", "UTC+8 (Trung Quốc / Đài Loan / HK / Sing)"],
      ["9", "UTC+9 (Nhật Bản / Hàn Quốc)"],
      ["10", "UTC+10 (Úc - Sydney)"],
      ["1", "UTC+1 (Châu Âu)"],
      ["0", "UTC+0 (Anh)"],
      ["-5", "UTC-5 (Mỹ Đông)"]
    ];
    return opts.map(([v, lbl]) => `<option value="${v}" ${v === cur ? "selected" : ""}>${NK.h.esc(lbl)}</option>`).join("");
  }

  function openEditExpenseModal(expenseId) {
    const tour = NK.store.getActiveTour();
    const exp = tour && tour.finance && (tour.finance.expenses || []).find((x) => x.id === expenseId);
    if (!exp) return;
    const { esc, icon } = NK.h;
    const currencies = NK.store.getTourCurrencies(tour);
    const groups = tour.groups || [];
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Sửa khoản thu / chi</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="edit-exp-form" class="modal-body" data-action="save-edit-expense-form" data-id="${esc(exp.id)}">
            <div class="grid-2">
              <div class="field">
                <label>Loại khoản</label>
                <select name="category" class="select">
                  <option value="tour" ${exp.category === "tour" ? "selected" : ""}>Chi cho Đoàn</option>
                  <option value="personal" ${exp.category === "personal" ? "selected" : ""}>Chi Cá nhân</option>
                  <option value="income" ${exp.category === "income" ? "selected" : ""}>Khoản Thu</option>
                </select>
              </div>
              <div class="field">
                <label>Phương thức thanh toán</label>
                <select name="payMethod" class="select">
                  <option value="cash" ${exp.payMethod !== "digital" ? "selected" : ""}>Tiền mặt</option>
                  <option value="digital" ${exp.payMethod === "digital" ? "selected" : ""}>Ví ĐT / Thẻ (Alipay, WeChat...)</option>
                </select>
              </div>
            </div>
            <div class="grid-3">
              <div class="field">
                <label>Số tiền (gõ được 200/2) *</label>
                <input type="text" inputmode="decimal" name="amount" class="input num" value="${Number(exp.amount) || 0}" required>
              </div>
              <div class="field">
                <label>Tiền tệ</label>
                <select name="currency" class="select">${currencies.map((c) => `<option value="${esc(c)}" ${c === (exp.currency || "VND") ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
              </div>
              <div class="field">
                <label>Ngày</label>
                <select name="dayIndex" class="select">${tour.days.map((d, i) => `<option value="${i}" ${i === exp.dayIndex ? "selected" : ""}>Ngày ${i + 1}</option>`).join("")}</select>
              </div>
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Nội dung *</label>
                <input type="text" name="note" class="input" value="${esc(exp.note || "")}" required>
              </div>
              <div class="field">
                <label>Thẻ phân loại</label>
                <select name="tag" class="select">
                  <option value="">-- Không gắn thẻ --</option>
                  ${(NK.EXPENSE_TAGS || []).map((tg) => `<option value="${esc(tg)}" ${exp.tag === tg ? "selected" : ""}>${esc(tg)}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="btn-row" style="gap:12px;margin-bottom:6px;">
              <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;margin:0;">
                <input type="checkbox" name="needReimburse" ${exp.needReimburse ? "checked" : ""} style="width:15px;height:15px;accent-color:var(--primary);">
                <span>Cần công ty hoàn lại</span>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;margin:0;">
                <input type="checkbox" name="missingReceipt" ${exp.missingReceipt ? "checked" : ""} style="width:15px;height:15px;accent-color:var(--primary);">
                <span>Chưa có hóa đơn</span>
              </label>
            </div>
            <div class="grid-2">
              <div class="field">
                <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin-top:6px;">
                  <input type="checkbox" name="isAdvance" ${exp.isAdvance ? "checked" : ""} style="width:16px;height:16px;accent-color:var(--primary);">
                  <span>Khoản ứng hộ khách (chờ thu lại)</span>
                </label>
              </div>
              <div class="field">
                <label>Nhóm ứng hộ (tùy chọn)</label>
                <select name="advanceGroupId" class="select">
                  <option value="">-- Không chọn --</option>
                  ${groups.map((g) => `<option value="${esc(g.id)}" ${g.id === exp.advanceGroupId ? "selected" : ""}>${esc(g.name)}</option>`).join("")}
                </select>
              </div>
            </div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="edit-exp-form" class="btn btn-sm btn-primary">${icon("i-check", "icon-sm")} Lưu thay đổi</button>
          </div>
        </div>
      </div>
    `;
  }

  function openShiftDayModal(dayIndex) {
    const tour = NK.store.getActiveTour();
    const day = tour && tour.days[dayIndex];
    if (!day) return;
    const { esc, icon } = NK.h;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Dời giờ ${esc(day.title)}</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <p class="text-sm muted" style="margin-top:0;">Cộng/trừ nhanh giờ dự kiến cho các điểm trong ngày khi xe kẹt hoặc đổi kế hoạch (có thể <strong>Hoàn tác</strong> nếu nhầm).</p>
            <div class="field">
              <label style="display:inline-flex;align-items:center;gap:7px;cursor:pointer;">
                <input type="checkbox" id="shift-pending-only" checked style="width:16px;height:16px;accent-color:var(--primary);">
                <span>Chỉ dời các điểm <strong>Chưa đi / Đang ở đây</strong> (giữ nguyên điểm đã xong)</span>
              </label>
            </div>
            <div class="btn-row" style="gap:8px;justify-content:center;margin-top:10px;">
              ${[-60, -30, -15, 15, 30, 60].map((m) => `
                <button type="button" class="btn ${m > 0 ? "btn-primary" : ""}" data-action="apply-shift-day" data-day="${dayIndex}" data-delta="${m}">${m > 0 ? "+" : ""}${m} phút</button>
              `).join("")}
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Đóng</button>
          </div>
        </div>
      </div>
    `;
  }

  function openSwapDaysModal(dayIndex) {
    const tour = NK.store.getActiveTour();
    if (!tour || tour.days.length < 2) return;
    const { esc, icon } = NK.h;
    const opts = (sel) => tour.days.map((d, i) => `<option value="${i}" ${i === sel ? "selected" : ""}>Ngày ${i + 1}: ${esc(d.title)}</option>`).join("");
    const other = dayIndex === 0 ? 1 : 0;
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Hoán đổi nguyên 2 ngày</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <form id="swap-days-form" class="modal-body" data-action="apply-swap-days-form">
            <p class="text-sm muted" style="margin-top:0;">Đổi toàn bộ danh sách điểm dừng và lưu ý giữa 2 ngày (giữ nguyên ngày lịch và ghi vào <em>Gốc / Thực tế</em>).</p>
            <div class="field"><label>Ngày thứ nhất</label><select name="dayA" class="select">${opts(dayIndex)}</select></div>
            <div class="field"><label>Đổi chỗ với ngày</label><select name="dayB" class="select">${opts(other)}</select></div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Hủy</button>
            <button type="submit" form="swap-days-form" class="btn btn-sm btn-primary">${icon("i-arrow-up-down", "icon-sm")} Hoán đổi ngay</button>
          </div>
        </div>
      </div>
    `;
  }

  function openCloneTourModal(tourId) {
    const src = (NK.store.getState().tours || []).find((x) => x.id === tourId);
    if (!src) return;
    const { esc, icon, todayIso } = NK.h;
    modalRoot(true).innerHTML = `
      <div class="modal-backdrop" data-action="close-secondary-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Dùng lại tuyến này (Nhân bản)</h2>
            <button type="button" class="icon-btn" data-action="close-secondary-modal">${icon("i-x")}</button>
          </div>
          <form id="clone-tour-form" class="modal-body" data-action="confirm-clone-tour-form" data-id="${esc(src.id)}">
            <p class="text-sm muted" style="margin-top:0;">Giữ nguyên <strong>${src.days.length} ngày lịch trình, ghi chú điểm, GPS, tỷ giá &amp; mức Tip</strong>; tự làm sạch nhóm khách, chi tiêu, sự cố, ghi chú nhanh và checklist cũ.</p>
            <div class="field"><label>Tên tour mới *</label><input type="text" name="title" class="input" value="${esc(src.title)} (Đoàn mới)" required></div>
            <div class="field"><label>Ngày khởi hành mới *</label><input type="date" name="departureDate" class="input" value="${todayIso()}" required></div>
          </form>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-secondary-modal">Hủy</button>
            <button type="submit" form="clone-tour-form" class="btn btn-sm btn-primary">${icon("i-copy", "icon-sm")} Tạo tour từ mẫu</button>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- Offline Photo Annotation (#64) ---------- */
  let annotateCtx = null;

  function drawAnnotateCanvas() {
    if (!annotateCtx) return;
    const { canvas, img, strokes, activeStroke } = annotateCtx;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const lw = Math.max(4, Math.round(Math.min(canvas.width, canvas.height) / 140));
    const renderStroke = (st) => {
      if (!st || !st.points || !st.points.length) return;
      ctx.save();
      ctx.strokeStyle = st.color || "#EF4444";
      ctx.fillStyle = st.color || "#EF4444";
      ctx.lineWidth = lw;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const p0 = st.points[0];
      const p1 = st.points[st.points.length - 1];
      if (st.tool === "circle") {
        const cx = (p0.x + p1.x) / 2;
        const cy = (p0.y + p1.y) / 2;
        const rx = Math.max(8, Math.abs(p1.x - p0.x) / 2);
        const ry = Math.max(8, Math.abs(p1.y - p0.y) / 2);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (st.tool === "arrow") {
        const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        const head = Math.max(16, lw * 4.5);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p1.x - head * Math.cos(angle - Math.PI / 6), p1.y - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(p1.x - head * Math.cos(angle + Math.PI / 6), p1.y - head * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < st.points.length; i++) ctx.lineTo(st.points[i].x, st.points[i].y);
        ctx.stroke();
      }
      ctx.restore();
    };
    strokes.forEach(renderStroke);
    if (activeStroke) renderStroke(activeStroke);
  }

  async function openPhotoAnnotateModal(photoId, caption) {
    const dataUrl = await NK.db.getPhoto(photoId);
    if (!dataUrl) {
      NK.h.toast("Không tìm thấy dữ liệu ảnh này.");
      return;
    }
    closeLightbox();
    const { esc, icon } = NK.h;
    modalRoot(true).innerHTML = `
      <div class="modal-backdrop" data-action="close-secondary-modal">
        <div class="modal-panel modal-lg" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Đánh dấu lên ảnh${caption ? `: ${esc(caption)}` : ""}</h2>
            <button type="button" class="icon-btn" data-action="close-secondary-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <div class="btn-row" style="justify-content:space-between;margin-bottom:8px;gap:6px;">
              <div class="chip-group">
                <button type="button" class="chip selected" data-action="ann-tool" data-tool="circle">Khoanh tròn</button>
                <button type="button" class="chip" data-action="ann-tool" data-tool="arrow">Mũi tên</button>
                <button type="button" class="chip" data-action="ann-tool" data-tool="free">Vẽ tay</button>
              </div>
              <div class="btn-row" style="gap:6px;">
                <button type="button" class="annotate-dot active" style="background:#EF4444;" data-action="ann-color" data-color="#EF4444" aria-label="Màu đỏ"></button>
                <button type="button" class="annotate-dot" style="background:#FACC15;" data-action="ann-color" data-color="#FACC15" aria-label="Màu vàng"></button>
                <button type="button" class="annotate-dot" style="background:#FFFFFF;" data-action="ann-color" data-color="#FFFFFF" aria-label="Màu trắng"></button>
                <button type="button" class="btn btn-xs" data-action="ann-undo">Lùi nét</button>
              </div>
            </div>
            <div class="annotate-canvas-wrap">
              <canvas id="annotate-canvas"></canvas>
            </div>
            <div class="field-hint">Kéo ngón tay hoặc chuột lên ảnh để khoanh vị trí xe đỗ, cổng vào, WC...</div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-secondary-modal">Hủy</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="ann-save">${icon("i-check", "icon-sm")} Lưu ảnh đã đánh dấu</button>
          </div>
        </div>
      </div>
    `;
    const canvas = document.getElementById("annotate-canvas");
    if (!canvas) return;
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      canvas.width = Math.round((img.width || 1) * scale);
      canvas.height = Math.round((img.height || 1) * scale);
      annotateCtx = { photoId, prevDataUrl: dataUrl, canvas, img, tool: "circle", color: "#EF4444", strokes: [], activeStroke: null };
      drawAnnotateCanvas();
      const getPt = (e) => {
        const r = canvas.getBoundingClientRect();
        return {
          x: (e.clientX - r.left) * (canvas.width / Math.max(1, r.width)),
          y: (e.clientY - r.top) * (canvas.height / Math.max(1, r.height))
        };
      };
      canvas.addEventListener("pointerdown", (e) => {
        if (!annotateCtx) return;
        canvas.setPointerCapture(e.pointerId);
        const pt = getPt(e);
        annotateCtx.activeStroke = { tool: annotateCtx.tool, color: annotateCtx.color, points: [pt] };
        drawAnnotateCanvas();
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!annotateCtx || !annotateCtx.activeStroke) return;
        annotateCtx.activeStroke.points.push(getPt(e));
        drawAnnotateCanvas();
      });
      const finish = () => {
        if (!annotateCtx || !annotateCtx.activeStroke) return;
        if (annotateCtx.activeStroke.points.length > 1) annotateCtx.strokes.push(annotateCtx.activeStroke);
        annotateCtx.activeStroke = null;
        drawAnnotateCanvas();
      };
      canvas.addEventListener("pointerup", finish);
      canvas.addEventListener("pointercancel", finish);
    };
    img.src = dataUrl;
  }

  function setAnnotateTool(tool) {
    if (!annotateCtx) return;
    annotateCtx.tool = tool;
    document.querySelectorAll('[data-action="ann-tool"]').forEach((b) => b.classList.toggle("selected", b.getAttribute("data-tool") === tool));
  }

  function setAnnotateColor(color) {
    if (!annotateCtx) return;
    annotateCtx.color = color;
    document.querySelectorAll('[data-action="ann-color"]').forEach((b) => b.classList.toggle("active", b.getAttribute("data-color") === color));
  }

  function undoAnnotateStroke() {
    if (!annotateCtx) return;
    annotateCtx.strokes.pop();
    drawAnnotateCanvas();
  }

  function getAnnotateCtx() {
    return annotateCtx;
  }

  function openSignboardModal() {
    const tour = NK.store.getActiveTour();
    const { esc, icon } = NK.h;
    const bus = (tour && tour.contacts && tour.contacts.busPlate) || "";
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Bảng chữ phóng to / Xuất ảnh PNG</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            ${(bus || tour) ? `
              <div class="chip-group" style="margin-bottom:8px;">
                ${bus ? `<button type="button" class="chip" data-action="sb-fill" data-val="${esc("Xe: " + bus)}">Biển số: ${esc(bus)}</button>` : ""}
                <button type="button" class="chip" data-action="sb-fill" data-val="Tập trung tại Cổng chính">Điểm hẹn</button>
              </div>
            ` : ""}
            <div class="field">
              <label>Nội dung chính (cỡ rất to) *</label>
              <input type="text" id="sb-title" class="input" placeholder="VD: 京A·88888 / Chờ ở Cổng Đông / Tên khách đón...">
            </div>
            <div class="grid-2">
              <div class="field"><label>Giờ nổi bật (tùy chọn)</label><input type="text" id="sb-time" class="input num" placeholder="VD: 15:30"></div>
              <div class="field"><label>Ghi chú nhỏ (tùy chọn)</label><input type="text" id="sb-sub" class="input" placeholder="VD: Có mặt trước 10 phút"></div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="export-signboard-png">${icon("i-image", "icon-sm")} Tải ảnh PNG</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="show-signboard-fullscreen">${icon("i-maximize", "icon-sm")} Phóng to</button>
          </div>
        </div>
      </div>
    `;
    const inp = document.getElementById("sb-title");
    if (inp) setTimeout(() => inp.focus(), 40);
  }

  function openFullscreenSignboard(title, subtitle, time) {
    const lb = document.getElementById("lightbox-root");
    if (!lb) return;
    const { esc } = NK.h;
    lb.innerHTML = `
      <div class="address-card-overlay">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:13px;font-weight:700;color:#64748B;text-transform:uppercase;">Bảng thông báo</span>
          <button type="button" class="btn btn-sm" style="border-color:#0F172A;color:#0F172A;background:#FFF;" data-action="close-lightbox">Đóng</button>
        </div>
        <div class="address-card-content">
          ${time ? `<div style="font-size:clamp(34px,9vw,72px);font-weight:900;color:#DC2626;margin-bottom:10px;">${esc(time)}</div>` : ""}
          <div class="address-card-local" style="font-size:clamp(30px,8vw,64px);">${esc(title)}</div>
          ${subtitle ? `<div class="address-card-sub">${esc(subtitle)}</div>` : ""}
        </div>
        <div style="text-align:center;font-size:12px;color:#64748B;">Chạm "Đóng" hoặc nhấn ESC để quay lại.</div>
      </div>
    `;
  }

  function openPickPlaceModal() {
    const places = (NK.store.getState().places || []).slice().sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    );
    const { esc, icon } = NK.h;
    const renderItems = (list) => list.length ? list.map((p) => {
      const tm = NK.STOP_TYPES[p.type] || NK.STOP_TYPES.sight;
      return `
        <div class="contact-row" style="cursor:pointer;" data-action="pick-place-apply" data-id="${esc(p.id)}">
          <div style="min-width:0;flex:1;">
            <div class="fw-600 text-sm">${esc(p.title)} ${p.city ? `<span class="text-xs muted">(${esc(p.city)})</span>` : ""}</div>
            <div class="text-xs muted">${esc(tm.label)}${p.localName ? ` · ${esc(p.localName)}` : ""}</div>
          </div>
          <span class="btn btn-xs btn-primary">Chọn</span>
        </div>
      `;
    }).join("") : `<p class="text-sm muted" style="text-align:center;">Không tìm thấy điểm nào trong Kho.</p>`;

    modalRoot(true).innerHTML = `
      <div class="modal-backdrop" data-action="close-secondary-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Chọn điểm từ Kho (${places.length})</h2>
            <button type="button" class="icon-btn" data-action="close-secondary-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <input type="search" id="pick-place-search" class="input input-sm" placeholder="Tìm theo tên, thành phố..." style="margin-bottom:8px;">
            <div id="pick-place-list">${renderItems(places.slice(0, 60))}</div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-secondary-modal">Đóng</button>
          </div>
        </div>
      </div>
    `;
    const inp = document.getElementById("pick-place-search");
    const box = document.getElementById("pick-place-list");
    if (inp && box) {
      inp.addEventListener("input", () => {
        const q = inp.value.trim().toLowerCase();
        const f = q ? places.filter((p) => `${p.title} ${p.localName || ""} ${p.city || ""}`.toLowerCase().includes(q)) : places;
        box.innerHTML = renderItems(f.slice(0, 60));
      });
      setTimeout(() => inp.focus(), 40);
    }
  }

  function openCompactItineraryModal(dayIndex, allDays) {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const { esc, icon } = NK.h;
    const showAll = Boolean(allDays);
    const days = showAll ? tour.days.map((d, i) => ({ d, i })) : [{ d: tour.days[dayIndex] || tour.days[0], i: dayIndex || 0 }];
    const lb = document.getElementById("lightbox-root");
    if (!lb) return;
    lb.innerHTML = `
      <div class="modal-backdrop" data-action="close-lightbox" style="background:rgba(15,23,42,0.75);">
        <div class="modal-panel modal-lg" data-stop-propagation="1" style="background:#FFFFFF;color:#0F172A;">
          <div class="modal-header">
            <div>
              <h2 class="modal-title" style="color:#0F172A;">${esc(tour.title)}</h2>
              <div class="text-xs" style="color:#475569;">${tour.departureDate ? `Khởi hành ${esc(NK.h.fmtDateShort(tour.departureDate))} · ` : ""}Chế độ xem gọn (chụp màn hình gửi khách)</div>
            </div>
            <div class="btn-row" style="gap:5px;">
              <button type="button" class="btn btn-xs ${!showAll ? "btn-primary" : ""}" data-action="compact-itin-mode" data-day="${dayIndex || 0}" data-all="0">Ngày này</button>
              <button type="button" class="btn btn-xs ${showAll ? "btn-primary" : ""}" data-action="compact-itin-mode" data-day="${dayIndex || 0}" data-all="1">Cả tour</button>
              <button type="button" class="icon-btn" data-action="close-lightbox">${icon("i-x")}</button>
            </div>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
            ${days.map(({ d }) => {
              const stops = (d.stops || []).filter((s) => s.type !== "transit" && s.status !== "moved");
              return `
                <div style="border:1px solid #E2E8F0;border-radius:10px;padding:10px 12px;">
                  <div style="font-weight:700;font-size:14.5px;color:#1E3A5F;margin-bottom:6px;">${esc(d.title)}</div>
                  ${stops.length ? stops.map((s) => {
                    const docs = (s.docs || []).filter((x) => x === "Hộ chiếu gốc" || x === "Visa");
                    return `
                      <div style="padding:4px 0;border-bottom:1px dashed #E2E8F0;font-size:13.5px;">
                        ${s.time ? `<strong style="color:#1E3A5F;margin-right:6px;">${esc(s.time)}</strong>` : ""}
                        <strong>${esc(s.title)}</strong>
                        ${docs.length ? ` <span style="color:#B91C1C;font-size:11.5px;font-weight:700;">[${esc(docs.join(", "))}]</span>` : ""}
                      </div>
                    `;
                  }).join("") : `<div style="font-size:12.5px;color:#64748B;">Chưa có điểm nào.</div>`}
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>
    `;
  }

  function openSplitCalcModal() {
    const tour = NK.store.getActiveTour();
    const { esc, icon, fmtMoney } = NK.h;
    const pf = (tour && tour.finance && tour.finance.primaryForeign) || "RMB";
    const pax = (tour && NK.store.getTotalPax(tour)) || 1;
    const curs = NK.store.getTourCurrencies(tour);
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Máy tính chia tiền nhanh</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <div class="grid-3">
              <div class="field"><label>Tổng tiền</label><input type="text" inputmode="decimal" id="sc-total" class="input num" placeholder="VD: 1280" autofocus></div>
              <div class="field"><label>Tiền tệ</label><select id="sc-cur" class="select">${curs.map((c) => `<option value="${esc(c)}" ${c === pf ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
              <div class="field"><label>Chia cho (khách/người)</label><input type="number" id="sc-pax" class="input num" min="1" value="${pax}"></div>
            </div>
            <div class="stat-box" id="sc-result" style="text-align:center;margin-top:8px;">
              <div class="stat-label">Mỗi người cần đóng</div>
              <div class="stat-value">0</div>
              <div class="stat-sub">Nhập tổng tiền để tính</div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Đóng</button>
            <button type="button" class="btn btn-sm btn-primary" data-action="sc-copy">${icon("i-copy", "icon-sm")} Copy kết quả</button>
          </div>
        </div>
      </div>
    `;
    const recalc = () => {
      const tot = NK.h.evalSimpleAmount((document.getElementById("sc-total") || {}).value);
      const cur = (document.getElementById("sc-cur") || {}).value || pf;
      const n = Math.max(1, Number((document.getElementById("sc-pax") || {}).value) || 1);
      const each = Math.round((tot / n) * 100) / 100;
      const rates = tour ? NK.store.getEffectiveRates(tour) : { VND: 1 };
      const vnd = cur === "VND" ? each : each * (Number(rates[cur]) || 0);
      const box = document.getElementById("sc-result");
      if (box) {
        box.innerHTML = `<div class="stat-label">Mỗi người cần đóng (${n} phần)</div><div class="stat-value">${esc(fmtMoney(each, cur))}</div>${cur !== "VND" && vnd > 0 ? `<div class="stat-sub">≈ ${esc(fmtMoney(vnd, "VND"))} / người</div>` : ""}`;
        box.dataset.copy = `Chia ${fmtMoney(tot, cur)} / ${n} người = ${fmtMoney(each, cur)} / người${cur !== "VND" && vnd > 0 ? ` (≈ ${fmtMoney(vnd, "VND")})` : ""}`;
      }
    };
    ["sc-total", "sc-cur", "sc-pax"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", recalc);
      if (el) el.addEventListener("change", recalc);
    });
    const inp = document.getElementById("sc-total");
    if (inp) setTimeout(() => inp.focus(), 40);
  }

  function openExchangeLogModal() {
    const tour = NK.store.getActiveTour();
    if (!tour) return;
    const { esc, icon, fmtMoney, fmtNum } = NK.h;
    const logs = tour.exchangeLogs || [];
    const pf = (tour.finance && tour.finance.primaryForeign) || "RMB";
    const curs = NK.store.getTourCurrencies(tour).filter((c) => c !== "VND");
    const usedCurs = Array.from(new Set(logs.map((x) => x.currency)));
    modalRoot().innerHTML = `
      <div class="modal-backdrop" data-action="close-modal">
        <div class="modal-panel" data-stop-propagation="1" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 class="modal-title">Lịch sử các lần đổi tiền (${logs.length})</h2>
            <button type="button" class="icon-btn" data-action="close-modal">${icon("i-x")}</button>
          </div>
          <div class="modal-body">
            <form data-action="add-exchange-log-form" style="margin-bottom:10px;">
              <div class="grid-3" style="gap:6px;">
                <div class="field"><label>Số ngoại tệ nhận</label><input type="number" step="any" name="foreign" class="input input-sm num" placeholder="VD: 1000" required></div>
                <div class="field"><label>Loại tiền</label><select name="currency" class="select select-sm">${curs.map((c) => `<option value="${esc(c)}" ${c === pf ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
                <div class="field"><label>Tổng VND đã trả</label><input type="text" inputmode="decimal" name="vnd" class="input input-sm num" placeholder="VD: 4.000.000" required></div>
              </div>
              <div class="input-group" style="gap:6px;">
                <input type="text" name="note" class="input input-sm" placeholder="Ghi chú đợt đổi (VD: Đổi tại VN / Đổi thêm)">
                <button type="submit" class="btn btn-sm btn-primary">${icon("i-plus", "icon-sm")} Ghi đợt đổi</button>
              </div>
            </form>
            ${usedCurs.length ? `
              <div class="divider"></div>
              <div class="fw-700 text-xs muted" style="margin-bottom:6px;">Tỷ giá bình quân</div>
              ${usedCurs.map((c) => {
                const av = NK.store.getExchangeAverage(tour, c);
                return `
                  <div class="contact-row">
                    <div class="text-sm"><strong>1 ${esc(c)} = ${fmtNum(av.avgRate)} ₫</strong> <span class="text-xs muted">(${fmtMoney(av.totalForeign, c)} ↔ ${fmtMoney(av.totalVnd, "VND")})</span></div>
                    <button type="button" class="btn btn-xs btn-primary" data-action="apply-avg-rate" data-cur="${esc(c)}" data-rate="${av.avgRate}">Áp cho tour</button>
                  </div>
                `;
              }).join("")}
            ` : ""}
            ${logs.length ? `
              <div class="divider"></div>
              ${logs.map((l) => {
                const r = Number(l.foreign) > 0 ? Math.round((Number(l.vnd) / Number(l.foreign)) * 100) / 100 : 0;
                return `
                  <div class="contact-row">
                    <div class="text-xs"><strong>${fmtMoney(l.foreign, l.currency)}</strong> = ${fmtMoney(l.vnd, "VND")} <span class="muted">(@${fmtNum(r)})${l.note ? ` · ${esc(l.note)}` : ""}</span></div>
                    <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-exchange-log" data-id="${esc(l.id)}">×</button>
                  </div>
                `;
              }).join("")}
            ` : `<p class="text-xs muted" style="margin:0;">Chưa ghi đợt đổi tiền nào.</p>`}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-sm" data-action="close-modal">Đóng</button>
          </div>
        </div>
      </div>
    `;
  }

  NK.modals = {
    closeModal,
    closeAllModals,
    closeLightbox,
    openLightbox,
    openAddressCard,
    openStopEditor,
    renderStopEditor,
    syncDraftFromForm,
    getEditorCtx,
    openTourManager,
    openTourCreateModal,
    setTourCreateTab,
    setParsedJsonPreview,
    openJsonImportWithPreview,
    getParsedJsonPreview,
    openTourEditModal,
    openCloneTourModal,
    openEditDayModal,
    openShiftDayModal,
    openSwapDaysModal,
    openEditContactsModal,
    openEditFlightsModal,
    openDiffModal,
    openZaloBriefModal,
    openQuickNoteModal,
    openTimerModal,
    openGlobalSearchModal,
    renderGlobalSearchResults,
    openAddOptionModal,
    openEditExpenseModal,
    openCurrencyModal,
    openAddIncidentModal,
    openAddContactModal,
    openMoveDayReasonModal,
    openPhotoAnnotateModal,
    setAnnotateTool,
    setAnnotateColor,
    undoAnnotateStroke,
    getAnnotateCtx,
    openSignboardModal,
    openFullscreenSignboard,
    openPickPlaceModal,
    openCompactItineraryModal,
    openSplitCalcModal,
    openExchangeLogModal
  };
})(window);
