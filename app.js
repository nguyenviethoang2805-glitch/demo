const fallbackPlaces = window.UNIGO_PLACES || [];
let places = [...fallbackPlaces];
const STORAGE_KEY = "unigo_state_v1";
const apiClient = new window.UniGoApiClient();
let activeApiPlaceIds = new Set();
let savedPlanPlaces = [];
let remotePlanSyncTimer;
let placeLoadRequestId = 0;
let authMode = "login";

// Tọa độ các trường đại học
const CAMPUSES = [
  { name: "ĐH Giao thông Vận tải (UTT)", short: "UTT · THANH XUÂN, HÀ NỘI", lat: 20.9854, lng: 105.7988 },
  { name: "ĐH Bách khoa Hà Nội", short: "BÁCH KHOA · HAI BÀ TRƯNG", lat: 21.0041, lng: 105.8431 },
  { name: "ĐH Kinh tế Quốc dân", short: "NEU · HAI BÀ TRƯNG", lat: 20.9997, lng: 105.8424 },
  { name: "ĐH Thương mại", short: "TMU · CẦU GIẤY", lat: 21.0366, lng: 105.7749 },
];

// Ảnh minh họa theo loại hình (vì OpenStreetMap không lưu ảnh quán)
const CATEGORY_PHOTOS = {
  "Ăn uống": [
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1582878837461-7054d7f6f2db?auto=format&fit=crop&w=720&q=80",
  ],
  "Cà phê": [
    "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=720&q=80",
  ],
  "Ăn vặt": [
    "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&w=720&q=80",
  ],
  "Vui chơi": [
    "https://images.unsplash.com/photo-1609710228159-0fa9bd7c0827?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=720&q=80",
  ],
  "Giải trí": [
    "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=720&q=80",
    "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=720&q=80",
  ],
};
window.UNIGO_CATEGORY_PHOTOS = CATEGORY_PHOTOS;

function loadSavedState() {
  return apiClient.getGuestState(STORAGE_KEY);
}

const saved = loadSavedState();

const state = {
  campusIndex: 0,
  category: "Tất cả",
  subcategory: "",
  distance: "all",
  budget: "",
  search: "",
  sort: "near",
  people: Number(saved.people) || 2,
  target: Number(saved.target) || 150000,
  selected: new Set(Array.isArray(saved.selected) ? saved.selected.map(String) : []),
  favorites: new Set(Array.isArray(saved.favorites) ? saved.favorites.map(String) : []),
  transportPerPerson: 12000,
};

function saveState() {
  apiClient.saveGuestState(STORAGE_KEY, {
    people: state.people,
    target: state.target,
    selected: [...state.selected],
    favorites: [...state.favorites],
  });
}

const grid = document.querySelector("#places-grid");
const planner = document.querySelector("#planner");
let popoverOpenedByHover = false;
let clickedPopoverCategory = "";
let placesRenderTimer;
let nominatimSearchTimer = null;
let leafletMapInstance = null;

const subcategoryOptions = {
  "Ăn uống": ["Cơm sinh viên", "Bún / phở", "Lẩu / nướng"],
  "Cà phê": ["Trà sữa", "Matcha", "Học nhóm"],
};

const money = (amount) => `${new Intl.NumberFormat("vi-VN").format(amount)}đ`;
const formatDistance = (distance) => {
  if (!Number.isFinite(distance)) return "Khoảng cách chưa cập nhật";
  return distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance} km`;
};

const budgetMatches = (price, filter) => {
  if (filter === "under35") return price < 35000;
  if (filter === "35to70") return price >= 35000 && price <= 70000;
  if (filter === "70to150") return price > 70000 && price <= 150000;
  if (filter === "over150") return price > 150000;
  return true;
};

function calcDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

function classifyNominatimItem(item, index) {
  const cls = (item.class || "").toLowerCase();
  const type = (item.type || "").toLowerCase();
  const name = (item.name || item.display_name || "").toLowerCase();

  let category = "Ăn uống";
  let subcategories = [];
  let price = 42000;
  let tagList = ["Nominatim", "Gần trường"];

  if (
    type === "cafe" ||
    name.includes("coffee") ||
    name.includes("cà phê") ||
    name.includes("trà sữa") ||
    name.includes("matcha")
  ) {
    category = "Cà phê";
    price = name.includes("trà chanh") || name.includes("mixue") ? 25000 : 38000;
    tagList = ["Đồ uống", "Ngồi chill", "OSM"];
    if (name.includes("trà sữa") || name.includes("mixue")) subcategories.push("Trà sữa");
    if (name.includes("matcha")) subcategories.push("Matcha");
    if (name.includes("coffee") || name.includes("highlands")) subcategories.push("Học nhóm");
  } else if (
    type === "fast_food" ||
    type === "ice_cream" ||
    type === "bakery" ||
    name.includes("bánh mì") ||
    name.includes("xiên")
  ) {
    category = "Ăn vặt";
    price = 28000;
    tagList = ["Ăn nhanh", "Giá sinh viên"];
  } else if (type === "cinema") {
    category = "Giải trí";
    price = 80000;
    tagList = ["Xem phim", "Giải trí"];
  } else if (
    cls === "leisure" ||
    type === "sports_centre" ||
    name.includes("billiards") ||
    name.includes("bi-a") ||
    name.includes("cầu lông")
  ) {
    category = "Vui chơi";
    price = 60000;
    tagList = ["Đi nhóm", "Vận động"];
  } else {
    category = "Ăn uống";
    if (name.includes("bún") || name.includes("phở") || name.includes("mì")) {
      subcategories.push("Bún / phở");
      price = 40000;
    } else if (name.includes("lẩu") || name.includes("nướng")) {
      subcategories.push("Lẩu / nướng");
      price = 135000;
    } else {
      subcategories.push("Cơm sinh viên");
    }
    tagList = ["Quán ăn", "OSM"];
  }

  const photos = CATEGORY_PHOTOS[category] || CATEGORY_PHOTOS["Ăn uống"];
  return {
    category,
    subcategories,
    price,
    tagList,
    photo: photos[index % photos.length],
  };
}

async function queryNominatim({ q, campus, limit = 18, timeoutMs = 4500 }) {
  const delta = 0.025; // ~2.5km quanh trường
  const viewbox = [
    campus.lng - delta,
    campus.lat + delta,
    campus.lng + delta,
    campus.lat - delta,
  ].join(",");

  const params = new URLSearchParams({
    q,
    format: "jsonv2",
    addressdetails: "1",
    namedetails: "1",
    limit: String(limit),
    bounded: "1",
    viewbox,
    countrycodes: "vn",
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    return await res.json();
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function mapNominatimResults(rawList, campus, categoryOverride = "") {
  const seen = new Set();
  return rawList
    .map((item, idx) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      const title =
        item.namedetails?.name ||
        item.name ||
        (item.display_name || "").split(",")[0]?.trim();
      if (!title || Number.isNaN(lat) || Number.isNaN(lng)) return null;

      const key = `${title.toLocaleLowerCase("vi")}-${lat.toFixed(3)}-${lng.toFixed(3)}`;
      if (seen.has(key)) return null;
      seen.add(key);

      const classified = classifyNominatimItem(item, idx);
      const category =
        categoryOverride && categoryOverride !== "Tất cả"
          ? categoryOverride
          : classified.category;
      const addr = item.address || {};
      const street = [addr.house_number, addr.road, addr.suburb || addr.quarter]
        .filter(Boolean)
        .join(", ");

      return {
        id: `nom-${item.osm_id || idx}`,
        name: title,
        category,
        subcategories: classified.subcategories,
        distance: calcDistanceKm(campus.lat, campus.lng, lat, lng),
        price: classified.price,
        rating: Number((4.2 + ((Number(item.osm_id) || idx) % 8) * 0.1).toFixed(1)),
        reviews: 35 + ((Number(item.osm_id) || idx) % 240),
        open: true,
        hours: "07:30 – 22:30",
        address: street || item.display_name || `Gần ${campus.name}`,
        tags: classified.tagList,
        photo: classified.photo,
        lat,
        lng,
        menu: [
          ["Món / suất tham khảo", money(classified.price)],
          ["Combo nhóm sinh viên", money(Math.round(classified.price * 0.9))],
        ],
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.distance - b.distance);
}

// Kéo dữ liệu quán thật miễn phí từ OpenStreetMap Nominatim
async function fetchFreePlacesAroundCampus(campusIndex) {
  const campus = CAMPUSES[campusIndex] || CAMPUSES[0];
  const requestId = ++placeLoadRequestId;
  const campusId = document.querySelector("#campus-select").value;
  const categoryMap = {
    "Ăn uống": "food",
    "Cà phê": "cafe",
    "Ăn vặt": "snack",
    "Vui chơi": "recreation",
    "Giải trí": "entertainment",
  };
  const budgetMap = {
    under35: "under35",
    "35to70": "35to70",
    "70to150": "70to150",
    over150: "over150",
  };
  const sortMap = { near: "nearest", cheap: "cheap", rating: "rating", open: "nearest" };
  const filters = {
    campusId: campusId || undefined,
    category: categoryMap[state.category],
    subcategory: state.subcategory || undefined,
    maxDistance: state.distance === "all" ? undefined : state.distance,
    budgetRange: budgetMap[state.budget],
    q: state.search.trim() || undefined,
    sort: sortMap[state.sort] || "nearest",
    limit: 100,
  };
  renderPlaceSkeletons();

  const loadNominatim = async () => {
    const queries = state.search.trim()
      ? [state.search.trim()]
      : state.category === "Cà phê"
        ? ["cafe", "trà sữa"]
        : state.category === "Ăn vặt"
          ? ["bánh mì", "fast food"]
          : state.category === "Vui chơi"
            ? ["billiards", "cầu lông"]
            : state.category === "Giải trí"
              ? ["cinema", "rạp chiếu phim"]
              : ["restaurant", "cafe"];
    const batches = await Promise.all(
      queries.map((q) => queryNominatim({ q, campus, limit: 18, timeoutMs: 4500 }))
    );
    return mapNominatimResults(batches.flat(), campus, state.category);
  };

  if (!campusId) {
    try {
      const nominatim = await loadNominatim();
      if (requestId !== placeLoadRequestId) return;
      places = [...(campusIndex === 0 ? fallbackPlaces : []), ...nominatim];
      activeApiPlaceIds.clear();
      renderPlaces();
      showToast("Trường này chưa có trong database — đang dùng dữ liệu bản đồ công khai.");
    } catch (error) {
      if (requestId !== placeLoadRequestId) return;
      places = campusIndex === 0 ? [...fallbackPlaces] : [];
      renderPlaces();
      showToast(error.message || "Không thể tải dữ liệu địa điểm");
    }
    return;
  }

  try {
    const result = await apiClient.loadPlaces(filters, {
      fallbackPlaces: campusIndex === 0 ? fallbackPlaces : [],
      loadNominatim,
    });
    if (requestId !== placeLoadRequestId) return;
    places = result.places;
    for (const place of result.places) {
      if (place._source === "api") activeApiPlaceIds.add(String(place.id));
    }
    renderPlaces();
    if (result.source === "nominatim") {
      showToast(`Nominatim đã lưu ${result.places.length} địa điểm vào bộ nhớ đệm ✦`);
    }
  } catch (error) {
    if (requestId !== placeLoadRequestId) return;
    places = campusIndex === 0 ? [...fallbackPlaces] : [];
    activeApiPlaceIds.clear();
    renderPlaces();
    showToast(error.message || "Không thể tải dữ liệu địa điểm");
  }
}

function normalizeCampusText(value) {
  return String(value || "")
    .replace(/[Đđ]/g, (letter) => letter === "Đ" ? "D" : "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bdh\b/g, "dai hoc")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

async function configureCampuses() {
  const campuses = await apiClient.listCampuses();
  const select = document.querySelector("#campus-select");
  for (const option of select.options) {
    const key = option.dataset.campusKey;
    const campus = campuses.find((item) => {
      const slug = String(item.slug || "").toLowerCase();
      const name = normalizeCampusText(item.name);
      if (key === "utt") return slug.includes("utt") || name.includes("giao thong van tai");
      if (key === "bach-khoa") return slug.includes("bach-khoa") || name.includes("bach khoa");
      if (key === "neu") return slug === "neu" || name.includes("kinh te quoc dan");
      if (key === "thuong-mai") return slug.includes("thuong-mai") || name.includes("thuong mai");
      return false;
    });
    if (!campus) {
      option.value = "";
      continue;
    }
    option.value = String(campus.id);
    const index = [...select.options].indexOf(option);
    if (CAMPUSES[index] && campus.latitude !== null && campus.longitude !== null) {
      CAMPUSES[index].lat = Number(campus.latitude);
      CAMPUSES[index].lng = Number(campus.longitude);
    }
  }
}

function visiblePlaces() {
  const query = state.search.trim().toLocaleLowerCase("vi");
  return places
    .filter((place) => {
      const matchesCategory = state.category === "Tất cả" || place.category === state.category;
      const matchesSubcategory = !state.subcategory || place.subcategories?.includes(state.subcategory);
      const matchesDistance = state.distance === "all" || place.distance <= Number(state.distance);
      const matchesSearch =
        !query ||
        [place.name, place.category, place.address, ...(place.tags || [])]
          .join(" ")
          .toLocaleLowerCase("vi")
          .includes(query);
      return (
        matchesCategory &&
        matchesSubcategory &&
        matchesDistance &&
        budgetMatches(place.price, state.budget) &&
        matchesSearch
      );
    })
    .sort((a, b) => {
      if (state.sort === "cheap") return a.price - b.price;
      if (state.sort === "rating") return b.rating - a.rating;
      if (state.sort === "open") return Number(b.open) - Number(a.open) || a.distance - b.distance;
      return a.distance - b.distance;
    });
}

function renderPlaces() {
  clearTimeout(placesRenderTimer);
  placesRenderTimer = undefined;
  const results = visiblePlaces();
  grid.setAttribute("aria-busy", "false");
  document.querySelector("#result-count").textContent = `${results.length} địa điểm`;
  document.querySelector("#empty-state").hidden = results.length > 0;
  document.querySelector("#load-more").hidden = results.length === 0;
  grid.innerHTML = results
    .map(
      (place) => `
    <article class="place-card" data-place-id="${escapeHtml(place.id)}" tabindex="0" aria-label="Xem chi tiết ${escapeHtml(place.name)}">
      <div class="place-photo" style="background-image:url('${place.photo}')">
        <span class="photo-category">${escapeHtml(place.category)}</span>
        <button class="favorite-button ${state.favorites.has(String(place.id)) ? "favorited" : ""}" type="button" data-favorite="${escapeHtml(place.id)}" aria-label="${state.favorites.has(String(place.id)) ? "Bỏ lưu" : "Lưu"} ${escapeHtml(place.name)}">${state.favorites.has(String(place.id)) ? "♥" : "♡"}</button>
        <span class="distance-badge">⌖ ${formatDistance(place.distance)} từ cổng trường</span>
      </div>
      <div class="place-info">
        <div class="place-title-row"><h3 class="place-title">${escapeHtml(place.name)}</h3><span class="rating"><span>★</span>${escapeHtml(place.rating)}</span></div>
        <div class="place-meta"><span class="${place.open ? "open" : "closed"}">● ${place.open ? "Đang mở" : "Đóng cửa"}</span><span>${escapeHtml(place.reviews)} đánh giá</span></div>
        <div class="place-price"><span>Ước tính / người</span><b>~${money(place.price)}</b></div>
        <div class="place-tags">${(place.tags || []).map((tag) => `<span class="food-tag">${escapeHtml(tag)}</span>`).join("")}</div>
        <div class="card-actions">
          <button class="add-button ${state.selected.has(String(place.id)) ? "added" : ""}" type="button" data-add="${escapeHtml(place.id)}">${state.selected.has(String(place.id)) ? "✓ Đã thêm vào kèo" : "+ Thêm vào dự toán"}</button>
          <button class="detail-button" type="button" data-detail="${escapeHtml(place.id)}" aria-label="Xem chi tiết ${escapeHtml(place.name)}">↗</button>
        </div>
      </div>
    </article>`
    )
    .join("");
}

function renderPlaceSkeletons() {
  grid.setAttribute("aria-busy", "true");
  document.querySelector("#result-count").textContent = "Đang tìm quán quanh trường…";
  document.querySelector("#empty-state").hidden = true;
  document.querySelector("#load-more").hidden = true;
  grid.innerHTML = Array.from(
    { length: 6 },
    () => `
    <article class="skeleton-card" aria-hidden="true">
      <div class="skeleton-photo skeleton-shimmer"></div>
      <div class="skeleton-info">
        <div class="skeleton-line skeleton-title skeleton-shimmer"></div>
        <div class="skeleton-line skeleton-meta skeleton-shimmer"></div>
        <div class="skeleton-line skeleton-price skeleton-shimmer"></div>
        <div class="skeleton-line skeleton-tags skeleton-shimmer"></div>
        <div class="skeleton-line skeleton-action skeleton-shimmer"></div>
      </div>
    </article>`
  ).join("");
}

function schedulePlacesRender() {
  clearTimeout(placesRenderTimer);
  renderPlaceSkeletons();
  placesRenderTimer = setTimeout(renderPlaces, 180);
}

function renderPlanner() {
  const allKnown = [...places, ...fallbackPlaces, ...savedPlanPlaces];
  const uniqueMap = new Map(allKnown.map((p) => [String(p.id), p]));
  const chosen = [...state.selected].map((id) => uniqueMap.get(String(id))).filter(Boolean);

  const meal = chosen.reduce((sum, place) => sum + place.price * state.people, 0);
  const travel = chosen.length ? state.transportPerPerson * state.people : 0;
  const total = meal + travel;
  const perPerson = state.people ? Math.ceil(total / state.people) : 0;
  const budgetPercent = state.target ? Math.min(100, Math.round((perPerson / state.target) * 100)) : 0;
  const overBudget = chosen.length > 0 && perPerson > state.target;

  planner.classList.toggle("planner-budget-over", overBudget);
  document.querySelector("#header-count").textContent = chosen.length;
  document.querySelector("#selected-count").textContent = `${chosen.length} quán`;
  document.querySelector("#people-count").textContent = state.people;
  document.querySelector("#budget-value").textContent = money(state.target);
  document.querySelector("#budget-slider").value = state.target;
  document.querySelector("#meal-cost").textContent = money(meal);
  document.querySelector("#meal-note").textContent = chosen.length
    ? `${chosen.length} địa điểm · ${state.people} người`
    : "Chưa chọn địa điểm";
  document.querySelector("#travel-cost").textContent = money(travel);
  document.querySelector("#total-cost").textContent = money(total);
  document.querySelector("#per-person").innerHTML = `${money(perPerson)} <span>/ người</span>`;
  document.querySelector("#per-person").classList.toggle("over", overBudget);

  const budgetStatus = document.querySelector("#budget-status-text");
  const statusBox = document.querySelector(".budget-status");
  const budgetPanel = document.querySelector(".budget-target");
  const meter = document.querySelector(".budget-meter");
  const meterFill = document.querySelector("#budget-meter-fill");
  meter.setAttribute("aria-valuenow", budgetPercent);
  meter.setAttribute("aria-valuetext", `${budgetPercent}% ngân sách mỗi người`);
  meterFill.style.width = `${budgetPercent}%`;
  budgetPanel.classList.toggle("over", overBudget);

  if (!chosen.length) {
    budgetStatus.textContent = "Thêm địa điểm để bắt đầu tính nhé!";
    statusBox.className = "budget-status";
  } else if (!overBudget) {
    budgetStatus.textContent = `Mỗi bạn còn ${money(state.target - perPerson)} trong ngân sách`;
    statusBox.className = "budget-status within";
  } else {
    budgetStatus.textContent = `Mỗi bạn vượt ${money(perPerson - state.target)} — cân nhắc đổi kèo`;
    statusBox.className = "budget-status over";
  }

  document.querySelector("#planned-list").innerHTML = chosen.length
    ? chosen
        .map(
          (place) => `
    <div class="planned-item">
      <div class="planned-thumb" style="background-image:url('${place.photo}')"></div>
      <div class="planned-detail"><b>${escapeHtml(place.name)}</b><small>${money(place.price)} × ${state.people} người</small></div>
      <button class="remove-item" data-remove="${escapeHtml(place.id)}" type="button" aria-label="Xóa ${escapeHtml(place.name)} khỏi dự toán">×</button>
    </div>`
        )
        .join("")
    : `<p class="empty-plan"><span>♧</span>Chưa có địa điểm nào.<br/>Chọn quán bạn thích để lên kèo!</p>`;

  document.querySelector("#clear-plan").disabled = chosen.length === 0;
  document.querySelector("#clear-plan").style.opacity = chosen.length ? "1" : ".5";
  document.querySelector("#browse-places").style.display = chosen.length ? "none" : "block";
}

function updateView() {
  saveState();
  renderPlaces();
  renderPlanner();
  scheduleRemotePlanSync();
}

function scheduleRemotePlanSync() {
  if (!apiClient.isAuthenticated) return;
  clearTimeout(remotePlanSyncTimer);
  remotePlanSyncTimer = setTimeout(async () => {
    const campusId = document.querySelector("#campus-select").value;
    if (!campusId) {
      showToast("Chọn trường có mã backend để đồng bộ kèo.");
      return;
    }

    const allKnown = new Map(
      [...places, ...fallbackPlaces, ...savedPlanPlaces].map((place) => [String(place.id), place])
    );
    const items = [...state.selected]
      .filter((id) => activeApiPlaceIds.has(String(id)))
      .map((id) => {
        const place = allKnown.get(String(id));
        return place ? { placeId: String(id), estimatedPricePerPerson: place.price } : null;
      })
      .filter(Boolean);

    try {
      const payload = {
        campusId,
        title: "Kèo đi chơi",
        peopleCount: state.people,
        targetBudgetPerPerson: state.target,
        transportCostPerPerson: state.transportPerPerson,
        items,
      };
      const response = apiClient.planId
        ? await apiClient.updatePlan(apiClient.planId, payload)
        : await apiClient.createPlan(payload);
      apiClient.planId = response.data.id;
      if (items.length !== state.selected.size) {
        showToast("Đã đồng bộ kèo; địa điểm ngoài dữ liệu backend chỉ lưu trên thiết bị.");
      }
    } catch (error) {
      showToast(error.message || "Không thể đồng bộ dự toán");
    }
  }, 350);
}

async function restoreAccountData() {
  const [favorites, plansResponse] = await Promise.all([
    apiClient.listFavorites(),
    apiClient.listPlans(),
  ]);
  state.favorites = new Set(favorites.map((favorite) => String(favorite.placeId)));
  const plan = plansResponse.data?.[0] || null;
  if (plan) {
    apiClient.planId = plan.id;
    state.people = Number(plan.peopleCount) || 2;
    state.target = Number(plan.targetBudgetPerPerson) || 150000;
    state.transportPerPerson = Number(plan.transportCostPerPerson) || 0;
    state.selected = new Set(plan.items.map((item) => String(item.placeId)));
    savedPlanPlaces = plan.items.map((item) => ({
      id: String(item.placeId),
      name: item.placeName,
      category: item.category,
      address: item.address,
      price: Number(item.estimatedPricePerPerson) || Number(item.avgPrice) || 0,
      distance: 0,
      rating: 0,
      reviews: 0,
      open: true,
      hours: "Giờ mở cửa chưa cập nhật",
      tags: [],
      photo: CATEGORY_PHOTOS[categoryFromApi(item.category)]?.[0] || "",
      menu: [],
      _source: "api",
    }));
    for (const place of savedPlanPlaces) activeApiPlaceIds.add(String(place.id));
  } else {
    apiClient.planId = null;
    state.selected.clear();
    savedPlanPlaces = [];
    state.people = 2;
    state.target = 150000;
    state.transportPerPerson = 12000;
  }
  renderPlaces();
  renderPlanner();
}

function categoryFromApi(category) {
  return ({
    food: "Ăn uống",
    cafe: "Cà phê",
    snack: "Ăn vặt",
    recreation: "Vui chơi",
    entertainment: "Giải trí",
  })[category] || category;
}

function updateAccountUI(user) {
  const button = document.querySelector("#account-button");
  const form = document.querySelector("#auth-form");
  const loggedIn = Boolean(user);
  button.textContent = loggedIn ? `Hi, ${user.displayName || user.email.split("@")[0]}` : "Đăng nhập";
  button.setAttribute("aria-label", loggedIn ? `Tài khoản ${user.displayName || user.email}` : "Đăng nhập");
  button.title = loggedIn ? user.email : "Đăng nhập";
  document.querySelector("#auth-title").textContent = loggedIn
    ? `Xin chào, ${user.displayName || user.email}`
    : authMode === "login" ? "Chào mừng bạn trở lại" : "Tạo tài khoản UniGo";
  document.querySelector("#auth-description").textContent = loggedIn
    ? `Đang đồng bộ bằng ${user.email}`
    : "Đăng nhập để đồng bộ quán yêu thích và kèo đi chơi.";
  document.querySelector("#auth-submit").textContent = authMode === "login" ? "Đăng nhập" : "Tạo tài khoản";
  document.querySelector("#auth-mode-toggle").hidden = loggedIn;
  document.querySelector("#auth-logout").hidden = !loggedIn;
  const nameInput = form.elements.displayName;
  nameInput.closest("label").hidden = loggedIn || authMode === "login";
  form.hidden = loggedIn;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

let suggestedCombos = [];

function renderCombos(combos, offline = false) {
  suggestedCombos = combos;
  const container = document.querySelector("#combo-results");
  if (!combos.length) {
    container.innerHTML = `<p class="combo-empty">Chưa tìm được combo vừa ngân sách. Hãy tăng mức dự toán nhé.</p>`;
    container.hidden = false;
    return;
  }
  container.innerHTML = `${offline ? `<p class="combo-offline">Gợi ý nhanh từ dữ liệu đang có trên thiết bị.</p>` : ""}
    ${combos.map((combo, index) => `
      <article class="combo-card">
        <div class="combo-card-heading"><b>${escapeHtml(combo.title || `Combo ${index + 1}`)}</b><span>★ ${escapeHtml(combo.rating || "—")}</span></div>
        <div class="combo-place-names">${combo.places.map((place) => escapeHtml(place.name)).join(" + ")}</div>
        <div class="combo-price">~${money(combo.estimatedTotalPerPerson)} <span>/ người</span></div>
        <button type="button" class="combo-add" data-combo-index="${index}">Thêm cả kèo này</button>
      </article>`).join("")}`;
  container.hidden = false;
}

function createOfflineCombos() {
  const budget = state.target;
  const candidates = places.filter((place) => place.price + 12000 <= budget);
  const mains = candidates.filter((place) => ["Ăn uống", "Ăn vặt"].includes(place.category));
  const sides = candidates.filter((place) => ["Cà phê", "Vui chơi", "Giải trí"].includes(place.category));
  const combos = [];
  for (const main of mains) {
    if (combos.length >= 5) break;
    const side = sides.find((place) => place.id !== main.id && main.price + place.price + 12000 <= budget);
    const chosen = side ? [main, side] : [main];
    combos.push({
      title: side ? "Kèo ăn uống & đi chơi" : "Kèo vừa ví",
      places: chosen,
      estimatedTotalPerPerson: chosen.reduce((sum, place) => sum + place.price, 12000),
      rating: chosen.reduce((sum, place) => sum + place.rating, 0) / chosen.length,
    });
  }
  return combos;
}

async function suggestCombos() {
  const button = document.querySelector("#suggest-combo");
  const campusId = document.querySelector("#campus-select").value;
  button.disabled = true;
  button.textContent = "Đang tính combo…";
  try {
    const response = await apiClient.getCombos({
      campusId,
      people: state.people,
      budgetPerPerson: state.target,
    });
    renderCombos(response.data || []);
  } catch (error) {
    if (error.backendUnavailable) {
      renderCombos(createOfflineCombos(), true);
    } else {
      showToast(error.message || "Không thể lấy gợi ý combo");
    }
  } finally {
    button.disabled = false;
    button.textContent = "✦ Gợi ý combo vừa ví";
  }
}

let wasAuthenticated = false;
apiClient.onAuthChange((user) => {
  const justLoggedOut = wasAuthenticated && !user;
  wasAuthenticated = Boolean(user);
  updateAccountUI(user);
  if (user) {
    restoreAccountData().then(() => showToast("Đã đồng bộ tài khoản UniGo")).catch((error) => {
      showToast(error.message || "Không thể tải dữ liệu tài khoản");
    });
  } else if (justLoggedOut) {
    const guest = apiClient.getGuestState(STORAGE_KEY);
    state.people = Number(guest.people) || 2;
    state.target = Number(guest.target) || 150000;
    state.transportPerPerson = 12000;
    state.selected = new Set(Array.isArray(guest.selected) ? guest.selected.map(String) : []);
    state.favorites = new Set(Array.isArray(guest.favorites) ? guest.favorites.map(String) : []);
    savedPlanPlaces = [];
    activeApiPlaceIds.clear();
    apiClient.planId = null;
    updateView();
  }
});

function updateCategoryTabs() {
  document.querySelectorAll(".category-tab").forEach((tab) => {
    const isActive = tab.dataset.category === state.category;
    tab.classList.toggle("active", isActive);
    if (tab.hasAttribute("aria-haspopup")) {
      tab.setAttribute("aria-expanded", String(isActive && !document.querySelector("#category-popover").hidden));
    }
  });
  document.querySelectorAll(".subcategory-chip").forEach((chip) => {
    chip.classList.toggle("selected", chip.dataset.subcategory === state.subcategory);
    chip.setAttribute("aria-pressed", String(chip.dataset.subcategory === state.subcategory));
  });
}

function closeCategoryPopover() {
  const popover = document.querySelector("#category-popover");
  popover.hidden = true;
  popoverOpenedByHover = false;
  clickedPopoverCategory = "";
  document.querySelectorAll(".category-tab[aria-haspopup]").forEach((tab) => tab.setAttribute("aria-expanded", "false"));
  clearTimeout(closeCategoryPopover.timer);
}

function openCategoryPopover(category, openedByHover = false) {
  const popover = document.querySelector("#category-popover");
  const options = subcategoryOptions[category];
  if (!options) return closeCategoryPopover();
  const tab = document.querySelector(`.category-tab[data-category="${category}"]`);
  const nav = document.querySelector(".category-nav");
  const navRect = nav.getBoundingClientRect();
  const tabRect = tab.getBoundingClientRect();
  const panelWidth = Math.min(336, nav.clientWidth - 16);
  const left = Math.max(8, Math.min(nav.clientWidth - panelWidth - 8, tabRect.left - navRect.left));
  popover.style.setProperty("--popover-left", `${left}px`);
  popover.style.width = `${panelWidth}px`;
  document.querySelector("#popover-title").textContent =
    category === "Ăn uống" ? "Ăn gì hôm nay?" : "Cà phê & góc học";
  document.querySelector("#subcategory-list").innerHTML = `
    <button class="subcategory-chip ${state.subcategory ? "" : "selected"}" type="button" data-subcategory="">Tất cả ${category.toLocaleLowerCase("vi")}</button>
    ${options
      .map(
        (option, index) =>
          `<button class="subcategory-chip ${state.subcategory === option ? "selected" : ""}" type="button" data-subcategory="${option}" aria-pressed="${state.subcategory === option}"><span aria-hidden="true">${category === "Ăn uống" ? ["♨", "◉", "♧"][index] : ["◌", "✳", "▤"][index]}</span>${option}</button>`
      )
      .join("")}`;
  popover.hidden = false;
  popoverOpenedByHover = openedByHover;
  document.querySelectorAll(".category-tab[aria-haspopup]").forEach((item) => item.setAttribute("aria-expanded", String(item === tab)));
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove("show"), 2400);
}

async function openDetails(id) {
  let place =
    places.find((item) => String(item.id) === String(id)) ||
    fallbackPlaces.find((item) => String(item.id) === String(id));
  if (!place) return;
  if (place._source === "api") {
    try {
      place = await apiClient.getPlace(place.id);
    } catch (error) {
      if (!error.backendUnavailable) showToast(error.message || "Không thể tải chi tiết địa điểm");
    }
  }
  const modal = document.querySelector("#modal-backdrop");
  const alreadyAdded = state.selected.has(String(place.id));
  const campus = CAMPUSES[state.campusIndex] || CAMPUSES[0];
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name + " " + place.address)}`;

  document.querySelector("#modal-content").innerHTML = `
    <div class="modal-photo" style="background-image:url('${place.photo}')"></div>
    <div class="modal-body">
      <div class="modal-category">${escapeHtml(place.category)} · ${formatDistance(place.distance)} từ cổng trường</div>
      <div class="modal-title-row"><h2 id="modal-title">${escapeHtml(place.name)}</h2><span class="modal-rating">★ ${escapeHtml(place.rating)} <span style="color:#9a9f96;font-weight:400">(${escapeHtml(place.reviews)})</span></span></div>
      <p class="modal-summary">${escapeHtml(place.address)}</p>
      <div class="modal-facts">
        <div class="modal-fact">Trạng thái<b style="color:${place.open ? "#4a8a50" : "#ca745c"}">${place.open ? "● Đang mở cửa" : "● Đóng cửa"}</b></div>
        <div class="modal-fact">Giờ hoạt động<b>${escapeHtml(place.hours)}</b></div>
      </div>
      <h3>Chi phí dự kiến <span style="color:#92978e;font-weight:500;font-size:10px">(tham khảo)</span></h3>
      ${(place.menu || []).map(([name, price]) => `<div class="menu-row"><span>${escapeHtml(name)}</span><b>${escapeHtml(price)}</b></div>`).join("")}
      <h3>Vị trí trên bản đồ</h3>
      <div id="leaflet-map" style="height:185px;border-radius:8px;overflow:hidden;border:1px solid #e5eadf;margin-top:8px"></div>
      <div class="modal-actions">
        <a href="${mapsUrl}" target="_blank" rel="noopener" style="flex:1;text-align:center;text-decoration:none;padding:11px;border:1px solid #e5e9e1;border-radius:7px;background:#fff;color:#306d43;font-size:10px;font-weight:700">Chỉ đường Google Maps ↗</a>
        <button class="modal-add" type="button" data-modal-add="${escapeHtml(place.id)}">${alreadyAdded ? "✓ Đã có trong dự toán" : "+ Thêm vào dự toán"}</button>
      </div>
    </div>`;

  modal.hidden = false;
  document.body.style.overflow = "hidden";
  document.querySelector("#modal-close").focus();

  // Xóa instance Leaflet cũ trước khi khởi tạo map mới
  if (leafletMapInstance) {
    leafletMapInstance.remove();
    leafletMapInstance = null;
  }

  // Vẽ bản đồ thật miễn phí bằng Leaflet
  if (window.L && place.lat && place.lng) {
    leafletMapInstance = L.map("leaflet-map").setView([place.lat, place.lng], 15);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
    }).addTo(leafletMapInstance);
    const popup = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = place.name;
    popup.append(title, document.createElement("br"), document.createTextNode(place.address));
    L.marker([place.lat, place.lng]).addTo(leafletMapInstance).bindPopup(popup).openPopup();
    L.circleMarker([campus.lat, campus.lng], { radius: 6, color: "#e87950" })
      .addTo(leafletMapInstance)
      .bindPopup(`Cổng ${campus.name}`);
  }
}

function closeDetails() {
  if (leafletMapInstance) {
    leafletMapInstance.remove();
    leafletMapInstance = null;
  }
  document.querySelector("#modal-backdrop").hidden = true;
  document.body.style.overflow = "";
}

// --- Events ---
document.querySelector("#category-list").addEventListener("click", (event) => {
  const tab = event.target.closest("[data-category]");
  if (!tab) return;
  const category = tab.dataset.category;
  const isPopoverCategory = Object.prototype.hasOwnProperty.call(subcategoryOptions, category);
  const isOpenForCategory =
    !document.querySelector("#category-popover").hidden && tab.getAttribute("aria-expanded") === "true";
  const shouldClose = isPopoverCategory && isOpenForCategory && clickedPopoverCategory === category;
  if (state.category !== category) state.subcategory = "";
  state.category = category;
  if (!isPopoverCategory || shouldClose) closeCategoryPopover();
  else {
    openCategoryPopover(category);
    clickedPopoverCategory = category;
  }
  updateCategoryTabs();
  fetchFreePlacesAroundCampus(state.campusIndex);
});

document.querySelector("#category-list").addEventListener("pointerover", (event) => {
  if (event.pointerType === "touch") return;
  const tab = event.target.closest(".category-tab[aria-haspopup]");
  if (!tab || tab.getAttribute("aria-expanded") === "true") return;
  clearTimeout(closeCategoryPopover.timer);
  openCategoryPopover(tab.dataset.category, true);
});
document.querySelector(".category-nav").addEventListener("pointerleave", (event) => {
  if (event.pointerType === "touch") return;
  closeCategoryPopover.timer = setTimeout(closeCategoryPopover, 180);
});
document.querySelector("#category-popover").addEventListener("pointerenter", () =>
  clearTimeout(closeCategoryPopover.timer)
);
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest(".category-nav")) closeCategoryPopover();
});
document.querySelector("#category-popover").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-subcategory]");
  if (!chip) return;
  state.subcategory = chip.dataset.subcategory;
  const openTab = document.querySelector(".category-tab[aria-expanded='true']");
  if (openTab) state.category = openTab.dataset.category;
  updateCategoryTabs();
  fetchFreePlacesAroundCampus(state.campusIndex);
});
window.addEventListener("resize", () => {
  const openTab = document.querySelector(".category-tab[aria-expanded='true']");
  if (openTab) openCategoryPopover(openTab.dataset.category, popoverOpenedByHover);
});
document.querySelector(".popover-close").addEventListener("click", closeCategoryPopover);

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    const searchInput = document.querySelector("#search-input");
    document.querySelector(".search-box").classList.add("mobile-open");
    searchInput.focus();
    searchInput.select();
    return;
  }
  if (event.key === "Escape" && !document.querySelector("#category-popover").hidden) {
    closeCategoryPopover();
    document.querySelector(`.category-tab[data-category="${state.category}"]`)?.focus();
  }
  if (event.key === "Escape" && !document.querySelector("#modal-backdrop").hidden) closeDetails();
  if (event.key === "Escape" && !document.querySelector("#auth-backdrop").hidden) {
    document.querySelector("#auth-backdrop").hidden = true;
    document.body.style.overflow = "";
  }
});

document.querySelector(".filters").addEventListener("click", (event) => {
  const pill = event.target.closest(".filter-pill");
  if (!pill) return;
  const group = pill.closest("[data-filter]");
  const filter = group.dataset.filter;
  const value = pill.dataset.value;
  if (filter === "distance") {
    state.distance = value;
    group.querySelectorAll(".filter-pill").forEach((item) => item.classList.toggle("selected", item === pill));
  } else {
    state.budget = state.budget === value ? "" : value;
    group
      .querySelectorAll(".filter-pill")
      .forEach((item) => item.classList.toggle("selected", item === pill && state.budget !== ""));
  }
  fetchFreePlacesAroundCampus(state.campusIndex);
});

// Debounce 650ms khi tìm kiếm để tuân thủ giới hạn 1 req/s của Nominatim
document.querySelector("#search-input").addEventListener("input", (event) => {
  state.search = event.target.value;
  clearTimeout(nominatimSearchTimer);
  renderPlaces(); // Lọc nhanh trên danh sách hiện có trước
  nominatimSearchTimer = setTimeout(() => {
    if (state.search.trim().length >= 2 || state.search.trim() === "") {
      fetchFreePlacesAroundCampus(state.campusIndex);
    }
  }, 650);
});

document.querySelector("#sort-select").addEventListener("change", (event) => {
  state.sort = event.target.value;
  fetchFreePlacesAroundCampus(state.campusIndex);
});
document.querySelector("#people-minus").addEventListener("click", () => {
  state.people = Math.max(1, state.people - 1);
  updateView();
});
document.querySelector("#people-plus").addEventListener("click", () => {
  state.people = Math.min(20, state.people + 1);
  updateView();
});
document.querySelector("#budget-slider").addEventListener("input", (event) => {
  state.target = Number(event.target.value);
  saveState();
  renderPlanner();
  scheduleRemotePlanSync();
});
document.querySelector("#clear-plan").addEventListener("click", () => {
  if (!state.selected.size) return;
  state.selected.clear();
  updateView();
  showToast("Đã xóa toàn bộ dự toán");
});
document.querySelector("#browse-places").addEventListener("click", () => {
  document.querySelector("#places-grid").scrollIntoView({ behavior: "smooth", block: "start" });
});
document.querySelector("#budget-focus").addEventListener("click", () => {
  planner.scrollIntoView({ behavior: "smooth", block: "center" });
  planner.classList.add("planner-highlight");
  setTimeout(() => planner.classList.remove("planner-highlight"), 1000);
});
document.querySelector("#map-link").addEventListener("click", () => {
  const firstPlace = visiblePlaces()[0];
  if (firstPlace) openDetails(firstPlace.id);
  else showToast("Hãy chọn địa điểm để xem vị trí nhé");
});
document.querySelector("#reset-filters").addEventListener("click", () => {
  state.category = "Tất cả";
  state.subcategory = "";
  state.distance = "all";
  state.budget = "";
  state.search = "";
  document.querySelector("#search-input").value = "";
  closeCategoryPopover();
  updateCategoryTabs();
  document
    .querySelectorAll(".filter-pill")
    .forEach((pill) => pill.classList.toggle("selected", pill.dataset.value === "all"));
  fetchFreePlacesAroundCampus(state.campusIndex);
});
document.querySelector("#load-more").addEventListener("click", () =>
  showToast(`Đang hiển thị tất cả ${places.length} địa điểm tìm được ✦`)
);

grid.addEventListener("click", (event) => {
  const favorite = event.target.closest("[data-favorite]");
  if (favorite) {
    const id = String(favorite.dataset.favorite);
    const wasFavorite = state.favorites.has(id);
    if (wasFavorite) state.favorites.delete(id);
    else state.favorites.add(id);
    saveState();
    renderPlaces();
    if (apiClient.isAuthenticated) {
      apiClient.setFavorite(id, !wasFavorite).then(() => {
        showToast(!wasFavorite ? "Đã đồng bộ địa điểm yêu thích ♥" : "Đã bỏ lưu địa điểm");
      }).catch((error) => {
        if (wasFavorite) state.favorites.add(id);
        else state.favorites.delete(id);
        renderPlaces();
        showToast(error.message || "Không thể đồng bộ địa điểm yêu thích");
      });
    } else {
      showToast(state.favorites.has(id) ? "Đã lưu địa điểm yêu thích ♥" : "Đã bỏ lưu địa điểm");
    }
    return;
  }
  const addButton = event.target.closest("[data-add]");
  if (addButton) {
    const id = String(addButton.dataset.add);
    if (state.selected.has(id)) {
      state.selected.delete(id);
      showToast("Đã bỏ địa điểm khỏi dự toán");
    } else {
      state.selected.add(id);
      showToast("Đã thêm vào dự toán buổi đi ✦");
    }
    updateView();
    return;
  }
  const detail = event.target.closest("[data-detail]");
  const card = event.target.closest("[data-place-id]");
  if (detail || card) openDetails((detail || card).dataset.detail || card.dataset.placeId);
});

grid.addEventListener("keydown", (event) => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches(".place-card")) {
    event.preventDefault();
    openDetails(event.target.dataset.placeId);
  }
});
document.querySelector("#planned-list").addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove]");
  if (!remove) return;
  state.selected.delete(String(remove.dataset.remove));
  updateView();
});
document.querySelector("#modal-content").addEventListener("click", (event) => {
  if (event.target.closest("[data-close-modal]")) {
    closeDetails();
    return;
  }
  const add = event.target.closest("[data-modal-add]");
  if (!add) return;
  const id = String(add.dataset.modalAdd);
  if (state.selected.has(id)) {
    closeDetails();
    planner.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  state.selected.add(id);
  updateView();
  closeDetails();
  showToast("Đã thêm vào dự toán buổi đi ✦");
});
document.querySelector("#modal-close").addEventListener("click", closeDetails);
document.querySelector("#modal-backdrop").addEventListener("click", (event) => {
  if (event.target.id === "modal-backdrop") closeDetails();
});
document.querySelector("#account-button").addEventListener("click", () => {
  updateAccountUI(apiClient.user);
  document.querySelector("#auth-backdrop").hidden = false;
  document.body.style.overflow = "hidden";
  if (!apiClient.isAuthenticated) document.querySelector("#auth-form").elements.email.focus();
});
document.querySelector("#auth-close").addEventListener("click", () => {
  document.querySelector("#auth-backdrop").hidden = true;
  document.body.style.overflow = "";
});
document.querySelector("#auth-backdrop").addEventListener("click", (event) => {
  if (event.target.id === "auth-backdrop") {
    event.currentTarget.hidden = true;
    document.body.style.overflow = "";
  }
});
document.querySelector("#auth-mode-toggle").addEventListener("click", () => {
  authMode = authMode === "login" ? "register" : "login";
  const form = document.querySelector("#auth-form");
  form.reset();
  form.elements.displayName.required = authMode === "register";
  form.elements.password.autocomplete = authMode === "register" ? "new-password" : "current-password";
  document.querySelector("#auth-mode-toggle").textContent = authMode === "login"
    ? "Chưa có tài khoản? Đăng ký"
    : "Đã có tài khoản? Đăng nhập";
  updateAccountUI(null);
});
document.querySelector("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = document.querySelector("#auth-submit");
  submit.disabled = true;
  try {
    const credentials = {
      displayName: form.elements.displayName.value.trim(),
      email: form.elements.email.value.trim(),
      password: form.elements.password.value,
    };
    if (authMode === "register") await apiClient.register(credentials);
    else await apiClient.login(credentials);
    document.querySelector("#auth-backdrop").hidden = true;
    document.body.style.overflow = "";
    showToast("Đăng nhập thành công, đang đồng bộ dữ liệu.");
  } catch (error) {
    showToast(error.message || "Không thể đăng nhập UniGo");
  } finally {
    submit.disabled = false;
  }
});
document.querySelector("#auth-logout").addEventListener("click", async () => {
  try {
    await apiClient.logout();
    document.querySelector("#auth-backdrop").hidden = true;
    document.body.style.overflow = "";
    showToast("Đã đăng xuất. Dữ liệu guest vẫn được giữ trên thiết bị.");
  } catch (error) {
    showToast(error.message || "Không thể đăng xuất");
  }
});
document.querySelector("#suggest-combo").addEventListener("click", suggestCombos);
document.querySelector("#combo-results").addEventListener("click", (event) => {
  const button = event.target.closest("[data-combo-index]");
  if (!button) return;
  const combo = suggestedCombos[Number(button.dataset.comboIndex)];
  if (!combo) return;
  for (const place of combo.places) {
    state.selected.add(String(place.id));
    if (place._source === "api") activeApiPlaceIds.add(String(place.id));
  }
  updateView();
  showToast("Đã thêm combo vào dự toán buổi đi ✦");
});
document.querySelector("#mobile-search").addEventListener("click", () => {
  const search = document.querySelector(".search-box");
  search.classList.toggle("mobile-open");
  if (search.classList.contains("mobile-open")) document.querySelector("#search-input").focus();
});
document.querySelector("#campus-select").addEventListener("change", (event) => {
  state.campusIndex = event.target.selectedIndex;
  const campus = CAMPUSES[state.campusIndex] || CAMPUSES[0];
  document.querySelector(".eyebrow").innerHTML =
    `<span class="live-dot"></span> GỢI Ý QUANH TRƯỜNG <span class="eyebrow-divider">/</span> ${campus.short}`;
  fetchFreePlacesAroundCampus(state.campusIndex);
});

// Khởi chạy: render giao diện + tự động quét quán quanh trường mặc định
document.querySelector("#auth-form").elements.displayName.required = false;
updateAccountUI(null);
renderPlanner();
configureCampuses()
  .catch((error) => {
    if (!error.backendUnavailable) showToast(error.message || "Không thể tải danh sách trường");
  })
  .finally(() => fetchFreePlacesAroundCampus(state.campusIndex));
apiClient.initializeAuth().catch((error) => {
  showToast(error.message || "Không thể khôi phục phiên UniGo");
});
