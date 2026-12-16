/* ==========================================================================
   views-ops.js — Renderers for "Việc & Nhóm" and "Chi tiêu" tabs
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});

  function isTaskInSystemTemplate(stage, text) {
    const state = NK.store.getState();
    const tpl = (state && state.checklistTemplate && state.checklistTemplate[stage]) || [];
    const k = NK.h.normalizeKey(text);
    if (!k) return false;
    return tpl.some((t) => NK.h.normalizeKey(t) === k);
  }

  function renderChecklistStage(tour, key, title, hint) {
    const { esc, icon } = NK.h;
    const list = (tour.checklists && tour.checklists[key]) || [];
    const done = list.filter((x) => x.done).length;
    const pct = list.length ? Math.round((done / list.length) * 100) : 0;

    return `
      <section class="card" id="checklist-stage-${esc(key)}">
        <div class="card-header" style="margin-bottom:2px;">
          <div>
            <h3 class="card-title">${esc(title)}</h3>
            <div class="text-xs muted">${esc(hint)}</div>
          </div>
          <div class="btn-row" style="gap:6px;flex-shrink:0;">
            <button type="button" class="btn btn-xs btn-soft" data-action="save-stage-template" data-stage="${key}" title="Lưu riêng danh sách ${esc(title)} vào mẫu hệ thống">${icon("i-bookmark", "icon-sm")} Lưu mẫu</button>
            <span class="badge ${list.length && done === list.length ? "badge-success" : ""} num">${done}/${list.length}</span>
          </div>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>

        <div>
          ${list.length ? list.map((item, idx) => {
            const pinned = isTaskInSystemTemplate(key, item.text);
            return `
              <div class="check-row has-actions">
                <input type="checkbox" class="check-box" ${item.done ? "checked" : ""} data-action="toggle-task" data-stage="${key}" data-id="${esc(item.id)}" aria-label="${esc(item.text)}">
                <div class="check-text ${item.done ? "done" : ""}">
                  ${esc(item.text)}
                  ${pinned ? `<span class="badge badge-primary" style="margin-left:5px;font-size:10.5px;padding:1px 6px;">Hệ thống</span>` : ""}
                </div>
                <div class="check-row-actions">
                  <button type="button" class="btn btn-xs ${pinned ? "btn-soft" : "btn-ghost muted"}" data-action="pin-task-template" data-stage="${key}" data-id="${esc(item.id)}" title="${pinned ? "Đang lưu trong mẫu hệ thống — bấm để bỏ" : "Lưu mục này vào mẫu hệ thống cho các tour sau"}">${icon("i-bookmark", "icon-sm")}</button>
                  <button type="button" class="btn btn-xs btn-ghost" data-action="move-task" data-stage="${key}" data-index="${idx}" data-dir="-1" title="Lên">↑</button>
                  <button type="button" class="btn btn-xs btn-ghost" data-action="move-task" data-stage="${key}" data-index="${idx}" data-dir="1" title="Xuống">↓</button>
                  <button type="button" class="btn btn-xs btn-ghost" data-action="edit-task" data-stage="${key}" data-id="${esc(item.id)}" title="Sửa">${icon("i-edit", "icon-sm")}</button>
                  <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-task" data-stage="${key}" data-id="${esc(item.id)}" title="Xóa">×</button>
                </div>
              </div>
            `;
          }).join("") : `<p class="text-sm muted" style="margin:6px 0;">Chưa có đầu việc nào. Hãy tự thêm bên dưới.</p>`}
        </div>

        <form style="margin-top:10px;" data-action="add-task-form" data-stage="${key}">
          <div class="input-group">
            <input type="text" class="input input-sm" name="text" placeholder="Tự thêm việc cần làm (${esc(title.toLowerCase())})..." autocomplete="off">
            <button type="submit" class="btn btn-sm btn-primary">${icon("i-plus", "icon-sm")} Thêm</button>
          </div>
          <label style="display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:12.5px;color:var(--text-secondary);cursor:pointer;">
            <input type="checkbox" name="saveToSystem" style="width:15px;height:15px;accent-color:var(--primary);">
            <span>Lưu luôn vào <strong>mẫu hệ thống</strong> (tự có ở mọi tour sau)</span>
          </label>
        </form>
      </section>
    `;
  }

  function renderOpsChecklist(tour) {
    const { icon } = NK.h;
    const state = NK.store.getState();
    const tpl = (state && state.checklistTemplate) || { pre: [], during: [], post: [] };
    return `
      <section class="card" style="border-left:3.5px solid var(--primary);margin-bottom:12px;">
        <div class="card-header" style="margin-bottom:4px;">
          <h3 class="card-title">${icon("i-bookmark", "icon-sm")} Mẫu Checklist Hệ thống</h3>
          <span class="badge badge-primary num">${(tpl.pre || []).length} Trước · ${(tpl.during || []).length} Trong · ${(tpl.post || []).length} Sau</span>
        </div>
        <p class="text-xs muted" style="margin:0 0 10px;">
          Mục có nhãn <strong>Hệ thống</strong> (hoặc bấm biểu tượng đánh dấu bên cạnh từng dòng) sẽ <strong>tự động xuất hiện ở mọi tour mới</strong> — kể cả khi bạn tạo tay hay nhập file JSON.
        </p>
        <div class="btn-row">
          <button type="button" class="btn btn-sm btn-primary" data-action="save-checklist-template">${icon("i-bookmark", "icon-sm")} Lưu toàn bộ làm mẫu hệ thống</button>
          <button type="button" class="btn btn-sm" data-action="merge-checklist-template">${icon("i-plus", "icon-sm")} Bổ sung mẫu vào tour này</button>
          <button type="button" class="btn btn-xs btn-ghost muted" data-action="apply-checklist-template">${icon("i-refresh", "icon-sm")} Thay bằng mẫu</button>
        </div>
      </section>

      ${(() => {
        const gp = tour.groupPhotoPlan || { dayIndex: 0, note: "", done: false };
        return `
          <details class="fold" style="margin-bottom:12px;">
            <summary>
              <span>${icon("i-camera", "icon-sm")} <strong>Ảnh tập thể đoàn (Banner)</strong> <span class="text-xs muted">· ${gp.done ? "Đã chụp" : gp.note ? `Ngày ${Number(gp.dayIndex) + 1}: ${NK.h.esc(gp.note)}` : "Chưa đặt lịch"}</span></span>
            </summary>
            <div class="fold-body" style="padding-top:8px;">
              <div class="grid-3">
                <div class="field">
                  <label>Ngày chụp</label>
                  <select class="select select-sm" data-action="update-group-photo" data-field="dayIndex">
                    ${tour.days.map((d, i) => `<option value="${i}" ${i === Number(gp.dayIndex) ? "selected" : ""}>Ngày ${i + 1}</option>`).join("")}
                  </select>
                </div>
                <div class="field">
                  <label>Địa điểm / Lưu ý</label>
                  <input type="text" class="input input-sm" value="${NK.h.esc(gp.note || "")}" placeholder="VD: Cổng Thiên An Môn, mang banner" data-action="update-group-photo" data-field="note">
                </div>
                <div class="field" style="display:flex;align-items:flex-end;">
                  <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;margin-bottom:6px;font-size:13px;">
                    <input type="checkbox" ${gp.done ? "checked" : ""} data-action="toggle-group-photo-done" style="width:16px;height:16px;accent-color:var(--primary);">
                    <span>Đã chụp xong</span>
                  </label>
                </div>
              </div>
            </div>
          </details>
        `;
      })()}

      ${renderChecklistStage(tour, "pre", "Trước tour", "Chuẩn bị hồ sơ, đồ đoàn, đồ cá nhân trước khi khởi hành")}
      ${renderChecklistStage(tour, "during", "Trong tour", "Kiểm soát hàng ngày khi đang dẫn đoàn")}
      ${renderChecklistStage(tour, "post", "Sau tour", "Thu hồi thiết bị, đối soát tiền, tổng kết kinh nghiệm")}
    `;
  }

  function renderOpsGroups(tour) {
    const { esc, icon } = NK.h;
    const ui = NK.ui;
    const groups = tour.groups || [];
    const totalPax = NK.store.getTotalPax(tour);
    const splitPax = NK.store.getSplitPax(tour);
    const activePax = NK.store.getActivePax(tour);
    const mode = ui.groupCheckMode || "board";
    const boardedPax = groups.filter((g) => g.boarded && !g.splitOff).reduce((s, g) => s + (Number(g.pax) || 0), 0);
    const boardedGroups = groups.filter((g) => g.boarded && !g.splitOff).length;
    const activeGroups = groups.filter((g) => !g.splitOff).length;
    const roomCardGroups = groups.filter((g) => g.roomCardDone).length;
    const passportGroups = groups.filter((g) => g.passportHeld).length;
    const passportPax = groups.filter((g) => g.passportHeld).reduce((s, g) => s + (Number(g.pax) || 0), 0);
    const visibleGroups = ui.specialGuestsOnly ? groups.filter((g) => g.note && g.note.trim()) : groups;
    const eq = tour.equipment || { label: "Tai nghe thuyết minh", issued: 0, returned: 0 };

    return `
      <!-- Setup Group Count -->
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-users", "icon-sm")} Danh sách Nhóm (${groups.length} nhóm · ${totalPax} khách)</h3>
        </div>
        <form class="input-group" data-action="set-group-count-form">
          <input type="number" class="input input-sm" name="count" min="1" max="60" value="${groups.length || 7}" placeholder="Nhập số nhóm (VD: 7)" style="max-width:160px;">
          <button type="submit" class="btn btn-sm btn-primary">Tạo / Cập nhật số nhóm</button>
          <button type="button" class="btn btn-sm" data-action="add-one-group">+ 1 nhóm</button>
        </form>
        <div class="field-hint">Nhập số lượng nhóm (VD: 7) để sinh nhanh Nhóm 1 → Nhóm 7. Bạn có thể sửa tên từng nhóm, gắn số phòng và dùng chung cho điểm danh, tiền Tip và Option Tour.</div>

        <div class="divider"></div>

        <!-- Check mode selector (#15, #49, #79) -->
        <div class="btn-row" style="justify-content:space-between;margin-bottom:8px;gap:6px;">
          <div class="chip-group">
            <button type="button" class="chip ${mode === "board" ? "selected" : ""}" data-action="set-group-check-mode" data-mode="board">Lên xe (${boardedPax}/${activePax})</button>
            <button type="button" class="chip ${mode === "roomCard" ? "selected" : ""}" data-action="set-group-check-mode" data-mode="roomCard">Thẻ phòng (${roomCardGroups}/${groups.length})</button>
            <button type="button" class="chip ${mode === "passport" ? "selected" : ""}" data-action="set-group-check-mode" data-mode="passport">Hộ chiếu (${passportGroups}/${groups.length})</button>
          </div>
          <button type="button" class="btn btn-xs ${ui.specialGuestsOnly ? "btn-primary" : ""}" data-action="toggle-special-guests">
            Chỉ xem lưu ý đặc biệt
          </button>
        </div>

        <!-- Active mode summary & reset -->
        <div class="btn-row" style="justify-content:space-between;gap:6px;">
          <div class="btn-row" style="gap:6px;">
            ${mode === "board" ? `
              <button type="button" class="btn btn-xs ${ui.headcountByGroup ? "btn-primary" : ""}" data-action="toggle-board-mode" title="Đồng bộ số khách ở tab Hôm nay theo tick nhóm">
                ${icon("i-check", "icon-sm")} Lên xe: ${boardedPax}/${activePax} kh (${boardedGroups}/${activeGroups} nhóm)${splitPax ? ` · +${splitPax} tách đoàn` : ""}
              </button>
            ` : mode === "roomCard" ? `
              <span class="badge ${groups.length && roomCardGroups === groups.length ? "badge-success" : ""}">Thẻ phòng: ${roomCardGroups}/${groups.length} nhóm đã nhận/trả</span>
            ` : `
              <span class="badge ${passportGroups > 0 ? "badge-warn" : "badge-success"}">${passportGroups > 0 ? `Đang giữ HC: ${passportGroups} nhóm (${passportPax} kh)` : "Đã trả hết hộ chiếu"}</span>
            `}
            <button type="button" class="btn btn-xs" data-action="reset-boarding">Bỏ tick hết</button>
            ${mode === "board" && groups.length > 0 ? `<button type="button" class="btn btn-xs" data-action="save-boarding-round" title="Lưu mốc giờ điểm danh chặng này">Lưu chặng</button>` : ""}
            ${mode === "board" && groups.length > 0 ? `<button type="button" class="btn btn-xs" data-action="copy-boarding-status" title="Copy tình trạng điểm danh gửi Local Guide">${icon("i-copy", "icon-sm")} Copy sĩ số</button>` : ""}
            ${mode === "board" && splitPax > 0 ? `<button type="button" class="btn btn-xs btn-soft" data-action="clear-all-split">Bỏ tách đoàn</button>` : ""}
          </div>
        </div>

        <div style="margin-top:8px;">
          ${visibleGroups.length ? visibleGroups.map((g) => {
            const isChecked = mode === "roomCard" ? Boolean(g.roomCardDone) : mode === "passport" ? Boolean(g.passportHeld) : Boolean(g.boarded);
            const isSplit = Boolean(g.splitOff);
            const chkTitle = mode === "roomCard" ? "Tick đã nhận/trả thẻ phòng" : mode === "passport" ? "Tick đang giữ hộ chiếu" : "Tick đã lên xe";
            return `
            <div class="group-row" style="${mode === "board" && isSplit ? "opacity:0.62;" : ""}">
              <div class="group-row-main">
                <input type="checkbox" class="check-box" ${isChecked ? "checked" : ""} ${mode === "board" && isSplit ? "disabled" : ""} data-action="toggle-group-boarded" data-id="${esc(g.id)}" title="${chkTitle}">
                <input type="text" class="input input-sm fw-600" style="flex:1;min-width:115px;" value="${esc(g.name)}" placeholder="Tên nhóm (VD: Anh Tuấn)" data-action="update-group-field" data-id="${esc(g.id)}" data-field="name">
                <div style="display:flex;align-items:center;gap:4px;">
                  <input type="number" class="input input-sm num" style="width:58px;text-align:center;" min="0" value="${Number(g.pax) || 0}" data-action="update-group-field" data-id="${esc(g.id)}" data-field="pax" aria-label="Số khách">
                  <span class="text-xs muted">kh</span>
                </div>
                <input type="text" class="input input-sm" style="width:96px;" value="${esc(g.rooms || "")}" placeholder="Phòng" data-action="update-group-field" data-id="${esc(g.id)}" data-field="rooms" aria-label="Số phòng">
                <button type="button" class="btn btn-xs ${isSplit ? "btn-primary" : "btn-ghost muted"}" data-action="toggle-group-split" data-id="${esc(g.id)}" title="Đánh dấu tách đoàn / nghỉ ở KS (tự trừ khỏi sĩ số lên xe)">${isSplit ? "Tách đoàn" : "Tách"}</button>
                <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-group" data-id="${esc(g.id)}" title="Xóa nhóm">×</button>
              </div>
              <div class="grid-3" style="padding-left:30px;gap:6px;">
                <input type="text" class="input input-sm" value="${esc(g.note || "")}" placeholder="Lưu ý (ăn chay, say xe...)" data-action="update-group-field" data-id="${esc(g.id)}" data-field="note">
                <div style="display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:4px;">
                  <input type="text" class="input input-sm" style="min-width:0;" value="${esc(g.visaSeq || "")}" placeholder="STT visa" data-action="update-group-field" data-id="${esc(g.id)}" data-field="visaSeq" aria-label="STT visa đoàn">
                  <input type="text" class="input input-sm" style="min-width:0;" value="${esc(g.tableNo || "")}" placeholder="Bàn ăn" data-action="update-group-field" data-id="${esc(g.id)}" data-field="tableNo" aria-label="Bàn ăn">
                  <select class="select select-sm" style="min-width:0;width:100%;" data-action="update-group-field" data-id="${esc(g.id)}" data-field="roomType" aria-label="Loại phòng">
                    <option value="">Giường</option>
                    ${(NK.ROOM_TYPES || []).map((rt) => `<option value="${esc(rt)}" ${g.roomType === rt ? "selected" : ""}>${esc(rt)}</option>`).join("")}
                  </select>
                </div>
                <div class="input-group">
                  <input type="tel" class="input input-sm" value="${esc(g.phone || "")}" placeholder="SĐT đại diện" data-action="update-group-field" data-id="${esc(g.id)}" data-field="phone">
                  ${g.phone ? `<a class="btn btn-sm" href="tel:${esc(g.phone.replace(/\s+/g, ""))}" title="Gọi đại diện">${icon("i-phone", "icon-sm")}</a>` : ""}
                </div>
              </div>
              <details class="group-extra-fold">
                <summary>
                  <span>+ Chi tiết</span>
                  ${g.guestNames ? `<span class="badge">${esc(g.guestNames.slice(0, 22))}${g.guestNames.length > 22 ? "…" : ""}</span>` : ""}
                  ${g.birthday ? `<span class="badge">SN ${esc(g.birthday)}</span>` : ""}
                  ${g.zaloJoined ? `<span class="badge badge-success">Zalo ✓</span>` : ""}
                  ${(g.tags || []).map((tg) => `<span class="badge badge-warn">${esc(tg)}</span>`).join("")}
                </summary>
                <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
                  <div class="grid-2" style="gap:4px;">
                    <input type="text" class="input input-sm" value="${esc(g.guestNames || "")}" placeholder="Tên gọi / xưng hô (VD: Anh Hùng – Chị Mai)" data-action="update-group-field" data-id="${esc(g.id)}" data-field="guestNames">
                    <input type="text" class="input input-sm" value="${esc(g.birthday || "")}" placeholder="Sinh nhật (DD/MM)" data-action="update-group-field" data-id="${esc(g.id)}" data-field="birthday">
                  </div>
                  <div class="btn-row" style="gap:10px;font-size:12px;">
                    <label style="display:inline-flex;align-items:center;gap:4px;margin:0;cursor:pointer;"><input type="checkbox" ${g.zaloJoined ? "checked" : ""} data-action="toggle-group-flag" data-id="${esc(g.id)}" data-field="zaloJoined"> Đã vào Zalo</label>
                    <label style="display:inline-flex;align-items:center;gap:4px;margin:0;cursor:pointer;"><input type="checkbox" ${g.issuedHat ? "checked" : ""} data-action="toggle-group-flag" data-id="${esc(g.id)}" data-field="issuedHat"> Mũ</label>
                    <label style="display:inline-flex;align-items:center;gap:4px;margin:0;cursor:pointer;"><input type="checkbox" ${g.issuedTag ? "checked" : ""} data-action="toggle-group-flag" data-id="${esc(g.id)}" data-field="issuedTag"> Thẻ HL</label>
                    <label style="display:inline-flex;align-items:center;gap:4px;margin:0;cursor:pointer;"><input type="checkbox" ${g.issuedRain ? "checked" : ""} data-action="toggle-group-flag" data-id="${esc(g.id)}" data-field="issuedRain"> Áo mưa</label>
                  </div>
                  <div class="chip-group">
                    ${(NK.GROUP_TAG_OPTIONS || []).map((tg) => `
                      <button type="button" class="chip ${(g.tags || []).includes(tg) ? "selected" : ""}" style="font-size:11px;padding:2px 8px;" data-action="toggle-group-tag" data-id="${esc(g.id)}" data-val="${esc(tg)}">${esc(tg)}</button>
                    `).join("")}
                  </div>
                </div>
              </details>
            </div>
          `;
          }).join("") : `<p class="text-sm muted" style="margin:10px 0;">${ui.specialGuestsOnly ? "Không có nhóm nào ghi chú lưu ý đặc biệt." : "Chưa có nhóm nào. Nhập số nhóm ở trên để tạo nhanh."}</p>`}
        </div>
      </section>

      <!-- Equipment tracker -->
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-briefcase", "icon-sm")} Thiết bị phát cho khách</h3>
          <span class="badge ${eq.issued > 0 && eq.returned < eq.issued ? "badge-danger" : eq.issued > 0 ? "badge-success" : ""}">
            ${eq.issued > 0 && eq.returned < eq.issued ? `Thiếu ${eq.issued - eq.returned}` : "Đủ"}
          </span>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>Tên thiết bị</label>
            <input type="text" class="input input-sm" value="${esc(eq.label || "")}" data-action="update-equip-field" data-field="label" placeholder="VD: Tai nghe thuyết minh">
          </div>
          <div class="field">
            <label>Đã phát ra</label>
            <div class="btn-row">
              <div class="stepper">
                <button type="button" data-action="adj-equip" data-field="issued" data-delta="-1">−</button>
                <span class="fw-700 num" style="min-width:34px;text-align:center;">${Number(eq.issued) || 0}</span>
                <button type="button" data-action="adj-equip" data-field="issued" data-delta="1">+</button>
              </div>
            </div>
          </div>
          <div class="field">
            <label>Đã thu về</label>
            <div class="btn-row">
              <div class="stepper">
                <button type="button" data-action="adj-equip" data-field="returned" data-delta="-1">−</button>
                <span class="fw-700 num" style="min-width:34px;text-align:center;">${Number(eq.returned) || 0}</span>
                <button type="button" data-action="adj-equip" data-field="returned" data-delta="1">+</button>
              </div>
            </div>
          </div>
        </div>
        <div class="divider"></div>
        <div class="grid-3" style="gap:6px;">
          <div class="field">
            <label>Nước suối còn trên xe</label>
            <div class="stepper">
              <button type="button" data-action="adj-water" data-delta="-1">−</button>
              <span class="fw-700 num" style="min-width:44px;text-align:center;">${Number(tour.waterCount) || 0} chai</span>
              <button type="button" data-action="adj-water" data-delta="1">+</button>
            </div>
          </div>
          <div class="field">
            <label>Ghế ưu tiên / say xe</label>
            <input type="text" class="input input-sm" value="${esc(tour.seatNotes || "")}" placeholder="VD: Hàng 1 cô Hoa (say xe)" data-action="update-tour-note" data-field="seatNotes">
          </div>
          <div class="field">
            <label>Ghép cân hành lý lượt về</label>
            <input type="text" class="input input-sm" value="${esc(tour.baggagePoolNote || "")}" placeholder="VD: Nhóm 2 dư 8kg → Nhóm 5" data-action="update-tour-note" data-field="baggagePoolNote">
          </div>
        </div>
        ${(tour.boardingHistory || []).length ? `
          <details class="fold" style="margin-top:8px;">
            <summary><span class="text-xs fw-600">Lịch sử điểm danh từng chặng (${tour.boardingHistory.length})</span></summary>
            <div class="fold-body" style="padding-top:6px;">
              ${tour.boardingHistory.map((h) => `
                <div class="text-xs" style="padding:3px 0;border-bottom:1px solid var(--border);">
                  <span class="muted num">${esc(NK.h.fmtDateTime(h.at))}</span> · <strong>${esc(h.label)}</strong>: ${h.boarded}/${h.active} kh${h.split ? ` (${h.split} tách)` : ""}
                </div>
              `).join("")}
            </div>
          </details>
        ` : ""}
      </section>

      <!-- Held / Lost items (#19) -->
      ${(() => {
        const held = tour.heldItems || [];
        const pendingHeld = held.filter((x) => !x.done).length;
        return `
          <details class="fold" ${pendingHeld > 0 ? "open" : ""} style="margin-top:12px;">
            <summary>
              <span>${icon("i-briefcase", "icon-sm")} <strong>Đồ giữ hộ / Thất lạc</strong> <span class="text-xs muted">· ${pendingHeld} chưa trả</span></span>
            </summary>
            <div class="fold-body" style="padding-top:8px;">
              <form class="input-group" data-action="add-held-item-form" style="margin-bottom:8px;">
                <input type="text" name="text" class="input input-sm" placeholder="VD: P.305 quên sạc / Giữ hộ 2 HĐ hoàn thuế..." required>
                <button type="submit" class="btn btn-sm btn-primary">+ Thêm</button>
              </form>
              ${held.length ? held.map((it) => `
                <div class="check-row" style="padding:5px 0;">
                  <input type="checkbox" class="check-box" ${it.done ? "checked" : ""} data-action="toggle-held-item" data-id="${esc(it.id)}">
                  <span class="check-text text-sm ${it.done ? "done" : ""}">${esc(it.text)}</span>
                  <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-held-item" data-id="${esc(it.id)}" title="Xóa">×</button>
                </div>
              `).join("") : `<p class="text-xs muted" style="margin:0;">Chưa có đồ giữ hộ hay thất lạc nào.</p>`}
            </div>
          </details>
        `;
      })()}
    `;
  }

  function renderOpsTips(tour) {
    const { esc, icon, fmtMoney } = NK.h;
    const groups = tour.groups || [];
    const tc = tour.tipConfig || { ratePerPax: 0, currency: "USD", paidDriver: 0, paidLocal: 0 };
    const cur = tc.currency || "USD";

    const getTipAmt = (g) => (g.tipAmount !== undefined && g.tipAmount !== null && g.tipAmount !== "")
      ? Number(g.tipAmount)
      : ((Number(g.pax) || 0) * (Number(tc.ratePerPax) || 0));
    const totalExpected = groups.reduce((s, g) => s + getTipAmt(g), 0);
    const totalCollected = groups.filter((g) => g.tipPaid).reduce((s, g) => s + getTipAmt(g), 0);
    const remainingCollect = Math.max(0, totalExpected - totalCollected);
    const myShare = totalCollected - (Number(tc.paidDriver) || 0) - (Number(tc.paidLocal) || 0);
    const paidCount = groups.filter((g) => g.tipPaid).length;

    const currencies = NK.store.getTourCurrencies(tour);
    const curOptions = currencies.map((c) => `<option value="${esc(c)}" ${c === cur ? "selected" : ""}>${esc(c)}</option>`).join("");
    const rates = NK.store.getEffectiveRates(tour);
    const tipRate = cur === "VND" ? 1 : (Number(rates[cur]) || 0);
    const vndSub = (amt) => (cur !== "VND" && tipRate > 0) ? `<div class="stat-sub">≈ ${fmtMoney(amt * tipRate, "VND")}</div>` : "";

    return `
      <!-- Tip Section -->
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-wallet", "icon-sm")} Theo dõi Tiền Tip theo Nhóm</h3>
          <div class="btn-row" style="gap:5px;">
            <button type="button" class="btn btn-xs" data-action="copy-tip-option-summary" title="Copy tóm tắt đối chiếu Tip & Option">${icon("i-copy", "icon-sm")} Copy đối chiếu</button>
            <span class="badge ${groups.length && paidCount === groups.length ? "badge-success" : "badge-warn"} num">Đã đóng ${paidCount}/${groups.length}</span>
          </div>
        </div>

        <div class="grid-3" style="margin-bottom:10px;">
          <div class="field">
            <label>Mức Tip / khách (cả tour)</label>
            <div class="input-group">
              <input type="number" class="input input-sm num" value="${Number(tc.ratePerPax) || 0}" data-action="update-tip-config" data-field="ratePerPax">
              <select class="select select-sm" style="width:84px;" data-action="update-tip-config" data-field="currency">${curOptions}</select>
              <button type="button" class="btn btn-sm" data-action="open-currency-modal" title="Thêm loại tiền mới / sửa tỷ giá" aria-label="Thêm loại tiền">+ Tiền</button>
            </div>
          </div>
          <div class="field">
            <label>Số lượng nhóm (tạo nhanh)</label>
            <form class="input-group" data-action="set-group-count-form">
              <input type="number" class="input input-sm num" name="count" min="1" max="60" value="${groups.length || 7}">
              <button type="submit" class="btn btn-sm">Áp dụng</button>
            </form>
          </div>
          <div class="field">
            <label>Tính lại theo số khách</label>
            <button type="button" class="btn btn-sm" style="width:100%;" data-action="recalc-tip-amounts">Áp mức Tip cho tất cả nhóm</button>
          </div>
        </div>

        <div class="grid-3-always" style="margin-bottom:10px;">
          <div class="stat-box">
            <div class="stat-label">Đã thu</div>
            <div class="stat-value pos">${fmtMoney(totalCollected, cur)}</div>
            ${vndSub(totalCollected)}
          </div>
          <div class="stat-box">
            <div class="stat-label">Chưa thu</div>
            <div class="stat-value ${remainingCollect > 0 ? "neg" : ""}">${fmtMoney(remainingCollect, cur)}</div>
            ${vndSub(remainingCollect)}
          </div>
          <div class="stat-box">
            <div class="stat-label">Còn của mình</div>
            <div class="stat-value">${fmtMoney(myShare, cur)}</div>
            ${vndSub(myShare)}
          </div>
        </div>

        ${groups.length ? groups.map((g) => {
          const amt = getTipAmt(g);
          return `
            <div class="check-row" style="align-items:center;">
              <input type="checkbox" class="check-box" style="margin:0;" ${g.tipPaid ? "checked" : ""} data-action="toggle-group-tip" data-id="${esc(g.id)}" aria-label="Đã đóng tip">
              <input type="text" class="input input-sm ${g.tipPaid ? "muted" : "fw-600"}" style="flex:1;min-width:110px;" value="${esc(g.name)}" data-action="update-group-field" data-id="${esc(g.id)}" data-field="name" aria-label="Tên nhóm">
              <span class="text-xs muted num" style="white-space:nowrap;">${Number(g.pax) || 0} kh</span>
              <input type="number" class="input input-sm num" style="width:92px;text-align:right;" value="${amt}" data-action="update-group-field" data-id="${esc(g.id)}" data-field="tipAmount" aria-label="Số tiền tip">
              <span class="badge ${g.tipPaid ? "badge-success" : ""}">${g.tipPaid ? "Đã đóng" : "Chưa"}</span>
            </div>
          `;
        }).join("") : `<p class="text-sm muted">Nhập số lượng nhóm ở trên (VD: 7) để hiện danh sách tick tiền Tip.</p>`}

        <div class="divider"></div>
        <div class="grid-2">
          <div class="field">
            <label>Đã chia cho Tài xế (${cur})</label>
            <input type="number" class="input input-sm num" value="${Number(tc.paidDriver) || 0}" data-action="update-tip-config" data-field="paidDriver">
          </div>
          <div class="field">
            <label>Đã chia cho Local Guide (${cur})</label>
            <input type="number" class="input input-sm num" value="${Number(tc.paidLocal) || 0}" data-action="update-tip-config" data-field="paidLocal">
          </div>
        </div>
      </section>

      <!-- Option Tours -->
      <section class="card">
        <div class="card-header">
          <h3 class="card-title">${icon("i-bookmark", "icon-sm")} Option Tour / Vé mua thêm</h3>
          <div class="btn-row" style="gap:5px;">
            <button type="button" class="btn btn-xs" data-action="open-currency-modal">+ Tiền / Tỷ giá</button>
            <button type="button" class="btn btn-xs btn-primary" data-action="open-add-option">${icon("i-plus", "icon-sm")} Thêm Option</button>
          </div>
        </div>

        ${(tour.options || []).length ? tour.options.map((opt) => {
          const entries = opt.entries || {};
          let joinedPax = 0;
          let paidPax = 0;
          groups.forEach((g) => {
            const en = entries[g.id];
            if (en && en.joined) {
              const p = Number(en.pax) || 0;
              joinedPax += p;
              if (en.paid) paidPax += p;
            }
          });
          const revenue = paidPax * (Number(opt.sellPrice) || 0);
          const cost = joinedPax * (Number(opt.costPrice) || 0);
          const diff = revenue - cost;
          return `
            <details class="fold" open>
              <summary>
                <span><strong>${esc(opt.name)}</strong> <span class="text-xs muted">· ${joinedPax} khách đăng ký · Đã thu ${paidPax}/${joinedPax}</span></span>
              </summary>
              <div class="fold-body">
                <div class="btn-row" style="justify-content:space-between;margin:8px 0;">
                  <div class="text-xs muted num">
                    Bán: <strong>${fmtMoney(opt.sellPrice, opt.currency)}</strong> · Gốc: <strong>${fmtMoney(opt.costPrice, opt.currency)}</strong> · Đã thu: <strong>${fmtMoney(revenue, opt.currency)}</strong> · Chênh: <strong style="color:${diff >= 0 ? "var(--success)" : "var(--danger)"};">${fmtMoney(diff, opt.currency)}</strong>${opt.currency !== "VND" && rates[opt.currency] ? ` (≈ ${fmtMoney(diff * Number(rates[opt.currency]), "VND")})` : ""}
                  </div>
                  <button type="button" class="btn btn-xs btn-danger" data-action="delete-option" data-id="${esc(opt.id)}">Xóa</button>
                </div>
                ${groups.length ? groups.map((g) => {
                  const en = entries[g.id] || { joined: false, pax: g.pax || 0, paid: false };
                  return `
                    <div class="check-row" style="align-items:center;padding:6px 0;">
                      <label style="display:flex;align-items:center;gap:6px;flex:1;margin:0;cursor:pointer;">
                        <input type="checkbox" class="check-box" style="margin:0;" ${en.joined ? "checked" : ""} data-action="toggle-opt-join" data-opt="${esc(opt.id)}" data-group="${esc(g.id)}">
                        <span class="text-sm fw-600">${esc(g.name)}</span>
                      </label>
                      ${en.joined ? `
                        <input type="number" class="input input-sm num" style="width:60px;text-align:center;" min="0" value="${Number(en.pax) || 0}" data-action="update-opt-pax" data-opt="${esc(opt.id)}" data-group="${esc(g.id)}" aria-label="Số khách tham gia">
                        <span class="text-xs muted">kh</span>
                        <label style="display:flex;align-items:center;gap:4px;margin:0 0 0 6px;cursor:pointer;" class="text-xs fw-600">
                          <input type="checkbox" ${en.paid ? "checked" : ""} data-action="toggle-opt-paid" data-opt="${esc(opt.id)}" data-group="${esc(g.id)}">
                          Đã đóng
                        </label>
                      ` : `<span class="text-xs muted">Không đi</span>`}
                    </div>
                  `;
                }).join("") : `<p class="text-xs muted">Tạo danh sách nhóm trước để tick đăng ký Option Tour.</p>`}
              </div>
            </details>
          `;
        }).join("") : `<p class="text-sm muted" style="margin:0;">Chưa có Option Tour nào (VD: Show diễn buổi tối, du thuyền, cáp treo mua thêm...).</p>`}
      </section>

      ${groups.length ? (() => {
        const cols = NK.store.getGroupCollections(tour);
        const dueCount = cols.filter((c) => c.hasDue).length;
        return `
          <details class="fold" ${dueCount > 0 ? "" : ""}>
            <summary>
              <span><strong>${icon("i-wallet", "icon-sm")} Tổng thu gọn 1 lần theo nhóm</strong> <span class="text-xs muted">· Tip + Option + Ứng hộ (${dueCount}/${groups.length} nhóm còn cần thu)</span></span>
            </summary>
            <div class="fold-body" style="padding-top:8px;">
              ${cols.map((c) => `
                <div class="contact-row">
                  <div style="min-width:0;flex:1;">
                    <div class="fw-600 text-sm">${esc(c.group.name)} <span class="text-xs muted">(${Number(c.group.pax) || 0} kh)</span></div>
                    ${c.hasDue
                      ? `<div class="text-xs muted" style="margin-top:2px;">${esc(c.items.join(" · "))}</div>`
                      : `<div class="text-xs" style="color:var(--success);margin-top:2px;">Đã thu đủ tất cả khoản.</div>`}
                  </div>
                  ${c.hasDue ? `
                    <div class="btn-row" style="gap:5px;flex-shrink:0;">
                      <div style="text-align:right;">
                        <div class="fw-700 text-sm num">${esc(NK.store.formatCurMap(c.dueByCur))}</div>
                        ${c.dueVnd > 0 ? `<div class="text-xs muted num">≈ ${fmtMoney(c.dueVnd, "VND")}</div>` : ""}
                      </div>
                      <button type="button" class="btn btn-xs" data-action="copy-group-due" data-id="${esc(c.group.id)}" title="Copy báo trưởng nhóm">${icon("i-copy", "icon-sm")}</button>
                    </div>
                  ` : `<span class="badge badge-success">Đủ</span>`}
                </div>
              `).join("")}
            </div>
          </details>
        `;
      })() : ""}
    `;
  }

  function renderOps() {
    const tour = NK.store.getActiveTour();
    if (!tour) return NK.views.renderEmptyNoTour();
    const sub = NK.ui.opsSub;

    return `
      <div class="subtabs" role="tablist">
        <button type="button" class="subtab ${sub === "checklist" ? "active" : ""}" data-action="set-ops-sub" data-sub="checklist">Checklist 3 giai đoạn</button>
        <button type="button" class="subtab ${sub === "groups" ? "active" : ""}" data-action="set-ops-sub" data-sub="groups">Nhóm &amp; Điểm danh</button>
        <button type="button" class="subtab ${sub === "tips" ? "active" : ""}" data-action="set-ops-sub" data-sub="tips">Tiền Tip &amp; Option</button>
      </div>
      ${sub === "checklist" ? renderOpsChecklist(tour) : sub === "groups" ? renderOpsGroups(tour) : renderOpsTips(tour)}
    `;
  }

  /* ---------- Finance / Expense Accounting ---------- */
  function renderFinance() {
    const store = NK.store;
    const ui = NK.ui;
    const { esc, icon, fmtMoney, fmtSignedVnd, fmtDateTime } = NK.h;
    const tour = store.getActiveTour();
    if (!tour) return NK.views.renderEmptyNoTour();

    const f = tour.finance;
    const fin = store.calcFinance(tour);
    const pf = fin.primaryForeign;
    const hasSpeech = Boolean(global.SpeechRecognition || global.webkitSpeechRecognition);

    const allCurrencies = store.getTourCurrencies(tour);
    const foreignCurrencies = allCurrencies.filter((c) => c !== "VND");
    const dayOpts = tour.days.map((d, i) => `<option value="${i}" ${i === tour.activeDayIndex ? "selected" : ""}>Ngày ${i + 1}</option>`).join("");
    const curOpts = allCurrencies.map((c) => `<option value="${esc(c)}" ${c === pf ? "selected" : ""}>${esc(c)}</option>`).join("");

    // Filter expenses
    const allExpenses = f.expenses || [];
    const receiptCount = allExpenses.filter((e) => e && e.photoId).length;
    const advancePendingCount = allExpenses.filter((e) => e && e.isAdvance && !e.advanceSettled).length;
    const groups = tour.groups || [];
    const expenses = allExpenses.filter((e) => {
      if (ui.expenseFilter === "photos") {
        if (!e.photoId) return false;
      } else if (ui.expenseFilter === "advance") {
        if (!e.isAdvance) return false;
      } else if (ui.expenseFilter === "reimburse") {
        if (!e.needReimburse) return false;
      } else if (ui.expenseFilter !== "all" && (e.isAdvance || e.category !== ui.expenseFilter)) {
        return false;
      }
      if (ui.expenseDayFilter === "active" && e.dayIndex !== tour.activeDayIndex) return false;
      return true;
    }).slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    // Group by dayIndex
    const byDay = new Map();
    for (const e of expenses) {
      const k = e.dayIndex !== undefined ? e.dayIndex : -1;
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k).push(e);
    }

    const catMeta = {
      tour: { label: "Chi Đoàn", cls: "badge-primary", sign: "−" },
      personal: { label: "Cá nhân", cls: "badge-warn", sign: "−" },
      income: { label: "Khoản Thu", cls: "badge-success", sign: "+" }
    };

    const pendingPhotoUrl = ui.pendingExpensePhotoId ? NK.db.getCachedPhoto(ui.pendingExpensePhotoId) : null;

    return `
      <!-- 1. Settlement & Core Summary -->
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${icon("i-wallet", "icon-sm")} Sổ chi tiêu &amp; Lãi/Lỗ tour</h2>
          <div class="btn-row" style="gap:5px;">
            <button type="button" class="btn btn-xs" data-action="open-split-calc-modal" title="Máy tính chia tiền nhanh theo đầu khách">Chia tiền</button>
            <button type="button" class="btn btn-xs" data-action="export-expenses-csv" title="Xuất file Excel / CSV">${icon("i-download", "icon-sm")} CSV</button>
            <button type="button" class="btn btn-xs ${f.settled ? "btn-success" : ""}" data-action="toggle-settled">
              ${f.settled ? `${icon("i-check", "icon-sm")} Đã quyết toán` : "Chưa quyết toán"}
            </button>
          </div>
        </div>

        <div class="grid-3">
          <div class="stat-box">
            <div class="stat-label">Đã chi Ngày ${tour.activeDayIndex + 1}</div>
            <div class="stat-value">${fmtMoney(fin.todayOutVnd, "VND")}</div>
            <div class="stat-sub">${esc(store.formatCurMap(fin.byCurToday))}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Tổng Chi Đoàn / Cá nhân</div>
            <div class="stat-value">${fmtMoney(fin.tourOutVnd + fin.personalOutVnd, "VND")}</div>
            <div class="stat-sub">Đoàn: ${fmtMoney(fin.tourOutVnd, "VND")} · Cá nhân: ${fmtMoney(fin.personalOutVnd, "VND")}${fin.digitalOutVnd > 0 ? ` · Ví ĐT/Thẻ: ${fmtMoney(fin.digitalOutVnd, "VND")}` : ""}${fin.advancePendingVnd > 0 ? ` · Ứng hộ chờ thu: ${fmtMoney(fin.advancePendingVnd, "VND")}` : ""}</div>
          </div>
          <div class="stat-box">
            <div class="stat-label">Dự kiến tiền mặt còn</div>
            <div class="stat-value">${fmtMoney(fin.expectedEndVnd, "VND")}</div>
            <div class="stat-sub">${fin.bagCurrencies.map((c) => `${c}: ${NK.h.fmtNum(fin.perCurrencyCash[c].expected)}`).join(" · ")}${fin.digitalOutVnd > 0 ? " · (chỉ tính tiền mặt)" : ""}</div>
          </div>
        </div>

        <div class="grid-2" style="margin-top:8px;">
          <div class="stat-box">
            <div class="stat-label">Đối soát quỹ (Ngày đi → Ngày về)</div>
            ${fin.hasEndCash ? `
              <div class="stat-value ${Math.abs(fin.cashDiffVnd) < 1000 ? "pos" : fin.cashDiffVnd > 0 ? "pos" : "neg"}">
                ${Math.abs(fin.cashDiffVnd) < 1000 ? "Khớp sổ" : `Chênh ${fmtSignedVnd(fin.cashDiffVnd)}`}
              </div>
              <div class="stat-sub">Cầm đi ${fmtMoney(fin.startVnd, "VND")} · Thực tế về ${fmtMoney(fin.endVnd, "VND")} (${fmtSignedVnd(fin.rawWalletDeltaVnd)})${fin.companyAdvanceVnd > 0 ? ` · Tạm ứng CTy: ${fmtMoney(fin.companyAdvanceVnd, "VND")} · Tiền riêng: ${fmtMoney(fin.personalStartVnd, "VND")}` : ""}</div>
            ` : `
              <div class="stat-value muted">Chưa nhập tiền ngày về</div>
              <div class="stat-sub">Cầm đi: ${fmtMoney(fin.startVnd, "VND")} · Thu trong tour: ${fmtMoney(fin.incomeInVnd, "VND")}${fin.companyAdvanceVnd > 0 ? ` · Tạm ứng CTy: ${fmtMoney(fin.companyAdvanceVnd, "VND")} · Tiền riêng: ${fmtMoney(fin.personalStartVnd, "VND")}` : ""}</div>
            `}
          </div>
          <div class="stat-box">
            <div class="stat-label">Lãi / Lỗ cá nhân (Thu nhập − Chi cá nhân)</div>
            <div class="stat-value ${fin.netAfterPersonalVnd >= 0 ? "pos" : "neg"}">${fmtSignedVnd(fin.netAfterPersonalVnd)}</div>
            <div class="stat-sub">Thu nhập thuần: ${fmtMoney(fin.declaredIncomeVnd, "VND")} · Đã trừ chi cá nhân: ${fmtMoney(fin.personalOutVnd, "VND")}</div>
          </div>
        </div>

        <!-- Expandable: Opening/Closing Cash, Exchange Rates, Tour Income -->
        <details class="fold" id="finance-details-fold" ${ui.financeDetailsOpen ? "open" : ""}>
          <summary>Nhập tiền mang đi / ngày về, thu nhập tour &amp; tỷ giá (1 ${esc(pf)} = ${NK.h.fmtNum(fin.rates[pf] || 0)} ₫)${store.isTourRatesStale(tour) ? ` <span class="badge badge-warn" style="margin-left:4px;">Tỷ giá >30 ngày</span>` : ""}</summary>
          <div class="fold-body" style="padding-top:10px;">
            <div class="grid-2">
              <div>
                <div class="fw-700 text-sm" style="margin-bottom:6px;">Tiền mang theo ngày đi</div>
                ${fin.bagCurrencies.map((c) => `
                  <div class="field" style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                    <label style="width:46px;margin:0;">${c}</label>
                    <input type="number" class="input input-sm num" value="${Number((f.startCash && f.startCash[c]) || 0)}" data-action="update-cash" data-bag="startCash" data-cur="${c}">
                  </div>
                `).join("")}
              </div>
              <div>
                <div class="fw-700 text-sm" style="margin-bottom:6px;">Tiền thực tế còn lại ngày về</div>
                ${fin.bagCurrencies.map((c) => `
                  <div class="field" style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
                    <label style="width:46px;margin:0;">${c}</label>
                    <input type="number" class="input input-sm num" value="${Number((f.endCash && f.endCash[c]) || 0)}" data-action="update-cash" data-bag="endCash" data-cur="${c}">
                  </div>
                `).join("")}
              </div>
            </div>

            <details class="fold" style="margin-top:8px;">
              <summary><span class="text-xs fw-600">Tạm ứng từ công ty (tùy chọn — để tách tiền riêng khỏi tổng cầm đi)</span></summary>
              <div class="fold-body" style="padding-top:8px;">
                <div class="grid-3">
                  ${fin.bagCurrencies.map((c) => `
                    <div class="field" style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                      <label style="width:42px;margin:0;">${c}</label>
                      <input type="number" class="input input-sm num" value="${Number((f.companyAdvance && f.companyAdvance[c]) || 0)}" data-action="update-cash" data-bag="companyAdvance" data-cur="${c}">
                    </div>
                  `).join("")}
                </div>
              </div>
            </details>

            <div class="field" style="margin-top:8px;">
              <label>Tiền mặt cần cầm ra khỏi két sắt sáng Ngày ${tour.activeDayIndex + 1} (hiện nhắc ở Hôm nay)</label>
              <input type="text" class="input input-sm" value="${esc((tour.dailyCashNotes && tour.dailyCashNotes[tour.activeDayIndex]) || "")}" placeholder="VD: 500 RMB tiền vé + 200 RMB tiền nước lẻ" data-action="update-daily-cash-note" data-day="${tour.activeDayIndex}">
            </div>

            <div class="divider"></div>
            <div class="btn-row" style="justify-content:space-between;margin-bottom:6px;gap:6px;">
              <div class="fw-700 text-sm">Thu nhập của riêng bạn trong tour (VND — để tính Lãi/Lỗ)</div>
              <button type="button" class="btn btn-xs btn-soft" data-action="pull-tip-option-income" title="Tự quy đổi Tip còn lại & chênh lệch Option sang VND">Lấy từ bảng Tip &amp; Option</button>
            </div>
            <div class="grid-3">
              <div class="field">
                <label>Công dẫn đoàn (₫)</label>
                <input type="number" class="input input-sm num" value="${Number(f.incomeFeeVnd) || 0}" data-action="update-finance-field" data-field="incomeFeeVnd">
              </div>
              <div class="field">
                <label>Tiền Tip thực nhận (₫)</label>
                <input type="number" class="input input-sm num" value="${Number(f.incomeTipVnd) || 0}" data-action="update-finance-field" data-field="incomeTipVnd">
              </div>
              <div class="field">
                <label>Thu nhập khác (₫)</label>
                <input type="number" class="input input-sm num" value="${Number(f.incomeOtherVnd) || 0}" data-action="update-finance-field" data-field="incomeOtherVnd">
              </div>
            </div>

            <div class="divider"></div>
            <div class="btn-row" style="justify-content:space-between;margin-bottom:6px;">
              <div class="fw-700 text-sm">Tỷ giá quy đổi riêng cho tour này (sang VND)</div>
              <div class="btn-row" style="gap:5px;">
                <button type="button" class="btn btn-xs" data-action="open-exchange-log-modal">Lịch sử đổi tiền${(tour.exchangeLogs || []).length ? ` (${tour.exchangeLogs.length})` : ""}</button>
                <button type="button" class="btn btn-xs btn-soft" data-action="open-currency-modal">${icon("i-plus", "icon-sm")} Thêm / Sửa loại tiền</button>
              </div>
            </div>
            <div class="grid-3">
              <div class="field">
                <label>Ngoại tệ chính</label>
                <select class="select select-sm" data-action="update-finance-field" data-field="primaryForeign">
                  ${foreignCurrencies.map((c) => `<option value="${esc(c)}" ${c === pf ? "selected" : ""}>${esc(c)}</option>`).join("")}
                </select>
              </div>
              ${Array.from(new Set([pf, "USD", ...fin.bagCurrencies])).filter((c) => c !== "VND").map((c) => `
                <div class="field">
                  <label>1 ${esc(c)} = ? VND</label>
                  <input type="number" step="any" class="input input-sm num" value="${Number(fin.rates[c]) || 0}" data-action="update-rate" data-cur="${esc(c)}">
                </div>
              `).join("")}
            </div>
          </div>
        </details>
      </section>

      <!-- 2. Fast Voice / Text Expense Entry -->
      <section class="card">
        <div class="card-header" style="margin-bottom:8px;">
          <h3 class="card-title">${icon("i-plus", "icon-sm")} Ghi nhanh khoản thu / chi</h3>
        </div>

        <div class="btn-row" style="justify-content:space-between;margin-bottom:10px;gap:6px;">
          <div class="chip-group">
            <button type="button" class="chip ${ui.expenseCat === "tour" ? "selected" : ""}" data-action="set-expense-cat" data-cat="tour">Chi cho Đoàn</button>
            <button type="button" class="chip ${ui.expenseCat === "personal" ? "selected" : ""}" data-action="set-expense-cat" data-cat="personal">Chi Cá nhân</button>
            <button type="button" class="chip ${ui.expenseCat === "income" ? "selected-success" : ""}" data-action="set-expense-cat" data-cat="income">Khoản Thu</button>
          </div>
          <div class="chip-group">
            <button type="button" class="chip ${ui.expensePayMethod !== "digital" ? "selected" : ""}" style="font-size:11.5px;padding:3px 9px;" data-action="set-expense-pay" data-val="cash">Tiền mặt</button>
            <button type="button" class="chip ${ui.expensePayMethod === "digital" ? "selected" : ""}" style="font-size:11.5px;padding:3px 9px;" data-action="set-expense-pay" data-val="digital" title="Alipay / WeChat Pay / Thẻ — không trừ vào ví tiền mặt">Ví ĐT / Thẻ</button>
          </div>
        </div>

        <form id="expense-form" data-action="add-expense-form">
          <div class="field">
            <label for="exp-smart">Nhập nhanh hoặc bấm Nói (VD: "Nước suối 150 tệ", "Gửi xe 50k")</label>
            <div class="input-group">
              <input type="text" id="exp-smart" class="input" placeholder="Gõ nhanh hoặc đọc giọng nói..." autocomplete="off">
              <button type="button" id="btn-exp-voice" class="voice-btn" data-action="voice-expense" title="${hasSpeech ? "Đọc bằng giọng nói tiếng Việt" : "Dùng micro trên bàn phím điện thoại"}">
                ${icon("i-mic", "icon-sm")} <span>Nói</span>
              </button>
            </div>
          </div>

          <div class="grid-3">
            <div class="field">
              <label for="exp-amount">Số tiền (gõ được 200/2)</label>
              <div class="input-group">
                <input type="text" inputmode="decimal" id="exp-amount" name="amount" class="input input-sm num" placeholder="0" autocomplete="off" required>
                <select id="exp-currency" name="currency" class="select select-sm" style="width:82px;">${curOpts}</select>
                <button type="button" class="btn btn-sm" style="padding:0 9px;" data-action="open-currency-modal" title="Thêm loại tiền mới / sửa tỷ giá" aria-label="Thêm loại tiền">+</button>
              </div>
            </div>
            <div class="field">
              <label for="exp-note">Nội dung</label>
              <input type="text" id="exp-note" name="note" class="input input-sm" placeholder="VD: Mua nước suối đoàn" required>
            </div>
            <div class="field">
              <label for="exp-day">Ngày</label>
              <select id="exp-day" name="dayIndex" class="select select-sm">${dayOpts}</select>
            </div>
          </div>

          <div class="chip-group" style="margin:2px 0 6px;">
            ${(NK.EXPENSE_TAGS || []).map((tg) => `
              <button type="button" class="chip ${ui.expenseTag === tg ? "selected" : ""}" style="font-size:11px;padding:2px 8px;" data-action="set-expense-tag" data-val="${esc(tg)}">${esc(tg)}</button>
            `).join("")}
          </div>

          <div class="btn-row" style="margin:2px 0 8px;gap:10px;">
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:500;cursor:pointer;margin:0;">
              <input type="checkbox" id="exp-is-advance" name="isAdvance" ${ui.expenseIsAdvance ? "checked" : ""} data-action="toggle-expense-advance" style="width:14px;height:14px;accent-color:var(--primary);">
              <span>Ứng hộ khách</span>
            </label>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:500;cursor:pointer;margin:0;">
              <input type="checkbox" name="needReimburse" ${ui.expenseNeedReimburse ? "checked" : ""} style="width:14px;height:14px;accent-color:var(--primary);">
              <span>Cần hoàn CTy</span>
            </label>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:500;cursor:pointer;margin:0;">
              <input type="checkbox" name="missingReceipt" ${ui.expenseMissingReceipt ? "checked" : ""} style="width:14px;height:14px;accent-color:var(--primary);">
              <span>Chưa có HĐ</span>
            </label>
            ${ui.expenseIsAdvance && groups.length ? `
              <select name="advanceGroupId" class="select select-sm" style="width:auto;min-width:130px;">
                <option value="">-- Chọn nhóm (tùy chọn) --</option>
                ${groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join("")}
              </select>
            ` : ""}
          </div>

          <div class="btn-row" style="justify-content:space-between;margin-top:4px;">
            <div class="btn-row">
              <label class="btn btn-sm" style="cursor:pointer;">
                ${icon("i-camera", "icon-sm")} ${ui.pendingExpensePhotoId ? "Đã gắn ảnh HĐ" : "Ảnh hóa đơn"}
                <input type="file" accept="image/*" capture="environment" class="sr-only" data-action="upload-expense-photo">
              </label>
              ${pendingPhotoUrl ? `<img src="${pendingPhotoUrl}" alt="Hóa đơn" style="width:32px;height:32px;object-fit:cover;border-radius:6px;border:1px solid var(--border);">` : ""}
              ${ui.pendingExpensePhotoId ? `<button type="button" class="btn btn-xs btn-ghost muted" data-action="clear-expense-photo">Bỏ ảnh</button>` : ""}
            </div>
            <button type="submit" class="btn btn-primary">${icon("i-check", "icon-sm")} Lưu khoản này</button>
          </div>
        </form>
      </section>

      <!-- 3. Filter & Ledger -->
      <div class="section-heading">
        <h2>Sổ chi tiết (${expenses.length})</h2>
        <button type="button" class="btn btn-xs" data-action="copy-tour-expenses">${icon("i-copy", "icon-sm")} Copy Chi Đoàn</button>
      </div>

      <div class="btn-row" style="margin-bottom:10px;justify-content:space-between;">
        <div class="chip-group">
          <button type="button" class="chip ${ui.expenseFilter === "all" ? "selected" : ""}" data-action="set-expense-filter" data-filter="all">Tất cả</button>
          <button type="button" class="chip ${ui.expenseFilter === "tour" ? "selected" : ""}" data-action="set-expense-filter" data-filter="tour">Chi Đoàn</button>
          <button type="button" class="chip ${ui.expenseFilter === "personal" ? "selected" : ""}" data-action="set-expense-filter" data-filter="personal">Cá nhân</button>
          <button type="button" class="chip ${ui.expenseFilter === "income" ? "selected" : ""}" data-action="set-expense-filter" data-filter="income">Thu</button>
          <button type="button" class="chip ${ui.expenseFilter === "advance" ? "selected" : ""}" data-action="set-expense-filter" data-filter="advance">Ứng hộ${advancePendingCount ? ` (${advancePendingCount})` : ""}</button>
          <button type="button" class="chip ${ui.expenseFilter === "reimburse" ? "selected" : ""}" data-action="set-expense-filter" data-filter="reimburse">Cần hoàn${fin.reimbursePendingCount ? ` (${fin.reimbursePendingCount})` : ""}</button>
          <button type="button" class="chip ${ui.expenseFilter === "photos" ? "selected" : ""}" data-action="set-expense-filter" data-filter="photos">${icon("i-image", "icon-sm")} Hóa đơn (${receiptCount})</button>
        </div>
        <button type="button" class="btn btn-xs ${ui.expenseDayFilter === "active" ? "btn-primary" : ""}" data-action="toggle-expense-day-filter">
          ${ui.expenseDayFilter === "active" ? `Chỉ Ngày ${tour.activeDayIndex + 1}` : "Tất cả ngày"}
        </button>
      </div>
      ${Object.keys(fin.byTagVnd || {}).length ? `<div class="text-xs muted" style="margin:-4px 0 10px;">Theo thẻ: ${Object.entries(fin.byTagVnd).map(([k, v]) => `<strong>${esc(k)}</strong> ${fmtMoney(v, "VND")}`).join(" · ")}</div>` : ""}

      ${expenses.length ? (ui.expenseFilter === "photos" ? `
        <div class="receipt-grid">
          ${expenses.map((e) => {
            const cached = NK.db.getCachedPhoto(e.photoId);
            const dayLbl = (e.dayIndex !== undefined && tour.days[e.dayIndex]) ? `Ngày ${e.dayIndex + 1}` : "";
            return `
              <div class="receipt-card">
                <img ${cached ? `src="${cached}" data-loaded="${esc(e.photoId)}"` : ""} data-photo-id="${esc(e.photoId)}" alt="${esc(e.note)}" data-action="open-lightbox" data-caption="${esc(`${e.note} · ${fmtMoney(e.amount, e.currency)}`)}">
                <div class="receipt-card-meta">
                  <div class="fw-600" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(e.note)}</div>
                  <div class="fw-700 num">${fmtMoney(e.amount, e.currency)}</div>
                  <div class="muted num">${esc([dayLbl, fmtDateTime(e.createdAt)].filter(Boolean).join(" · "))}</div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : Array.from(byDay.entries()).map(([dIdx, list]) => {
        const dayTitle = (dIdx >= 0 && tour.days[dIdx]) ? tour.days[dIdx].title : "Khác";
        const dayOut = list.filter((e) => e.category !== "income" && !e.isAdvance).reduce((s, e) => s + store.toVnd(e.amount, e.currency, fin.rates), 0);
        return `
          <section class="card card-tight">
            <div class="card-header" style="margin-bottom:4px;">
              <span class="fw-700 text-sm">${esc(dayTitle)}</span>
              <span class="text-xs muted num">Tổng chi: <strong>${fmtMoney(dayOut, "VND")}</strong></span>
            </div>
            ${list.map((e) => {
              const cm = e.isAdvance
                ? { label: "Ứng hộ", cls: e.advanceSettled ? "badge-success" : "badge-warn", sign: e.advanceSettled ? "" : "−" }
                : (catMeta[e.category] || catMeta.tour);
              const rowRate = (e.currency !== "VND" && Number(e.lockedRate) > 0) ? Number(e.lockedRate) : (e.currency === "VND" ? 1 : (Number(fin.rates[e.currency]) || 0));
              const vnd = (Number(e.amount) || 0) * rowRate;
              const rateLockedDiff = e.currency !== "VND" && Number(e.lockedRate) > 0 && Number(fin.rates[e.currency]) > 0 && Number(e.lockedRate) !== Number(fin.rates[e.currency]);
              const advGrp = e.isAdvance && e.advanceGroupId ? (groups.find((g) => g.id === e.advanceGroupId) || {}).name || "" : "";
              return `
                <div class="expense-row">
                  <div style="min-width:0;flex:1;">
                    <div class="btn-row" style="gap:5px;margin-bottom:2px;">
                      <span class="badge ${cm.cls}">${cm.label}${advGrp ? ` · ${esc(advGrp)}` : ""}</span>
                      ${e.tag ? `<span class="badge">${esc(e.tag)}</span>` : ""}
                      ${e.payMethod === "digital" ? `<span class="badge">Ví ĐT/Thẻ</span>` : ""}
                      ${e.needReimburse ? `<button type="button" class="badge ${e.reimbursed ? "badge-success" : "badge-warn"}" data-action="toggle-expense-reimbursed" data-id="${esc(e.id)}">${e.reimbursed ? "✓ Đã hoàn" : "Cần hoàn CTy"}</button>` : ""}
                      ${e.missingReceipt && !e.photoId ? `<span class="badge badge-danger">Thiếu HĐ</span>` : ""}
                      ${e.isAdvance ? `<button type="button" class="badge ${e.advanceSettled ? "badge-success" : ""}" data-action="toggle-advance-settled" data-id="${esc(e.id)}" title="Đánh dấu đã thu lại tiền ứng hộ">${e.advanceSettled ? "✓ Đã thu lại" : "Chờ thu"}</button>` : ""}
                      <span class="text-xs muted num">${fmtDateTime(e.createdAt)}</span>
                      ${e.photoId ? `<button type="button" class="badge" data-action="open-lightbox" data-photo-id="${esc(e.photoId)}" data-caption="${esc("Hóa đơn: " + e.note)}">${icon("i-image", "icon-sm")} Xem HĐ</button>` : ""}
                    </div>
                    <div class="fw-600 text-sm" style="${e.isAdvance && e.advanceSettled ? "text-decoration:line-through;opacity:0.7;" : ""}">${esc(e.note)}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:4px;">
                    <div>
                      <div class="expense-amt ${esc(e.category)}">${cm.sign}${fmtMoney(e.amount, e.currency)}</div>
                      ${e.currency !== "VND" ? `<div class="text-xs muted num" style="text-align:right;">≈ ${fmtMoney(vnd, "VND")}${rateLockedDiff ? ` <span title="Giữ tỷ giá lúc ghi">(@${NK.h.fmtNum(e.lockedRate)})</span>` : ""}</div>` : ""}
                    </div>
                    <button type="button" class="btn btn-xs btn-ghost muted" data-action="open-edit-expense" data-id="${esc(e.id)}" title="Sửa khoản này" aria-label="Sửa khoản">${icon("i-edit", "icon-sm")}</button>
                    <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-expense" data-id="${esc(e.id)}" title="Xóa" aria-label="Xóa khoản">×</button>
                  </div>
                </div>
              `;
            }).join("")}
          </section>
        `;
      }).join("")) : `
        <div class="empty-state" style="padding:24px;">
          <p style="margin:0;">Chưa có khoản thu/chi nào khớp bộ lọc.</p>
        </div>
      `}

      <!-- Deposits tracker (#59) -->
      ${(() => {
        const deps = tour.deposits || [];
        const pend = deps.filter((d) => !d.returned).length;
        return `
          <details class="fold" ${pend > 0 ? "open" : ""} style="margin-top:12px;">
            <summary>
              <span>${icon("i-shield", "icon-sm")} <strong>Tiền cọc / Ký quỹ</strong> <span class="text-xs muted">· ${pend} chưa lấy lại</span></span>
            </summary>
            <div class="fold-body" style="padding-top:8px;">
              <form class="grid-3" data-action="add-deposit-form" style="margin-bottom:8px;gap:6px;">
                <input type="text" name="label" class="input input-sm" placeholder="VD: Cọc thẻ phòng / Tai nghe" required>
                <div class="input-group" style="gap:4px;">
                  <input type="number" step="any" name="amount" class="input input-sm num" placeholder="Số tiền" required>
                  <select name="currency" class="select select-sm" style="width:76px;">${curOpts}</select>
                </div>
                <div class="input-group" style="gap:4px;">
                  <input type="text" name="holder" class="input input-sm" placeholder="Ai giữ (tùy chọn)">
                  <button type="submit" class="btn btn-sm btn-primary">+ Thêm</button>
                </div>
              </form>
              ${deps.length ? deps.map((d) => `
                <div class="check-row" style="padding:5px 0;">
                  <input type="checkbox" class="check-box" ${d.returned ? "checked" : ""} data-action="toggle-deposit" data-id="${esc(d.id)}">
                  <div class="check-text text-sm ${d.returned ? "done" : ""}">
                    <strong>${esc(d.label)}</strong> · <span class="num">${fmtMoney(d.amount, d.currency || pf)}</span>${d.holder ? ` <span class="text-xs muted">(${esc(d.holder)})</span>` : ""}
                  </div>
                  <button type="button" class="btn btn-xs btn-ghost muted" data-action="delete-deposit" data-id="${esc(d.id)}" title="Xóa">×</button>
                </div>
              `).join("") : `<p class="text-xs muted" style="margin:0;">Chưa có khoản cọc nào (cọc thẻ phòng, tai nghe thuyết minh, vé...).</p>`}
            </div>
          </details>
        `;
      })()}
    `;
  }

  NK.views = NK.views || {};
  NK.views.renderOps = renderOps;
  NK.views.renderFinance = renderFinance;
})(window);
