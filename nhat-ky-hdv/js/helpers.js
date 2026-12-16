/* ==========================================================================
   helpers.js — Shared pure utilities, parsers, image compression & map links
   ========================================================================== */
(function (global) {
  "use strict";

  const NK = (global.NK = global.NK || {});
  const APP_VERSION = "v12";

  const STOP_TYPES = {
    sight: { label: "Tham quan", icon: "i-map-pin", badge: "badge-sight" },
    hotel: { label: "Khách sạn", icon: "i-bed", badge: "badge-hotel" },
    meal: { label: "Nhà hàng", icon: "i-utensils", badge: "badge-meal" },
    rest: { label: "Trạm dừng", icon: "i-coffee", badge: "badge-rest" },
    flight: { label: "Sân bay / Bay", icon: "i-plane", badge: "badge-flight" },
    medical: { label: "Y tế / Thuốc", icon: "i-shield", badge: "badge-medical" },
    transit: { label: "Di chuyển", icon: "i-route", badge: "" }
  };

  const STOP_STATUSES = {
    pending: { label: "Chưa đi", badge: "" },
    current: { label: "Đang ở đây", badge: "badge-primary" },
    done: { label: "Đã xong", badge: "badge-success" },
    moved: { label: "Dời / Hủy", badge: "badge-warn" }
  };

  const DOC_OPTIONS = [
    "Hộ chiếu gốc",
    "Ảnh hộ chiếu",
    "Visa",
    "Vé cứng",
    "Mã QR",
    "Không cần"
  ];

  const WC_OPTIONS = [
    "WC miễn phí",
    "WC thu phí",
    "WC rộng (đủ đoàn)",
    "WC ít buồng",
    "WC sạch"
  ];

  const WALK_OPTIONS = [
    "Dễ",
    "Vừa",
    "Đi bộ nhiều",
    "Nhiều dốc / bậc thang"
  ];

  const AIRCRAFT_MAKERS = ["Boeing", "Airbus", "Khác"];

  const FLIGHT_MEAL_OPTIONS = ["Không có", "Ăn nhẹ", "Ăn nóng", "Mua thêm"];

  const SEAT_COMFORT_OPTIONS = ["Rộng rãi", "Vừa phải", "Hơi chật"];

  const FLIGHT_SERVICE_OPTIONS = [
    "Chăn gối",
    "Nước & đồ uống",
    "Màn hình giải trí",
    "Cổng sạc USB",
    "Wi-Fi",
    "Suất ăn đặc biệt"
  ];

  const HOTEL_PHOTO_CHECKS = [
    "Mặt tiền / Cửa khách sạn",
    "Biển tên khách sạn",
    "Sảnh / Lưu ý"
  ];

  const PIN_LABEL_OPTIONS = [
    "Cổng vào",
    "Điểm thả khách",
    "Điểm đón khách",
    "Chỗ xe đỗ",
    "Điểm tập trung",
    "Cửa khách sạn",
    "Lối vào WC"
  ];

  const RULE_TAG_OPTIONS = [
    "Ăn mặc kín đáo",
    "Cấm bật lửa",
    "Cấm pin >20.000mAh",
    "Cấm gậy selfie / flycam",
    "Cấm chụp ảnh"
  ];

  const EXPENSE_TAGS = ["Nước", "Vé", "Ăn uống", "Xe / Gửi xe", "Mua sắm", "Khác"];

  const ROOM_TYPES = ["Double", "Twin (2 giường)", "Triple / Extra bed", "Phòng đơn"];

  const WEATHER_OPTIONS = ["Nắng", "Mưa", "Lạnh sâu", "Gió to", "Tuyết"];
  const TASTE_OPTIONS = ["Rất hợp", "Vừa / Ăn được", "Hơi mặn / nhiều dầu"];
  const HOTEL_FEATURE_OPTIONS = ["Cần ổ chuyển", "Không thang máy", "Cách âm kém", "Gần tàu điện"];
  const VISA_TYPES = ["Visa đoàn tờ rời", "Visa dán", "E-visa", "Miễn visa"];
  const TICKET_STATUS_OPTIONS = ["", "Chưa lấy vé", "Đã có mã QR", "Đã qua cổng"];
  const GROUP_TAG_OPTIONS = ["Trưởng nhóm", "Lớn tuổi", "Trẻ nhỏ", "Nhắc kỹ giờ"];
  const QUICK_SWEEP_ITEMS = [
    "Thu đủ thẻ phòng",
    "Đủ vali lên cốp",
    "Đủ khách & hộ chiếu",
    "Không quên đồ / cờ / máy"
  ];
  const INCIDENT_TEMPLATES = [
    { key: "health", label: "Khách ốm / Chấn thương", what: "[Y tế] Khách (tên/phòng): ... Triệu chứng: ...", action: "Đã hỗ trợ sơ cứu / đưa đi phòng khám / liên hệ bảo hiểm: ..." },
    { key: "lost", label: "Thất lạc đồ / Hộ chiếu", what: "[Thất lạc] Khách (tên/phòng): ... Vật bị mất: ... Nơi phát hiện: ...", action: "Đã quay lại tìm / báo lễ tân / trình báo công an: ..." },
    { key: "delay", label: "Trễ / Hủy chuyến", what: "[Chuyến bay] Chuyến: ... Trễ từ ... sang ...", action: "Đã thông báo đoàn, điều hành & điều chỉnh xe đón: ..." },
    { key: "complaint", label: "Phàn nàn KS / Ăn", what: "[Dịch vụ] Địa điểm: ... Nội dung khách góp ý: ...", action: "Đã làm việc với quản lý / đổi phòng / bổ sung món: ..." },
    { key: "bus", label: "Sự cố xe", what: "[Xe đoàn] Biển số: ... Tình trạng: ... Vị trí: ...", action: "Đã liên hệ điều hành đổi xe / xử lý kỹ thuật: ..." }
  ];

  const DEFAULT_CURRENCIES = ["VND", "RMB", "USD", "THB", "JPY", "KRW", "EUR"];

  const EXTRA_CURRENCY_PRESETS = ["TWD", "HKD", "MOP", "SGD", "MYR", "AUD", "GBP", "CAD", "CHF", "KHR", "LAK", "IDR", "PHP"];

  const CURRENCY_LABELS = {
    VND: "₫",
    RMB: "¥",
    USD: "$",
    THB: "฿",
    JPY: "¥JP",
    KRW: "₩",
    EUR: "€"
  };

  function esc(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function nl2br(str) {
    return esc(str).replace(/\n/g, "<br>");
  }

  function icon(id, cls) {
    return `<svg class="icon ${cls || ""}" aria-hidden="true"><use href="#${esc(id)}"/></svg>`;
  }

  function uid(prefix) {
    return (prefix || "id") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function normalizeKey(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "d")
      .toLowerCase()
      .replace(/^(nghi dem tai|nhan phong|tra phong|tham quan ben ngoai|tham quan|an trua tai|an toi tai|an sang tai|bua trua:?|bua toi:?|khach san|ks\.?|nha hang|diem mua sam:?)\s+/gi, "")
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
      .trim();
  }

  function slugify(str) {
    return String(str || "file")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "file";
  }

  function nowTimeStr() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseLocalDate(iso) {
    if (!iso) return null;
    const m = String(iso).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function addDaysIso(iso, delta) {
    const d = parseLocalDate(iso);
    if (!d) return "";
    d.setDate(d.getDate() + (Number(delta) || 0));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function fmtDayMonth(iso) {
    if (!iso) return "";
    const parts = String(iso).slice(0, 10).split("-");
    if (parts.length !== 3) return "";
    return `${parts[2]}/${parts[1]}`;
  }

  function getTourScheduleStatus(tour) {
    const tIso = todayIso();
    const tStr = fmtDateShort(tIso);
    if (!tour || !tour.departureDate) {
      return { phase: "unknown", todayIso: tIso, todayStr: tStr, currentDayIndex: -1, label: "", shortLabel: "" };
    }
    const start = parseLocalDate(tour.departureDate);
    const today = parseLocalDate(tIso);
    if (!start || !today) {
      return { phase: "unknown", todayIso: tIso, todayStr: tStr, currentDayIndex: -1, label: "", shortLabel: "" };
    }
    const numDays = Math.max(1, (tour.days || []).length);
    const diffDays = Math.round((today.getTime() - start.getTime()) / 86400000);
    const depStr = fmtDateShort(tour.departureDate);
    const calcEndIso = tour.endDate || addDaysIso(tour.departureDate, numDays - 1);
    const endStr = fmtDateShort(calcEndIso);

    if (diffDays < 0) {
      const daysUntil = -diffDays;
      return {
        phase: "upcoming",
        daysUntil,
        currentDayIndex: -1,
        todayIso: tIso,
        todayStr: tStr,
        depStr,
        endStr,
        label: daysUntil === 1 ? "Ngày mai khởi hành!" : `Còn ${daysUntil} ngày nữa khởi hành`,
        shortLabel: daysUntil === 1 ? "Mai đi" : `Còn ${daysUntil} ngày`
      };
    }
    if (diffDays >= 0 && diffDays < numDays) {
      const dayNumber = diffDays + 1;
      const daysLeft = numDays - dayNumber;
      return {
        phase: "active",
        currentDayIndex: diffDays,
        dayNumber,
        totalDays: numDays,
        daysLeft,
        todayIso: tIso,
        todayStr: tStr,
        depStr,
        endStr,
        label: `Đang ở Ngày ${dayNumber} / ${numDays}` + (daysLeft === 0 ? " (ngày cuối)" : ` · còn ${daysLeft} ngày`),
        shortLabel: `Đang đi N${dayNumber}/${numDays}`
      };
    }
    const lastDay = parseLocalDate(calcEndIso) || new Date(start.getTime() + (numDays - 1) * 86400000);
    const daysAgo = Math.max(1, Math.round((today.getTime() - lastDay.getTime()) / 86400000));
    return {
      phase: "ended",
      daysAgo,
      currentDayIndex: -1,
      todayIso: tIso,
      todayStr: tStr,
      depStr,
      endStr,
      label: daysAgo === 1 ? "Tour vừa kết thúc hôm qua" : `Đã kết thúc ${daysAgo} ngày trước`,
      shortLabel: "Đã kết thúc"
    };
  }

  function fmtDateShort(iso) {
    if (!iso) return "";
    const parts = String(iso).slice(0, 10).split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function fmtDateTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${hh}:${mi} ${dd}/${mm}`;
  }

  function relativeTime(iso) {
    if (!iso) return "";
    const diffMs = Date.now() - new Date(iso).getTime();
    if (isNaN(diffMs) || diffMs < 0) return "vừa xong";
    const mins = Math.floor(diffMs / 60000);
    if (mins < 2) return "vừa xong";
    if (mins < 60) return `${mins} phút trước`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} giờ trước`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} ngày trước`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${months} tháng trước`;
    const years = Math.floor(months / 12);
    return `${years} năm trước`;
  }

  function isStale(iso, daysThreshold) {
    if (!iso) return false;
    const diffDays = (Date.now() - new Date(iso).getTime()) / 86400000;
    return diffDays >= (daysThreshold || 120);
  }

  function fmtNum(n, decimals) {
    const val = Number(n) || 0;
    const dec = decimals !== undefined ? decimals : (Math.abs(val % 1) > 0.001 ? 2 : 0);
    return val.toLocaleString("vi-VN", {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec
    });
  }

  function fmtMoney(amount, currency) {
    const cur = currency || "VND";
    const val = Number(amount) || 0;
    if (cur === "VND") return fmtNum(Math.round(val), 0) + " ₫";
    const sym = CURRENCY_LABELS[cur] || cur;
    return fmtNum(val) + " " + (cur === "RMB" ? "RMB" : cur === "USD" ? "USD" : sym);
  }

  function fmtSignedVnd(amount) {
    const val = Math.round(Number(amount) || 0);
    const sign = val > 0 ? "+" : "";
    return sign + fmtNum(val, 0) + " ₫";
  }

  function fmtCountdown(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function parseNumber(raw) {
    if (typeof raw === "number") return isNaN(raw) ? 0 : raw;
    if (!raw) return 0;
    const cleaned = String(raw).trim().replace(/\s+/g, "").replace(/,/g, ".");
    // Handle Vietnamese thousand dots like 1.500.000
    if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      return Number(cleaned.replace(/\./g, "")) || 0;
    }
    return Number(cleaned.replace(/[^0-9.-]/g, "")) || 0;
  }

  /**
   * Smart Vietnamese quick-expense parser
   * Examples:
   *  - "Nước suối 150 tệ" -> { note: "Nước suối", amount: 150, currency: "RMB" }
   *  - "Gửi xe 50k" -> { note: "Gửi xe", amount: 50000, currency: "VND" }
   *  - "Mua quà 1.5tr" -> { note: "Mua quà", amount: 1500000, currency: "VND" }
   *  - "Tip tài xế 30 usd" -> { note: "Tip tài xế", amount: 30, currency: "USD" }
   *  - "Thu option 250000" -> { note: "Thu option", amount: 250000, currency: "VND" }
   */
  function parseSmartExpense(input, defaultCurrency, extraCurrencies) {
    const text = String(input || "").trim();
    if (!text) return { note: "", amount: 0, currency: defaultCurrency || "VND" };

    const extraList = Array.isArray(extraCurrencies)
      ? Array.from(new Set(extraCurrencies.map((c) => String(c || "").trim().toUpperCase()).filter((c) => /^[A-Z]{2,6}$/.test(c))))
          .sort((a, b) => b.length - a.length)
      : [];
    const baseUnits = "nhân dân tệ|triệu|trieu|nghìn|nghin|ngàn|euro|baht|bath|đồng|dong|vnd|rmb|cny|ndt|usd|thb|jpy|krw|eur|yên|yen|won|tệ|te|đô|do|tr|\\$|đ|k";
    const extraPattern = extraList.length ? extraList.map((c) => c.toLowerCase()).join("|") + "|" : "";
    const regex = new RegExp(`(\\d+(?:[.,]\\d+)*)\\s*(${extraPattern}${baseUnits})?(?=$|[\\s,.;:!?()/\\\\\\-–—])`, "gi");
    let bestMatch = null;
    let m;
    while ((m = regex.exec(text)) !== null) {
      // Skip numbers that look like times (e.g., 14:30)
      const after = text[m.index + m[0].length] || "";
      const before = text[m.index - 1] || "";
      if (after === ":" || before === ":") continue;
      if (m[2] || !bestMatch) {
        bestMatch = m;
        if (m[2]) break;
      }
    }

    if (!bestMatch) {
      return { note: text, amount: 0, currency: defaultCurrency || "VND" };
    }

    let rawNum = bestMatch[1];
    const unit = (bestMatch[2] || "").toLowerCase().trim();
    let num = 0;
    if (/^\d{1,3}(\.\d{3})+$/.test(rawNum)) {
      num = Number(rawNum.replace(/\./g, ""));
    } else if (/^\d{1,3}(,\d{3})+$/.test(rawNum)) {
      num = Number(rawNum.replace(/,/g, ""));
    } else {
      num = Number(rawNum.replace(",", "."));
    }

    let currency = defaultCurrency || "VND";
    if (["k", "ngàn", "nghin", "nghìn"].includes(unit)) {
      num *= 1000;
      currency = "VND";
    } else if (["tr", "triệu", "trieu"].includes(unit)) {
      num *= 1000000;
      currency = "VND";
    } else if (["tệ", "te", "ndt", "rmb", "cny", "nhân dân tệ"].includes(unit)) {
      currency = "RMB";
    } else if (["usd", "đô", "do", "$"].includes(unit)) {
      currency = "USD";
    } else if (["baht", "bath", "thb"].includes(unit)) {
      currency = "THB";
    } else if (["yên", "yen", "jpy"].includes(unit)) {
      currency = "JPY";
    } else if (["won", "krw"].includes(unit)) {
      currency = "KRW";
    } else if (["eur", "euro"].includes(unit)) {
      currency = "EUR";
    } else if (["đ", "đồng", "dong", "vnd"].includes(unit)) {
      currency = "VND";
    } else if (unit && extraList.includes(unit.toUpperCase())) {
      currency = unit.toUpperCase();
    }

    const note = (text.slice(0, bestMatch.index) + " " + text.slice(bestMatch.index + bestMatch[0].length))
      .replace(/(?:^|[\s])[-–—:,]+(?:$|[\s])/g, " ")
      .replace(/^[\s\-–—:,]+|[\s\-–—:,]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    return {
      note: note || text,
      amount: isNaN(num) ? 0 : num,
      currency
    };
  }

  function compressImage(file, maxDim, quality) {
    const limit = maxDim || 1280;
    const q = quality || 0.72;
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("File không phải ảnh hợp lệ."));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > limit || h > limit) {
            if (w >= h) {
              h = Math.round((h * limit) / w);
              w = limit;
            } else {
              w = Math.round((w * limit) / h);
              h = limit;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          try {
            const dataUrl = canvas.toDataURL("image/jpeg", q);
            resolve({ dataUrl, width: w, height: h });
          } catch (e) {
            resolve({ dataUrl: reader.result, width: w, height: h });
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function getStopPins(stop) {
    if (!stop) return [];
    const list = Array.isArray(stop.gpsPins)
      ? stop.gpsPins.filter((p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
          .map((p) => ({
            id: p.id || uid("pin"),
            label: String(p.label || "Vị trí đã ghim"),
            lat: Number(p.lat),
            lng: Number(p.lng),
            savedAt: p.savedAt || ""
          }))
      : [];
    if (!list.length && stop.gps && Number.isFinite(Number(stop.gps.lat)) && Number.isFinite(Number(stop.gps.lng))) {
      list.push({
        id: "__legacy_gps__",
        label: String(stop.gps.label || "Vị trí đã ghim"),
        lat: Number(stop.gps.lat),
        lng: Number(stop.gps.lng),
        savedAt: stop.gps.savedAt || "",
        legacy: true
      });
    }
    return list;
  }

  function pinMapLinks(lat, lng, label) {
    const la = Number(lat);
    const ln = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(ln)) {
      return { google: "", googleDir: "", amap: "", amapDir: "" };
    }
    const name = encodeURIComponent(String(label || "Điểm ghim").trim() || "Điểm ghim");
    return {
      google: `https://www.google.com/maps/search/?api=1&query=${la},${ln}`,
      googleDir: `https://www.google.com/maps/dir/?api=1&destination=${la},${ln}`,
      // Amap expects longitude FIRST and coordinate=wgs84 to avoid the 300-500m China offset
      amap: `https://uri.amap.com/marker?position=${ln},${la}&name=${name}&src=nhatkyhdv&coordinate=wgs84&callnative=1`,
      amapDir: `https://uri.amap.com/navigation?to=${ln},${la},${name}&mode=car&policy=1&src=nhatkyhdv&coordinate=wgs84&callnative=1`
    };
  }

  function parseCoordsOrMapLink(raw) {
    const str = String(raw || "").trim();
    if (!str) return null;
    if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|surl\.amap\.com)\//i.test(str) && !/[-+]?\d+\.\d+\s*,\s*[-+]?\d+\.\d+/.test(str)) {
      return { shortLink: true };
    }
    const ok = (lat, lng) => {
      const la = Number(lat);
      const ln = Number(lng);
      if (!Number.isFinite(la) || !Number.isFinite(ln)) return null;
      if (la < -90 || la > 90 || ln < -180 || ln > 180) return null;
      return { lat: la, lng: ln };
    };
    // Amap position=lng,lat or location=lng,lat or to=lng,lat
    let m = str.match(/[?&](?:position|location|to|from)=([-+]?\d+(?:\.\d+)?),([-+]?\d+(?:\.\d+)?)/i);
    if (m) return ok(m[2], m[1]);
    // Google Maps !3dLAT!4dLNG
    m = str.match(/!3d([-+]?\d+(?:\.\d+)?)!4d([-+]?\d+(?:\.\d+)?)/i);
    if (m) return ok(m[1], m[2]);
    // Google Maps @LAT,LNG or ?q=LAT,LNG or query=LAT,LNG or ll=LAT,LNG or destination=LAT,LNG
    m = str.match(/(?:@|[?&](?:q|query|ll|destination|center)=)([-+]?\d+(?:\.\d+)?)[,\s+]+([-+]?\d+(?:\.\d+)?)/i);
    if (m) return ok(m[1], m[2]);
    // Plain "lat, lng" or "lat lng"
    m = str.match(/^\s*([-+]?\d+(?:\.\d+)?)\s*[,;\s]\s*([-+]?\d+(?:\.\d+)?)\s*$/);
    if (m) return ok(m[1], m[2]);
    return null;
  }

  function buildRouteLinks(stops) {
    const realStops = (stops || []).filter(
      (s) => s.type !== "transit" && s.status !== "moved" && (getStopPins(s).length || s.localName || s.localAddress || s.address || s.title)
    );
    if (!realStops.length) return { google: "", amap: "", count: 0 };

    const gQueries = realStops.map((s) => {
      const p = getStopPins(s)[0];
      return p ? `${p.lat},${p.lng}` : (s.localAddress || s.address || s.localName || s.title);
    });
    const amapPoint = (s) => {
      const p = getStopPins(s)[0];
      const name = encodeURIComponent(s.localName || s.title || s.localAddress || "");
      return p ? `${p.lng},${p.lat},${name}` : `,,${name}`;
    };

    let google = "";
    if (gQueries.length === 1) {
      google = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(gQueries[0]);
    } else {
      google = "https://www.google.com/maps/dir/" + gQueries.map((x) => encodeURIComponent(x)).join("/");
    }

    let amap = "";
    if (realStops.length === 1) {
      const p = getStopPins(realStops[0])[0];
      amap = p
        ? pinMapLinks(p.lat, p.lng, realStops[0].localName || realStops[0].title).amap
        : "https://uri.amap.com/search?keyword=" + encodeURIComponent(realStops[0].localName || realStops[0].localAddress || realStops[0].title || "") + "&callnative=1";
    } else {
      const from = amapPoint(realStops[0]);
      const to = amapPoint(realStops[realStops.length - 1]);
      const via = realStops.length > 2 ? `&via=${amapPoint(realStops[1])}` : "";
      amap = `https://uri.amap.com/navigation?from=${from}&to=${to}${via}&mode=car&policy=1&src=nhatkyhdv&coordinate=wgs84&callnative=1`;
    }

    return { google, amap, count: realStops.length };
  }

  function singleMapLinks(stop) {
    const pins = getStopPins(stop);
    if (pins.length) {
      const p = pins[0];
      const links = pinMapLinks(p.lat, p.lng, stop.localName || stop.title || p.label);
      return Object.assign(links, { isPinned: true, pinLabel: p.label, pinCount: pins.length });
    }
    const q = (stop && (stop.localAddress || stop.address || stop.localName || stop.title)) || "";
    const aq = (stop && (stop.localName || stop.localAddress || stop.title)) || "";
    return {
      google: q ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q) : "",
      googleDir: q ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(q) : "",
      amap: aq ? "https://uri.amap.com/search?keyword=" + encodeURIComponent(aq) + "&src=nhatkyhdv&callnative=1" : "",
      amapDir: aq ? "https://uri.amap.com/navigation?to=,," + encodeURIComponent(aq) + "&mode=car&src=nhatkyhdv&callnative=1" : "",
      isPinned: false,
      pinLabel: "",
      pinCount: 0
    };
  }

  async function copyText(text, okMsg) {
    const str = String(text || "");
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(str);
      } else {
        throw new Error("no clipboard");
      }
      toast(okMsg || "Đã sao chép vào bộ nhớ tạm.");
      return true;
    } catch (_) {
      try {
        const ta = document.createElement("textarea");
        ta.value = str;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        toast(okMsg || "Đã sao chép vào bộ nhớ tạm.");
        return true;
      } catch (e) {
        toast("Không sao chép tự động được, vui lòng bôi đen copy.");
        return false;
      }
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function toast(msg, opts) {
    const root = document.getElementById("toast-container");
    if (!root) return;
    const isObj = opts && typeof opts === "object";
    const ms = isObj ? (opts.duration || (opts.actionLabel ? 9000 : 2400)) : (opts || 2400);
    const el = document.createElement("div");
    el.className = isObj && opts.actionLabel ? "toast has-action" : "toast";
    const span = document.createElement("span");
    span.textContent = msg;
    el.appendChild(span);
    let timer = null;
    const dismiss = () => {
      if (timer) clearTimeout(timer);
      el.style.opacity = "0";
      el.style.transition = "opacity 0.2s";
      setTimeout(() => el.remove(), 220);
    };
    if (isObj && opts.actionLabel && typeof opts.onAction === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-action-btn";
      btn.textContent = opts.actionLabel;
      btn.addEventListener("click", () => {
        dismiss();
        try { opts.onAction(); } catch (e) { console.error(e); }
      });
      el.appendChild(btn);
    }
    root.appendChild(el);
    timer = setTimeout(dismiss, ms);
  }

  function shiftTimeString(timeStr, deltaMin) {
    const s = String(timeStr || "").trim();
    const d = Number(deltaMin) || 0;
    if (!s || !d) return s;
    return s.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, hh, mm) => {
      const total = (((parseInt(hh, 10) * 60 + parseInt(mm, 10) + d) % 1440) + 1440) % 1440;
      const nh = String(Math.floor(total / 60)).padStart(2, "0");
      const nm = String(total % 60).padStart(2, "0");
      return `${nh}:${nm}`;
    });
  }

  function parseFirstTimeMins(timeStr) {
    const m = String(timeStr || "").match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (h > 23 || min > 59) return null;
    return h * 60 + min;
  }

  function getAirportArrivalHint(timeStr) {
    const mins = parseFirstTimeMins(timeStr);
    if (mins === null) return "";
    const target = ((mins - 180) % 1440 + 1440) % 1440;
    return `${String(Math.floor(target / 60)).padStart(2, "0")}:${String(target % 60).padStart(2, "0")}`;
  }

  function generateZaloTemplate(kind, tour, dayIndex) {
    if (!tour) return "";
    if (kind === "brief" && NK.store && NK.store.generateZaloBrief) {
      return NK.store.generateZaloBrief(tour, dayIndex);
    }
    const dep = tour.departureDate ? fmtDateShort(tour.departureDate) : "[ngày đi]";
    const fo = tour.flightOut || {};
    const c = tour.contacts || {};
    const day = tour.days && tour.days[dayIndex];
    const firstStop = day && (day.stops || []).find((s) => s.type !== "transit" && s.status !== "moved" && s.time);
    const meetTime = (firstStop && firstStop.time) || c.busStartTime || "[giờ]";
    if (kind === "before-flight") {
      const arr = fo.time ? getAirportArrivalHint(fo.time) : "[giờ có mặt]";
      return [
        `Kính chào Quý khách đoàn ${tour.title}!`,
        `Ngày khởi hành: ${dep}.`,
        fo.flightNo ? `• Chuyến bay: ${fo.flightNo}${fo.terminal ? ` (${fo.terminal})` : ""}${fo.time ? ` lúc ${fo.time}` : ""}.` : "• Chuyến bay: [nhập số hiệu chuyến bay].",
        `• Quý khách vui lòng có mặt tại sân bay trước ${arr} để làm thủ tục.`,
        `• Hành lý & giấy tờ: Hộ chiếu gốc (còn hạn ≥ 6 tháng), ${tour.visaType || "visa đoàn"}, không để pin dự phòng trong hành lý ký gửi.`,
        "Chúc Quý khách chuẩn bị chu đáo và có chuyến đi thật vui vẻ!"
      ].join("\n");
    }
    if (kind === "checkout") {
      return [
        `Kính gửi Quý khách lưu ý trả phòng (check-out) sáng mai:`,
        `• Giờ tập trung & gửi hành lý tại sảnh: ${meetTime}.`,
        "• Quý khách vui lòng kiểm tra kỹ: hộ chiếu, tiền/tư trang trong két sắt, sạc điện thoại, đồ trong nhà tắm và gửi lại đầy đủ thẻ phòng.",
        "• Nếu có dùng đồ minibar trong phòng vui lòng thanh toán trực tiếp tại lễ tân.",
        "Trân trọng cảm ơn Quý khách!"
      ].join("\n");
    }
    if (kind === "bus-call") {
      return [
        `Kính mời Quý khách tập trung ra xe lúc ${meetTime}!`,
        c.busPlate ? `• Biển số xe đoàn: ${c.busPlate}.` : "• Biển số xe: [nhập biển số].",
        "• Điểm hẹn: [nhập cổng / bãi xe].",
        "• Quý khách lưu ý kiểm tra kỹ đồ cá nhân và hộ chiếu trước khi rời điểm. Cảm ơn Quý khách!"
      ].join("\n");
    }
    if (kind === "thank-you") {
      return [
        `Kính gửi Quý khách đoàn ${tour.title},`,
        "Hành trình của chúng ta đã khép lại an toàn và nhiều kỷ niệm đẹp.",
        "Xin chân thành cảm ơn Quý khách đã luôn đồng hành, đúng giờ và tạo nên không khí thật ấm áp suốt chuyến đi.",
        "Chúc Quý khách thật nhiều sức khỏe, bình an và hẹn gặp lại trên những hành trình tiếp theo!"
      ].join("\n");
    }
    return "";
  }

  function getTourTzOffset(tour) {
    if (tour && tour.tzOffset !== undefined && tour.tzOffset !== null && tour.tzOffset !== "" && !isNaN(Number(tour.tzOffset))) {
      return Number(tour.tzOffset);
    }
    const pf = (tour && tour.finance && tour.finance.primaryForeign) || "RMB";
    const map = {
      RMB: 8, TWD: 8, HKD: 8, MOP: 8, SGD: 8, MYR: 8, PHP: 8,
      JPY: 9, KRW: 9,
      THB: 7, VND: 7, KHR: 7, LAK: 7, IDR: 7,
      AUD: 10, EUR: 1, CHF: 1, GBP: 0, USD: -5, CAD: -5
    };
    return Object.prototype.hasOwnProperty.call(map, pf) ? map[pf] : 7;
  }

  function formatHmFromDate(date, tzOffset) {
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return "";
    if (tzOffset !== undefined && tzOffset !== null && !isNaN(Number(tzOffset))) {
      const shifted = new Date(d.getTime() + Number(tzOffset) * 3600000);
      return `${String(shifted.getUTCHours()).padStart(2, "0")}:${String(shifted.getUTCMinutes()).padStart(2, "0")}`;
    }
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function formatDualClock(tzOffset) {
    const tz = Number(tzOffset);
    if (isNaN(tz)) return "";
    const now = new Date();
    const localHm = formatHmFromDate(now, tz);
    const vnHm = formatHmFromDate(now, 7);
    const diff = tz - 7;
    const diffStr = diff === 0 ? "cùng giờ" : `${diff > 0 ? "+" : ""}${diff}h`;
    return `Địa phương ${localHm} · VN ${vnHm} (${diffStr})`;
  }

  function formatMapLinksCopy(stop) {
    if (!stop) return "";
    const name = stop.title || stop.localName || "Điểm hẹn";
    const pins = getStopPins(stop);
    const lines = [name];
    if (stop.localName && stop.localName !== name) lines.push(stop.localName);
    if (stop.localAddress) lines.push(stop.localAddress);
    if (pins.length) {
      pins.forEach((p) => {
        const lk = pinMapLinks(p.lat, p.lng, `${stop.localName || name} - ${p.label}`.replace(/^\s*-\s*/, ""));
        lines.push(`• ${p.label}:`);
        lines.push(`  Google Maps: ${lk.google}`);
        lines.push(`  Amap: ${lk.amap}`);
      });
    } else {
      const lk = singleMapLinks(stop);
      if (lk.google) lines.push(`Google Maps: ${lk.google}`);
      if (lk.amap) lines.push(`Amap: ${lk.amap}`);
    }
    return lines.join("\n");
  }

  function generateIcs(opts) {
    const o = opts || {};
    const start = o.startDate instanceof Date ? o.startDate : new Date(o.startDate);
    if (isNaN(start.getTime())) return "";
    const end = o.endDate instanceof Date ? o.endDate : new Date(start.getTime() + (Number(o.durationMin) || 60) * 60000);
    const fmtUtc = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}T${String(d.getUTCHours()).padStart(2, "0")}${String(d.getUTCMinutes()).padStart(2, "0")}${String(d.getUTCSeconds()).padStart(2, "0")}Z`;
    const escIcs = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//NhatKyHDV//TourReminder//VI",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${uid("ics")}@nhatkyhdv`,
      `DTSTAMP:${fmtUtc(new Date())}`,
      `DTSTART:${fmtUtc(start)}`,
      `DTEND:${fmtUtc(end)}`,
      `SUMMARY:${escIcs(o.title || "Nhắc lịch tour")}`
    ];
    if (o.location) lines.push(`LOCATION:${escIcs(o.location)}`);
    if (o.description) lines.push(`DESCRIPTION:${escIcs(o.description)}`);
    const alarms = Array.isArray(o.alarms) ? o.alarms : [15];
    alarms.forEach((m) => {
      const mins = Math.max(0, Math.round(Number(m) || 0));
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:-PT${mins}M`, `DESCRIPTION:${escIcs(o.title || "Nhắc lịch")}`, "END:VALARM");
    });
    lines.push("END:VEVENT", "END:VCALENDAR", "");
    return lines.join("\r\n");
  }

  function csvEscape(val) {
    const s = val === null || val === undefined ? "" : String(val);
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }

  function getEmergencyNumbers(tour) {
    const pf = (tour && tour.finance && tour.finance.primaryForeign) || "VND";
    const byCur = {
      RMB: { country: "Trung Quốc", list: [["Công an", "110"], ["Cấp cứu", "120"], ["Cứu hỏa", "119"]] },
      TWD: { country: "Đài Loan", list: [["Cảnh sát", "110"], ["Cấp cứu / Cứu hỏa", "119"]] },
      HKD: { country: "Hồng Kông", list: [["Khẩn cấp chung", "999"]] },
      JPY: { country: "Nhật Bản", list: [["Cảnh sát", "110"], ["Cấp cứu / Cứu hỏa", "119"]] },
      KRW: { country: "Hàn Quốc", list: [["Cảnh sát", "112"], ["Cấp cứu / Cứu hỏa", "119"]] },
      THB: { country: "Thái Lan", list: [["Cảnh sát", "191"], ["Cấp cứu", "1669"], ["CS Du lịch", "1155"]] },
      SGD: { country: "Singapore", list: [["Cảnh sát", "999"], ["Cấp cứu / Cứu hỏa", "995"]] },
      MYR: { country: "Malaysia", list: [["Khẩn cấp chung", "999"]] },
      EUR: { country: "Châu Âu", list: [["Khẩn cấp chung", "112"]] },
      CHF: { country: "Thụy Sĩ", list: [["Khẩn cấp chung", "112"]] },
      GBP: { country: "Anh", list: [["Khẩn cấp chung", "999"]] },
      AUD: { country: "Úc", list: [["Khẩn cấp chung", "000"]] },
      USD: { country: "Mỹ / Canada", list: [["Khẩn cấp chung", "911"]] },
      CAD: { country: "Mỹ / Canada", list: [["Khẩn cấp chung", "911"]] },
      VND: { country: "Việt Nam", list: [["Công an", "113"], ["Cấp cứu", "115"], ["Cứu hỏa", "114"]] }
    };
    return byCur[pf] || byCur.VND;
  }

  // Safe, zero-eval arithmetic parser supporting +, -, *, /, (, )
  function evalSimpleAmount(raw) {
    if (typeof raw === "number") return isFinite(raw) ? raw : 0;
    let s = String(raw || "").trim().replace(/\s+/g, "").replace(/[xX×]/g, "*").replace(/÷/g, "/");
    if (!s) return 0;
    // Normalize plain Vietnamese thousands separator (e.g. 1.500.000) when no operator present
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, "")) || 0;
    if (/^\d+,\d{1,2}$/.test(s)) return Number(s.replace(",", ".")) || 0;
    // Strip thousands dots inside expressions (e.g. 1.500.000/3)
    s = s.replace(/\d{1,3}(\.\d{3})+(?!\d)/g, (m) => m.replace(/\./g, ""));
    s = s.replace(/,/g, ".");
    if (!/^[0-9.+\-*/()]+$/.test(s)) return 0;
    let pos = 0;
    const parseExpr = () => {
      let val = parseTerm();
      while (pos < s.length && (s[pos] === "+" || s[pos] === "-")) {
        const op = s[pos++];
        const r = parseTerm();
        val = op === "+" ? val + r : val - r;
      }
      return val;
    };
    const parseTerm = () => {
      let val = parseFactor();
      while (pos < s.length && (s[pos] === "*" || s[pos] === "/")) {
        const op = s[pos++];
        const r = parseFactor();
        if (op === "*") val *= r;
        else val = r === 0 ? NaN : val / r;
      }
      return val;
    };
    const parseFactor = () => {
      if (s[pos] === "+") { pos++; return parseFactor(); }
      if (s[pos] === "-") { pos++; return -parseFactor(); }
      if (s[pos] === "(") {
        pos++;
        const val = parseExpr();
        if (s[pos] !== ")") return NaN;
        pos++;
        return val;
      }
      const start = pos;
      let dots = 0;
      while (pos < s.length && ((s[pos] >= "0" && s[pos] <= "9") || s[pos] === ".")) {
        if (s[pos] === ".") dots++;
        pos++;
      }
      if (start === pos || dots > 1) return NaN;
      return parseFloat(s.slice(start, pos));
    };
    const res = parseExpr();
    if (pos !== s.length || !isFinite(res)) return 0;
    return Math.round(res * 100) / 100;
  }

  function generateNoticeCardPng(opts) {
    if (typeof document === "undefined") return "";
    const o = opts || {};
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext && canvas.getContext("2d");
    if (!ctx) return "";
    // Background
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, 1080, 1080);
    // Header bar
    ctx.fillStyle = "#1E3A5F";
    ctx.fillRect(0, 0, 1080, 190);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 34px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(o.header || "THÔNG BÁO ĐOÀN").slice(0, 44).toUpperCase(), 540, 108);
    if (o.tourTitle) {
      ctx.fillStyle = "#CBD5E1";
      ctx.font = "500 26px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(String(o.tourTitle).slice(0, 56), 540, 152);
    }
    // Helper wrap text
    const wrap = (text, maxW, maxLines) => {
      const paras = String(text || "").split(/\r?\n/);
      const out = [];
      for (const p of paras) {
        const words = p.trim().split(/\s+/).filter(Boolean);
        if (!words.length) { out.push(""); continue; }
        let line = words[0];
        for (let i = 1; i < words.length; i++) {
          const test = line + " " + words[i];
          if (ctx.measureText(test).width <= maxW) line = test;
          else { out.push(line); line = words[i]; }
        }
        out.push(line);
      }
      return out.slice(0, maxLines);
    };
    let y = 290;
    if (o.time) {
      ctx.fillStyle = "#DC2626";
      ctx.font = "800 92px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(String(o.time), 540, y);
      y += 90;
    }
    const mainText = String(o.title || "");
    const fontSize = mainText.length > 60 ? 44 : mainText.length > 26 ? 60 : 78;
    ctx.fillStyle = "#0F172A";
    ctx.font = `800 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
    const titleLines = wrap(mainText, 920, 5);
    titleLines.forEach((ln) => {
      ctx.fillText(ln, 540, y);
      y += Math.round(fontSize * 1.24);
    });
    if (o.subtitle) {
      y += 18;
      ctx.fillStyle = "#334155";
      ctx.font = "500 34px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = o.leftAlignBody ? "left" : "center";
      const subLines = wrap(o.subtitle, 900, 12);
      subLines.forEach((ln) => {
        if (y < 930) {
          ctx.fillText(ln, o.leftAlignBody ? 90 : 540, y);
          y += 46;
        }
      });
      ctx.textAlign = "center";
    }
    // Footer
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(0, 970, 1080, 110);
    ctx.fillStyle = "#1E3A5F";
    ctx.font = "700 30px -apple-system, BlinkMacSystemFont, sans-serif";
    const foot = [o.busPlate ? `Xe: ${o.busPlate}` : "", o.footer || "Nhật ký HDV"].filter(Boolean).join("  ·  ");
    ctx.fillText(foot.slice(0, 60), 540, 1036);
    try { return canvas.toDataURL("image/png"); } catch (_) { return ""; }
  }

  function createEmptyStop(type, partial) {
    const base = {
      id: uid("st"),
      type: type || "sight",
      title: "",
      localName: "",
      city: "",
      address: "",
      localAddress: "",
      phone: "",
      time: "",
      actualStartTime: "",
      actualEndTime: "",
      status: "pending",
      summary: "",
      docs: [],
      wcTags: [],
      wcNote: "",
      notes: "",
      rules: "",
      ruleTags: [],
      ticketing: "",
      hours: "",
      bestTime: "",
      durationAvg: "",
      walkLevel: "",
      elderKids: "",
      groupPhotoSpot: "",
      waitCafe: "",
      shoppingTips: "",
      ticketPrices: "",
      seasonNote: "",
      planB: "",
      isPlanB: false,
      // Hotel specific
      distanceCenter: "",
      hotelWifi: "",
      hotelBreakfast: "",
      hotelCheckout: "",
      hotelFeatures: [],
      roomHdv: "",
      roomLocal: "",
      roomDriver: "",
      hotelGuestNotes: "",
      pros: "",
      cons: "",
      nearbyEvening: "",
      // Meal / Rest specific
      tasteTag: "",
      tasteSpeed: "",
      parkingStaff: "",
      // Flight specific
      airline: "",
      flightNo: "",
      terminal: "",
      flightGate: "",
      flightBelt: "",
      flightPnr: "",
      flightCheckinClose: "",
      flightBoarding: "",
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
      airportProc: "",
      luggageSmoking: "",
      ticketStatus: "",
      // Transit specific
      distance: "",
      duration: "",
      actualDrive: "",
      noWcStretch: false,
      // Common ratings & metadata
      weather: "",
      isLessonStar: false,
      rating: 0,
      preference: "", // "good" | "avoid" | ""
      tags: [],
      shopMinMins: 60,
      shopStartIso: "",
      photos: [], // [{ id, caption, tag, createdAt }]
      gps: null, // { lat, lng, label, savedAt } (legacy primary pin)
      gpsPins: [], // [{ id, label, lat, lng, savedAt }]
      placeId: null,
      updatedAt: new Date().toISOString()
    };
    return Object.assign(base, partial || {});
  }

  function guessStopType(line) {
    const l = String(line || "").toLowerCase();
    if (/(chuyến bay|sân bay|nhà ga|cửa khẩu|nhập cảnh|xuất cảnh|(?:^|\s)(?:bay|ca\d{2,4}|vn\d{2,4}|vj\d{2,4})(?=$|\s|[,:]))/.test(l)) return "flight";
    if (/(khách sạn|hotel|nghỉ đêm|nhận phòng|check[\s-]?in|homestay|resort)/.test(l)) return "hotel";
    if (/(trạm dừng|dừng nghỉ|rest stop)/.test(l)) return "rest";
    if (/(ăn sáng|ăn trưa|ăn tối|bữa trưa|bữa tối|nhà hàng|quán ăn|yến tiệc|buffet|mua sắm)/.test(l)) return "meal";
    if (/(di chuyển.*\bkm|xe đưa đoàn.*tiếng)/.test(l)) return "transit";
    return "sight";
  }

  function parseTextItinerary(rawText) {
    const lines = String(rawText || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const days = [];
    let currentDay = null;
    const dayHeaderRe = /^(?:[*#•\-]+\s*)?(?:(?:tối|đêm|sáng|trưa|chiều)\s+)?(ngày|đêm|day)\s*\d+(\s*[:.\-–—(]|\s|$)/i;
    const timeRe = /^(\d{1,2}[:h]\d{2})\s*[-–—:.]?\s*(.*)$/i;

    for (const line of lines) {
      if (dayHeaderRe.test(line)) {
        const clean = line.replace(/^[*#•\-]+\s*/, "").replace(/[*]+$/g, "").trim();
        currentDay = {
          id: uid("day"),
          title: clean,
          subtitle: "",
          dayAlert: "",
          stops: []
        };
        days.push(currentDay);
      } else {
        if (!currentDay) {
          currentDay = {
            id: uid("day"),
            title: "Ngày 1",
            subtitle: "",
            dayAlert: "",
            stops: []
          };
          days.push(currentDay);
        }
        let body = line.replace(/^[*•\-–—+>]+\s*/, "").replace(/^\d+[.)]\s+/, "").trim();
        let time = "";
        const tm = body.match(timeRe);
        if (tm) {
          time = tm[1].replace(/h/i, ":").padStart(5, "0");
          body = tm[2].trim();
        }
        // #106: Recognize Sáng / Trưa / Chiều / Tối / Nghỉ đêm prefixes
        const periodMatch = body.match(/^(sáng|trưa|chiều|tối|đêm)\s*[:\-–—]\s*(.+)$/i);
        let periodHint = "";
        if (periodMatch) {
          periodHint = periodMatch[1].toLowerCase();
          body = periodMatch[2].trim();
          if (!time) {
            const pMap = { "sáng": "08:00", "trưa": "12:00", "chiều": "14:00", "tối": "18:30", "đêm": "21:00" };
            time = pMap[periodHint] || "";
          }
        }
        if (!body) continue;
        // Split title and note if separated by ":" or " - "
        let title = body;
        let summary = "";
        const sep = body.match(/^([^:]{3,65}):\s+(.+)$/);
        if (sep && !/^(ăn |bữa |điểm )/i.test(sep[1])) {
          title = sep[1].trim();
          summary = sep[2].trim();
        }
        let type = guessStopType(body);
        if (type === "sight" && /^(nghỉ đêm|về khách sạn|nhận phòng|check[\s-]?in)/i.test(body)) type = "hotel";
        else if (type === "sight" && (periodHint === "trưa" || periodHint === "tối") && /^(ăn|dùng bữa|buffet|lẩu)/i.test(body)) type = "meal";
        const docs = [];
        if (/hộ chiếu gốc/i.test(body)) docs.push("Hộ chiếu gốc");
        else if (/hộ chiếu/i.test(body)) docs.push("Ảnh hộ chiếu");
        if (/visa/i.test(body)) docs.push("Visa");
        currentDay.stops.push(createEmptyStop(type, { title, time, summary, docs }));
      }
    }
    return days;
  }

  /**
   * Import reference JSON format from CONG_CU_HANH_TRINH (or generic tour JSON)
   */
  function parseReferenceJson(data) {
    if (!data || typeof data !== "object") return null;
    if (!Array.isArray(data.days)) return null;

    const extractPhone = (str) => {
      const m = String(str || "").match(/(?:ĐT|Tel|Phone|电话|電話)[:：\s]*([0-9+\-\s()]{7,20})/i);
      return m ? m[1].trim() : "";
    };

    const days = data.days.map((d, idx) => {
      const rawItems = Array.isArray(d.stops) ? d.stops : (Array.isArray(d.items) ? d.items : []);
      const stops = rawItems.map((it) => {
        let type = it.type || "sight";
        if (type === "meal_shop") type = "meal";
        if (!STOP_TYPES[type]) type = guessStopType(it.title);

        const tags = Array.isArray(it.tags) ? it.tags.slice() : [];
        const docs = Array.isArray(it.docs) ? it.docs.slice() : [];
        const blob = `${it.securityNote || ""} ${it.summary || ""} ${tags.join(" ")}`;
        if (!docs.length) {
          if (/hộ chiếu gốc/i.test(blob)) docs.push("Hộ chiếu gốc");
          else if (/hộ chiếu/i.test(blob)) docs.push("Ảnh hộ chiếu");
          if (/visa/i.test(blob)) docs.push("Visa");
        }

        let walkLevel = it.walkLevel || "";
        if (!walkLevel) {
          if (/bậc|dốc/i.test(blob)) walkLevel = "Nhiều dốc / bậc thang";
          else if (/đi bộ nhiều/i.test(blob)) walkLevel = "Đi bộ nhiều";
        }

        const flightMatch = String(it.title || "").match(/\b([A-Z]{2}\d{3,4})\b/);
        return createEmptyStop(type, Object.assign({}, it, {
          id: uid("st"),
          type,
          title: it.title || (type === "transit" ? "Di chuyển" : "Điểm dừng"),
          localName: it.localName || "",
          city: it.city || "",
          address: it.address || "",
          localAddress: it.localAddress || "",
          phone: it.phone || extractPhone(it.address || it.localAddress),
          time: it.time || "",
          summary: it.summary || it.description || it.roadNote || "",
          notes: it.notes || (it.description && it.summary ? it.description : ""),
          rules: it.rules || it.securityNote || "",
          wcNote: it.wcNote || "",
          wcTags: Array.isArray(it.wcTags) ? it.wcTags.slice() : [],
          groupPhotoSpot: it.groupPhotoSpot || it.photoTip || "",
          shoppingTips: it.shoppingTips || it.snacks || "",
          hours: it.hours || it.closingTime || "",
          planB: it.planB || it.fallbackNote || "",
          docs,
          walkLevel,
          tags,
          distance: it.distance || "",
          duration: it.duration || "",
          airline: it.airline || "",
          flightNo: it.flightNo || (flightMatch ? flightMatch[1] : ""),
          terminal: it.terminal || "",
          aircraftMaker: it.aircraftMaker || "",
          aircraftModel: it.aircraftModel || "",
          baggage: it.baggage || "",
          baggageChecked: it.baggageChecked || "",
          baggageCarry: it.baggageCarry || "",
          mealType: it.mealType || "",
          mealNote: it.mealNote || "",
          seatComfort: it.seatComfort || "",
          seatNote: it.seatNote || "",
          flightServices: Array.isArray(it.flightServices) ? it.flightServices.slice() : [],
          flightServiceNote: it.flightServiceNote || "",
          businessPerks: it.businessPerks || "",
          taxRefund: it.taxRefund || "",
          hotelGuestNotes: type === "hotel" ? (it.hotelGuestNotes || it.summary || "") : "",
          distanceCenter: it.distanceCenter || "",
          pros: it.pros || "",
          cons: it.cons || "",
          gps: it.gps || null,
          gpsPins: Array.isArray(it.gpsPins) ? cloneDeep(it.gpsPins) : [],
          photos: [],
          status: "pending"
        }));
      });

      return {
        id: uid("day"),
        title: d.title || `Ngày ${idx + 1}`,
        subtitle: d.subtitle || "",
        dayAlert: d.dayAlert || "",
        stops
      };
    });

    const rates = Object.assign(
      { VND: 1, RMB: 4000, USD: 25500, THB: 750, JPY: 170, KRW: 19, EUR: 27500 },
      (data.rates && typeof data.rates === "object") ? data.rates : {}
    );
    if (data.currency && data.currency.code && data.currency.rate) {
      rates[String(data.currency.code).toUpperCase()] = Number(data.currency.rate) || 1;
    }

    // Extract flights info from explicit fields or first/last flight stop
    const allStops = days.flatMap((d) => d.stops);
    const flights = allStops.filter((s) => s.type === "flight");
    const outF = flights[0];
    const retF = flights.length > 1 ? flights[flights.length - 1] : null;
    const firstHotel = allStops.find((s) => s.type === "hotel");

    return {
      title: data.title || "Tour nhập từ JSON",
      route: data.route || (data.title || "").split("(")[0].trim(),
      departureDate: data.departureDate || todayIso(),
      durationText: data.durationText || `${days.length} ngày`,
      primaryForeign: data.primaryForeign || ((data.currency && data.currency.code) ? String(data.currency.code).toUpperCase() : "RMB"),
      rates,
      days,
      contacts: Object.assign(
        firstHotel ? { hotelName: firstHotel.title.replace(/^(Nghỉ đêm tại|Nhận phòng)\s+/i, "").trim(), hotelPhone: firstHotel.phone || "" } : {},
        (data.contacts && typeof data.contacts === "object") ? data.contacts : {}
      ),
      tipConfig: (data.tipConfig && typeof data.tipConfig === "object") ? data.tipConfig : null,
      checklistsOverride: (data.checklists && typeof data.checklists === "object") ? data.checklists : null,
      extraPreChecklist: Array.isArray(data.checklist) ? data.checklist : null,
      quickNotes: Array.isArray(data.quickNotes) ? data.quickNotes : null,
      flightOut: data.flightOut || (outF ? {
        airline: outF.airline || "",
        flightNo: outF.flightNo || outF.title,
        terminal: outF.terminal || "",
        time: outF.time || "",
        gatePickup: data.groupNote || "",
        aircraftMaker: outF.aircraftMaker || "",
        aircraftModel: outF.aircraftModel || "",
        baggage: outF.baggage || "",
        baggageChecked: outF.baggageChecked || "",
        baggageCarry: outF.baggageCarry || "",
        mealType: outF.mealType || "",
        mealNote: outF.mealNote || "",
        seatComfort: outF.seatComfort || "",
        seatNote: outF.seatNote || "",
        flightServices: Array.isArray(outF.flightServices) ? outF.flightServices.slice() : [],
        flightServiceNote: outF.flightServiceNote || "",
        businessPerks: outF.businessPerks || "",
        taxRefund: outF.taxRefund || "",
        note: outF.rules || ""
      } : null),
      flightBack: data.flightBack || (retF ? {
        airline: retF.airline || "",
        flightNo: retF.flightNo || retF.title,
        terminal: retF.terminal || "",
        time: retF.time || "",
        gatePickup: "",
        aircraftMaker: retF.aircraftMaker || "",
        aircraftModel: retF.aircraftModel || "",
        baggage: retF.baggage || "",
        baggageChecked: retF.baggageChecked || "",
        baggageCarry: retF.baggageCarry || "",
        mealType: retF.mealType || "",
        mealNote: retF.mealNote || "",
        seatComfort: retF.seatComfort || "",
        seatNote: retF.seatNote || "",
        flightServices: Array.isArray(retF.flightServices) ? retF.flightServices.slice() : [],
        flightServiceNote: retF.flightServiceNote || "",
        businessPerks: retF.businessPerks || "",
        taxRefund: retF.taxRefund || "",
        note: retF.rules || ""
      } : null)
    };
  }

  function inspectJsonFile(json, filename) {
    if (!json || typeof json !== "object") return null;
    if (json.format === "nhat-ky-hdv-backup-v1" && json.state && typeof json.state === "object") {
      return {
        kind: "backup",
        filename: filename || "",
        exportedAt: json.exportedAt || "",
        tourCount: Array.isArray(json.state.tours) ? json.state.tours.length : 0,
        placeCount: Array.isArray(json.state.places) ? json.state.places.length : 0,
        photoCount: json.photos && typeof json.photos === "object" ? Object.keys(json.photos).length : 0,
        payload: json
      };
    }
    if (json.format === "nhat-ky-hdv-tour-v1" && json.tour && typeof json.tour === "object" && Array.isArray(json.tour.days)) {
      const t = json.tour;
      return {
        kind: "tour-archive",
        filename: filename || "",
        exportedAt: json.exportedAt || "",
        title: t.title || "Hồ sơ tour",
        departureDate: t.departureDate || "",
        dayCount: t.days.length,
        stopCount: t.days.reduce((s, d) => s + (Array.isArray(d.stops) ? d.stops.length : 0), 0),
        expenseCount: (t.finance && Array.isArray(t.finance.expenses)) ? t.finance.expenses.length : 0,
        photoCount: json.photos && typeof json.photos === "object" ? Object.keys(json.photos).length : 0,
        payload: json
      };
    }
    const parsed = parseReferenceJson(json);
    if (parsed) {
      return {
        kind: "itinerary",
        filename: filename || "",
        parsed
      };
    }
    return null;
  }

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function debounce(fn, wait) {
    let t;
    return function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait || 200);
    };
  }

  NK.APP_VERSION = APP_VERSION;
  NK.STOP_TYPES = STOP_TYPES;
  NK.STOP_STATUSES = STOP_STATUSES;
  NK.DOC_OPTIONS = DOC_OPTIONS;
  NK.WC_OPTIONS = WC_OPTIONS;
  NK.WALK_OPTIONS = WALK_OPTIONS;
  NK.AIRCRAFT_MAKERS = AIRCRAFT_MAKERS;
  NK.FLIGHT_MEAL_OPTIONS = FLIGHT_MEAL_OPTIONS;
  NK.SEAT_COMFORT_OPTIONS = SEAT_COMFORT_OPTIONS;
  NK.FLIGHT_SERVICE_OPTIONS = FLIGHT_SERVICE_OPTIONS;
  NK.HOTEL_PHOTO_CHECKS = HOTEL_PHOTO_CHECKS;
  NK.PIN_LABEL_OPTIONS = PIN_LABEL_OPTIONS;
  NK.RULE_TAG_OPTIONS = RULE_TAG_OPTIONS;
  NK.EXPENSE_TAGS = EXPENSE_TAGS;
  NK.ROOM_TYPES = ROOM_TYPES;
  NK.WEATHER_OPTIONS = WEATHER_OPTIONS;
  NK.TASTE_OPTIONS = TASTE_OPTIONS;
  NK.HOTEL_FEATURE_OPTIONS = HOTEL_FEATURE_OPTIONS;
  NK.VISA_TYPES = VISA_TYPES;
  NK.TICKET_STATUS_OPTIONS = TICKET_STATUS_OPTIONS;
  NK.GROUP_TAG_OPTIONS = GROUP_TAG_OPTIONS;
  NK.QUICK_SWEEP_ITEMS = QUICK_SWEEP_ITEMS;
  NK.INCIDENT_TEMPLATES = INCIDENT_TEMPLATES;
  NK.DEFAULT_CURRENCIES = DEFAULT_CURRENCIES;
  NK.EXTRA_CURRENCY_PRESETS = EXTRA_CURRENCY_PRESETS;
  NK.CURRENCY_LABELS = CURRENCY_LABELS;

  NK.h = {
    esc,
    nl2br,
    icon,
    uid,
    normalizeKey,
    slugify,
    nowTimeStr,
    todayIso,
    parseLocalDate,
    addDaysIso,
    fmtDayMonth,
    getTourScheduleStatus,
    fmtDateShort,
    fmtDateTime,
    relativeTime,
    isStale,
    fmtNum,
    fmtMoney,
    fmtSignedVnd,
    fmtCountdown,
    parseNumber,
    parseSmartExpense,
    compressImage,
    getStopPins,
    pinMapLinks,
    parseCoordsOrMapLink,
    buildRouteLinks,
    singleMapLinks,
    copyText,
    downloadFile,
    toast,
    shiftTimeString,
    parseFirstTimeMins,
    getAirportArrivalHint,
    generateZaloTemplate,
    getTourTzOffset,
    formatHmFromDate,
    formatDualClock,
    formatMapLinksCopy,
    generateIcs,
    csvEscape,
    formatBytes,
    getEmergencyNumbers,
    evalSimpleAmount,
    generateNoticeCardPng,
    createEmptyStop,
    guessStopType,
    parseTextItinerary,
    parseReferenceJson,
    inspectJsonFile,
    cloneDeep,
    debounce
  };
})(window);
