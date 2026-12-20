(function attachUniGoApp(root) {
  const STORAGE_KEY = "unigo_state_v2";
  const LEGACY_STORAGE_KEY = "unigo_state_v1";
  const DEFAULT_CAMPUS_SLUG = "utt-demo";
  const DEFAULT_PEOPLE = 2;
  const DEFAULT_TARGET = 150000;
  const DEFAULT_TRANSPORT = 12000;
  const SYNC_DEBOUNCE_MS = 350;

  const CAMPUS_METADATA = [
    {
      slug: "utt-demo",
      name: "Đại học Công nghệ Giao thông Vận tải (UTT)",
      short: "UTT · THANH LIỆT, HÀ NỘI",
      navLabel: "UTT",
      aliases: ["utt", "utt-demo", "giao thong van tai", "cong nghe giao thong van tai"],
    },
    {
      slug: "hust",
      name: "Đại học Bách khoa Hà Nội",
      short: "BÁCH KHOA · HAI BÀ TRƯNG",
      navLabel: "Bách khoa",
      aliases: ["hust", "bach-khoa", "bach khoa"],
    },
    {
      slug: "neu",
      name: "Đại học Kinh tế Quốc dân (NEU)",
      short: "NEU · HAI BÀ TRƯNG",
      navLabel: "NEU",
      aliases: ["neu", "kinh te quoc dan"],
    },
    {
      slug: "thuong-mai",
      name: "Đại học Thương mại",
      short: "TMU · CẦU GIẤY",
      navLabel: "Thương mại",
      aliases: ["thuong-mai", "tmu", "thuong mai"],
    },
  ];

  const SUBCATEGORY_OPTIONS = {
    "Ăn uống": ["Cơm sinh viên", "Bún / phở", "Lẩu / nướng"],
    "Cà phê": ["Trà sữa", "Matcha", "Học nhóm"],
  };

  const CATEGORY_API_MAP = {
    "Ăn uống": "food",
    "Cà phê": "cafe",
    "Ăn vặt": "snack",
    "Vui chơi": "recreation",
    "Giải trí": "entertainment",
  };

  const API_CATEGORY_MAP = {
    food: "Ăn uống",
    cafe: "Cà phê",
    snack: "Ăn vặt",
    recreation: "Vui chơi",
    entertainment: "Giải trí",
  };

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function parseNullableNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    const num = Number(value);
    return Number.isFinite(num) ? num : null;
  }

  function parseNullableText(value) {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  }

  function categoryFromApi(category) {
    return API_CATEGORY_MAP[category] || category || "Ăn uống";
  }

  function isApprovedPlace(place) {
    if (!place || typeof place !== "object") return false;
    const status = parseNullableText(place.moderationStatus ?? place.moderation_status);
    return status === null || status === "approved";
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function sanitizeImageUrl(url) {
    const text = parseNullableText(url);
    if (!text) return null;
    if (/^(https?:\/\/|\/)/i.test(text)) {
      return text.replace(/["'()\\\r\n]/g, (ch) => encodeURIComponent(ch));
    }
    return null;
  }

  function createIllustrativePlaceholderSvg(category) {
    const palettes = {
      "Ăn uống": {
        bg: "#eef5ea",
        accent: "#2f7042",
        glyph: '<path d="M192 84v14m-4-14v8a4 4 0 0 0 8 0v-8m-4 14v12m14-26v26m0-26c4 0 6 3 6 9s-2 9-6 9" fill="none" stroke="#2f7042" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
      },
      "Cà phê": {
        bg: "#f6f0e8",
        accent: "#7c5636",
        glyph: '<path d="M188 92h18v9a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7v-9Zm18 2h3a4 4 0 0 1 0 8h-3" fill="none" stroke="#7c5636" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
      },
      "Ăn vặt": {
        bg: "#fdf3e7",
        accent: "#c76c34",
        glyph: '<path d="M187 98c0-6 5.8-10 13-10s13 4 13 10h-26Zm-1 5h28m-25 0v3a4 4 0 0 0 4 4h14a4 4 0 0 0 4-4v-3" fill="none" stroke="#c76c34" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
      },
      "Vui chơi": {
        bg: "#edf2f7",
        accent: "#39618a",
        glyph: '<circle cx="200" cy="96" r="13" fill="none" stroke="#39618a" stroke-width="2.4"/><path d="m194 90 12 12m0-12-12 12" stroke="#39618a" stroke-width="2.4" stroke-linecap="round"/>',
      },
      "Giải trí": {
        bg: "#f3eef7",
        accent: "#6d4b8c",
        glyph: '<rect x="187" y="86" width="26" height="20" rx="4" fill="none" stroke="#6d4b8c" stroke-width="2.4"/><path d="M201 86v20" stroke="#6d4b8c" stroke-width="2" stroke-dasharray="3 3"/>',
      },
    };
    const theme = palettes[category] || palettes["Ăn uống"];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220"><rect width="400" height="220" fill="${theme.bg}"/><circle cx="200" cy="96" r="34" fill="#ffffff" opacity="0.92"/>${theme.glyph}<text x="200" y="156" text-anchor="middle" font-size="14" font-weight="600" fill="${theme.accent}" font-family="sans-serif">Ảnh minh họa · UniGo</text></svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  const ILLUSTRATIVE_DISH_PHOTOS = {
    noodle: [
      "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1551218808-94e220e084d2?auto=format&fit=crop&w=720&q=80",
    ],
    rice: [
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=720&q=80",
    ],
    grill: [
      "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=720&q=80",
    ],
    matcha: [
      "https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=720&q=80",
    ],
    coffee: [
      "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=720&q=80",
    ],
    bread: [
      "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=720&q=80",
    ],
    snack: [
      "https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=720&q=80",
    ],
    drink: [
      "https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=720&q=80",
    ],
    dessert: [
      "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=720&q=80",
    ],
    billiards: [
      "https://images.unsplash.com/photo-1609710228159-0fa9bd7c0827?auto=format&fit=crop&w=720&q=80",
    ],
    sports: [
      "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=720&q=80",
      "https://images.unsplash.com/photo-1545232979-8bf68ee9b1af?auto=format&fit=crop&w=720&q=80",
    ],
    cinema: [
      "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=720&q=80",
    ],
    karaoke: [
      "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=720&q=80",
    ],
    gaming: [
      "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=720&q=80",
    ],
  };

  function hashPlaceSeed(place) {
    const key = String(place?.slug || place?.name || place?.id || "0");
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) {
      hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    }
    return hash;
  }

  function resolveIllustrativePhoto(place) {
    const haystack = [
      place?.name || "",
      place?.category || "",
      ...(Array.isArray(place?.tags) ? place.tags : []),
    ]
      .join(" ")
      .toLocaleLowerCase("vi");

    let pool = ILLUSTRATIVE_DISH_PHOTOS.rice;
    if (/rạp|phim|cineplex|beta/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.cinema;
    else if (/karaoke|hát/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.karaoke;
    else if (/game|arcade|console/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.gaming;
    else if (/bi-a|billiards|bowling/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.billiards;
    else if (/cầu lông|bóng rổ|leo núi|vận động|sân /.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.sports;
    else if (/matcha/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.matcha;
    else if (/trà chanh|trà sữa|nước|sữa chua/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.drink;
    else if (/chè|bánh ngọt|mousse|tart|tráng miệng/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.dessert;
    else if (/bánh mì|bánh cuốn|bò né|brunch/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.bread;
    else if (/lẩu|nướng|bún chả|sườn/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.grill;
    else if (/mì |phở|bún|tokbokki/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.noodle;
    else if (/cơm|xôi/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.rice;
    else if (/cà phê|coffee|roastery|bạc xỉu/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.coffee;
    else if (/ốc|nem|bánh gối|ăn vặt|chiên/.test(haystack)) pool = ILLUSTRATIVE_DISH_PHOTOS.snack;
    else if (place?.category === "Cà phê") pool = ILLUSTRATIVE_DISH_PHOTOS.coffee;
    else if (place?.category === "Ăn vặt") pool = ILLUSTRATIVE_DISH_PHOTOS.snack;
    else if (place?.category === "Vui chơi") pool = ILLUSTRATIVE_DISH_PHOTOS.billiards;
    else if (place?.category === "Giải trí") pool = ILLUSTRATIVE_DISH_PHOTOS.cinema;

    return pool[hashPlaceSeed(place) % pool.length];
  }

  function svgIcon(id, cls = "ui-icon") {
    return `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
  }

  const ALLOWED_GOOGLE_MAPS_HOSTS = new Set([
    "maps.google.com",
    "www.google.com",
    "google.com",
    "maps.app.goo.gl",
    "goo.gl",
  ]);

  function validateGoogleMapsUriClient(rawUri) {
    if (typeof rawUri !== "string") return null;
    const trimmed = rawUri.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "https:") return null;
      const host = parsed.hostname.toLowerCase();
      if (ALLOWED_GOOGLE_MAPS_HOSTS.has(host)) return parsed.toString();
      if (/^maps\.google\.[a-z.]{2,}$/i.test(host)) return parsed.toString();
      if (/^(?:www\.)?google\.[a-z.]{2,}$/i.test(host) && parsed.pathname.startsWith("/maps")) {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  function validateHttpsUriClient(rawUri) {
    if (typeof rawUri !== "string") return null;
    const trimmed = rawUri.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" ? parsed.toString() : null;
    } catch {
      return null;
    }
  }

  function formatGoogleOpenNow(openNow) {
    if (openNow === true) return { label: "Đang mở", className: "is-open" };
    if (openNow === false) return { label: "Đang đóng cửa", className: "is-closed" };
    return { label: "Chưa rõ giờ mở", className: "is-unknown" };
  }

  function filterGooglePlacesResults(items, { openOnly = false } = {}) {
    if (!Array.isArray(items)) return [];
    return items.filter((item) => {
      if (!item || typeof item !== "object") return false;
      if (typeof item.googlePlaceId !== "string" || !item.googlePlaceId.trim()) return false;
      if (typeof item.name !== "string" || !item.name.trim()) return false;
      if (item.businessStatus !== "OPERATIONAL") return false;
      if (openOnly && item.openNow !== true) return false;
      return true;
    });
  }

  function money(amount) {
    const safe = isFiniteNumber(amount) ? amount : 0;
    return `${new Intl.NumberFormat("vi-VN").format(Math.round(safe))}đ`;
  }

  function formatPrice(price) {
    if (!isFiniteNumber(price)) return "Chưa cập nhật";
    return `~${money(price)}`;
  }

  function formatDistance(distance) {
    if (!isFiniteNumber(distance)) return "Chưa cập nhật";
    return distance < 1 ? `${Math.round(distance * 1000)} m` : `${Number(distance.toFixed(2))} km`;
  }

  function formatRating(rating) {
    if (!isFiniteNumber(rating)) return "Chưa cập nhật";
    return Number(rating).toFixed(1);
  }

  function formatReviews(reviewsCount) {
    if (!isFiniteNumber(reviewsCount)) return "Chưa cập nhật";
    return `${Math.trunc(reviewsCount)} đánh giá`;
  }

  function formatOpenStatus(open) {
    if (open === true) {
      return {
        label: "Đang mở",
        modalLabel: "● Đang mở cửa",
        className: "open",
        color: "#4a8a50",
      };
    }
    if (open === false) {
      return {
        label: "Đóng cửa",
        modalLabel: "● Đóng cửa",
        className: "closed",
        color: "#ca745c",
      };
    }
    return {
      label: "Chưa cập nhật",
      modalLabel: "Chưa cập nhật",
      className: "unknown",
      color: "#858d82",
    };
  }

  function formatHours(hours) {
    return parseNullableText(hours) || "Chưa cập nhật";
  }

  function formatAddress(address) {
    return parseNullableText(address) || "Chưa cập nhật";
  }

  function formatTimestamp(timestampMs) {
    if (!isFiniteNumber(timestampMs)) return "";
    try {
      return new Intl.DateTimeFormat("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(timestampMs));
    } catch {
      return new Date(timestampMs).toLocaleString();
    }
  }

  function hasValidCoords(entity) {
    if (!entity || typeof entity !== "object") return false;
    const lat = parseNullableNumber(entity.lat ?? entity.latitude);
    const lng = parseNullableNumber(entity.lng ?? entity.longitude);
    if (lat === null || lng === null) return false;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
    return true;
  }

  function buildMapsUrl(place) {
    if (hasValidCoords(place)) {
      const lat = parseNullableNumber(place.lat ?? place.latitude);
      const lng = parseNullableNumber(place.lng ?? place.longitude);
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
    }
    const queryParts = [parseNullableText(place?.name), parseNullableText(place?.address)].filter(Boolean);
    const query = queryParts.join(" ") || "Hà Nội";
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  function budgetMatches(price, filter) {
    if (!filter) return true;
    if (!isFiniteNumber(price)) return false;
    if (filter === "under35") return price < 35000;
    if (filter === "35to70") return price >= 35000 && price <= 70000;
    if (filter === "70to150") return price > 70000 && price <= 150000;
    if (filter === "over150") return price > 150000;
    return true;
  }

  function distanceMatches(distance, filter) {
    if (!filter || filter === "all") return true;
    if (!isFiniteNumber(distance)) return false;
    const limit = Number(filter);
    return Number.isFinite(limit) ? distance <= limit : true;
  }

  function compareNullableAsc(a, b) {
    const aValid = isFiniteNumber(a);
    const bValid = isFiniteNumber(b);
    if (aValid && bValid) return a - b;
    if (aValid) return -1;
    if (bValid) return 1;
    return 0;
  }

  function compareNullableDesc(a, b) {
    const aValid = isFiniteNumber(a);
    const bValid = isFiniteNumber(b);
    if (aValid && bValid) return b - a;
    if (aValid) return -1;
    if (bValid) return 1;
    return 0;
  }

  function comparePlaces(a, b, sort) {
    if (sort === "cheap") {
      return (
        compareNullableAsc(a.price, b.price) ||
        compareNullableAsc(a.distance, b.distance) ||
        String(a.id).localeCompare(String(b.id))
      );
    }
    if (sort === "rating") {
      return (
        compareNullableDesc(a.rating, b.rating) ||
        compareNullableAsc(a.distance, b.distance) ||
        String(a.id).localeCompare(String(b.id))
      );
    }
    return (
      compareNullableAsc(a.distance, b.distance) ||
      String(a.id).localeCompare(String(b.id))
    );
  }

  function filterAndSortPlaces(placeList, criteria) {
    const query = String(criteria.search || "").trim().toLocaleLowerCase("vi");
    return (placeList || [])
      .filter((place) => {
        if (!isApprovedPlace(place)) return false;
        const matchesCategory = !criteria.category || criteria.category === "Tất cả" || place.category === criteria.category;
        const matchesSubcategory = !criteria.subcategory || place.subcategories?.includes(criteria.subcategory);
        const matchesDistance = distanceMatches(place.distance, criteria.distance);
        const matchesBudget = budgetMatches(place.price, criteria.budget);
        const matchesOpen = criteria.sort !== "open" || place.open === true;
        const matchesSearch =
          !query ||
          [place.name, place.category, place.address || "", ...(place.tags || [])]
            .join(" ")
            .toLocaleLowerCase("vi")
            .includes(query);
        return (
          matchesCategory &&
          matchesSubcategory &&
          matchesDistance &&
          matchesBudget &&
          matchesOpen &&
          matchesSearch
        );
      })
      .sort((a, b) => comparePlaces(a, b, criteria.sort || "near"));
  }

  function normalizeCampusText(value) {
    return String(value || "")
      .replace(/[Đđ]/g, (letter) => (letter === "Đ" ? "D" : "d"))
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\bdh\b/g, "dai hoc")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  class CampusDirectory {
    constructor(metadata = CAMPUS_METADATA) {
      this.metadata = metadata.map((item) => ({ ...item }));
      this.bySlug = new Map();
      this.slugById = new Map();
      this.loaded = false;
      this.loadError = null;
      this.resetToMetadata();
    }

    resetToMetadata() {
      this.bySlug.clear();
      this.slugById.clear();
      for (const meta of this.metadata) {
        this.bySlug.set(meta.slug, {
          slug: meta.slug,
          id: null,
          name: meta.name,
          short: meta.short,
          navLabel: meta.navLabel,
          address: null,
          lat: null,
          lng: null,
        });
      }
    }

    matchMetadataSlug(apiCampus) {
      const apiSlug = String(apiCampus?.slug || "").trim().toLowerCase();
      if (apiSlug) {
        const exact = this.metadata.find((meta) => meta.slug === apiSlug);
        if (exact) return exact.slug;
      }
      const normalizedName = normalizeCampusText(apiCampus?.name);
      for (const meta of this.metadata) {
        if (meta.aliases?.some((alias) => apiSlug === alias || normalizedName.includes(alias))) {
          return meta.slug;
        }
      }
      return apiSlug || null;
    }

    applyApiCampuses(apiCampuses) {
      this.resetToMetadata();
      const list = Array.isArray(apiCampuses) ? apiCampuses : [];
      for (const item of list) {
        if (!item || item.id === undefined || item.id === null) continue;
        const id = String(item.id);
        const matchedSlug = this.matchMetadataSlug(item);
        if (!matchedSlug) continue;
        const existing = this.bySlug.get(matchedSlug);
        const lat = parseNullableNumber(item.latitude ?? item.lat);
        const lng = parseNullableNumber(item.longitude ?? item.lng);
        const record = {
          slug: matchedSlug,
          id,
          name: parseNullableText(item.name) || existing?.name || matchedSlug,
          short: existing?.short || (parseNullableText(item.name) || matchedSlug).toUpperCase(),
          navLabel: existing?.navLabel || parseNullableText(item.name) || matchedSlug,
          address: parseNullableText(item.address),
          lat,
          lng,
        };
        this.bySlug.set(matchedSlug, record);
        this.slugById.set(id, matchedSlug);
      }
      this.loaded = this.slugById.size > 0;
      this.loadError = null;
      return this.list();
    }

    markLoadFailed(error) {
      this.resetToMetadata();
      this.loaded = false;
      this.loadError = error || new Error("Không thể tải danh sách trường.");
    }

    getBySlug(slug) {
      return this.bySlug.get(slug) || this.bySlug.get(DEFAULT_CAMPUS_SLUG) || null;
    }

    getIdBySlug(slug) {
      const entry = this.bySlug.get(slug);
      return entry && entry.id !== null ? String(entry.id) : null;
    }

    getSlugById(id) {
      if (id === undefined || id === null) return null;
      return this.slugById.get(String(id)) || null;
    }

    list() {
      return [...this.bySlug.values()];
    }
  }

  function createPlanPlaceSnapshot(place, estimatedPriceOverride = undefined) {
    const price = parseNullableNumber(place.price ?? place.avgPrice);
    const estimatedPrice =
      estimatedPriceOverride !== undefined
        ? parseNullableNumber(estimatedPriceOverride)
        : parseNullableNumber(place.estimatedPricePerPerson ?? price);
    return {
      id: String(place.id),
      campusId: place.campusId !== undefined && place.campusId !== null ? String(place.campusId) : null,
      name: parseNullableText(place.name ?? place.placeName) || `Địa điểm #${place.id}`,
      category: categoryFromApi(place.category),
      address: parseNullableText(place.address),
      photoUrl: parseNullableText(place.photoUrl ?? place.photo),
      price,
      avgPrice: price,
      estimatedPricePerPerson: estimatedPrice,
      distance: parseNullableNumber(place.distance ?? place.distanceKm),
      rating: parseNullableNumber(place.rating),
      reviews: parseNullableNumber(place.reviewsCount ?? place.reviews),
      reviewsCount: parseNullableNumber(place.reviewsCount ?? place.reviews),
      open: typeof place.open === "boolean" ? place.open : (typeof place.isOpen === "boolean" ? place.isOpen : null),
      isOpen: typeof place.open === "boolean" ? place.open : (typeof place.isOpen === "boolean" ? place.isOpen : null),
      hours: parseNullableText(place.openingHours ?? place.hours),
      openingHours: parseNullableText(place.openingHours ?? place.hours),
      lat: parseNullableNumber(place.lat ?? place.latitude),
      lng: parseNullableNumber(place.lng ?? place.longitude),
      sourceType: parseNullableText(place.sourceType ?? place.source_type),
      moderationStatus: parseNullableText(place.moderationStatus ?? place.moderation_status),
      menu: Array.isArray(place.menu) ? place.menu : [],
      _source: place._source || "api",
    };
  }

  function createEmptyCampusPlan(campusSlug) {
    return {
      campusSlug,
      planId: null,
      title: "Kèo đi chơi",
      people: DEFAULT_PEOPLE,
      target: DEFAULT_TARGET,
      transportPerPerson: DEFAULT_TRANSPORT,
      selectedIds: [],
      selectedPlacesById: new Map(),
      dirty: false,
      syncError: null,
      explicitClear: false,
      serverItemCount: 0,
    };
  }

  class PlannerStore {
    constructor() {
      this.plansByCampus = new Map();
    }

    getPlan(campusSlug) {
      const slug = campusSlug || DEFAULT_CAMPUS_SLUG;
      if (!this.plansByCampus.has(slug)) {
        this.plansByCampus.set(slug, createEmptyCampusPlan(slug));
      }
      return this.plansByCampus.get(slug);
    }

    resetAll() {
      this.plansByCampus.clear();
    }

    addPlace(campusSlug, place) {
      if (!place || !isApprovedPlace(place)) return false;
      const plan = this.getPlan(campusSlug);
      const id = String(place.id);
      const existing = plan.selectedPlacesById.get(id);
      const snapshot = createPlanPlaceSnapshot(
        place,
        existing ? existing.estimatedPricePerPerson : undefined,
      );
      plan.selectedPlacesById.set(id, snapshot);
      if (!plan.selectedIds.includes(id)) {
        plan.selectedIds.push(id);
      }
      plan.explicitClear = false;
      plan.dirty = true;
      plan.syncError = null;
      return true;
    }

    removePlace(campusSlug, placeId) {
      const plan = this.getPlan(campusSlug);
      const id = String(placeId);
      const index = plan.selectedIds.indexOf(id);
      if (index === -1) return false;
      plan.selectedIds.splice(index, 1);
      plan.selectedPlacesById.delete(id);
      if (plan.selectedIds.length === 0) {
        plan.explicitClear = true;
      }
      plan.dirty = true;
      plan.syncError = null;
      return true;
    }

    clearPlan(campusSlug) {
      const plan = this.getPlan(campusSlug);
      if (!plan.selectedIds.length) return false;
      plan.selectedIds = [];
      plan.selectedPlacesById.clear();
      plan.explicitClear = true;
      plan.dirty = true;
      plan.syncError = null;
      return true;
    }

    setPeople(campusSlug, people) {
      const plan = this.getPlan(campusSlug);
      const clamped = Math.max(1, Math.min(20, Math.trunc(Number(people) || DEFAULT_PEOPLE)));
      if (plan.people === clamped) return false;
      plan.people = clamped;
      plan.dirty = true;
      plan.syncError = null;
      return true;
    }

    setTarget(campusSlug, target) {
      const plan = this.getPlan(campusSlug);
      const next = Math.max(50000, Math.min(500000, Number(target) || DEFAULT_TARGET));
      if (plan.target === next) return false;
      plan.target = next;
      plan.dirty = true;
      plan.syncError = null;
      return true;
    }

    hasSelected(campusSlug, placeId) {
      return this.getPlan(campusSlug).selectedIds.includes(String(placeId));
    }

    getPlanPlaceById(campusSlug, placeId) {
      return this.getPlan(campusSlug).selectedPlacesById.get(String(placeId)) || null;
    }

    getChosenPlaces(campusSlug, livePlaces = []) {
      const plan = this.getPlan(campusSlug);
      const liveMap = new Map((livePlaces || []).map((p) => [String(p.id), p]));
      return plan.selectedIds
        .map((id) => {
          const snapshot = plan.selectedPlacesById.get(id);
          if (!snapshot) return null;
          const live = liveMap.get(id);
          if (!live) return snapshot;
          // Refresh display metadata from latest live place while preserving per-plan price snapshot!
          return {
            ...live,
            estimatedPricePerPerson: isFiniteNumber(snapshot.estimatedPricePerPerson)
              ? snapshot.estimatedPricePerPerson
              : live.price,
          };
        })
        .filter(Boolean);
    }

    calculateSummary(campusSlug, livePlaces = []) {
      const plan = this.getPlan(campusSlug);
      const chosen = this.getChosenPlaces(campusSlug, livePlaces);
      let meal = 0;
      let unknownPriceCount = 0;
      for (const place of chosen) {
        const unitPrice = parseNullableNumber(place.estimatedPricePerPerson ?? place.price);
        if (unitPrice === null) {
          unknownPriceCount += 1;
        } else {
          meal += unitPrice * plan.people;
        }
      }
      const travel = chosen.length ? plan.transportPerPerson * plan.people : 0;
      const total = meal + travel;
      const perPerson = plan.people ? Math.ceil(total / plan.people) : 0;
      const budgetPercent = plan.target ? Math.min(100, Math.round((perPerson / plan.target) * 100)) : 0;
      const overBudget = chosen.length > 0 && perPerson > plan.target;
      return {
        plan,
        chosen,
        meal,
        travel,
        total,
        perPerson,
        budgetPercent,
        overBudget,
        unknownPriceCount,
      };
    }

    buildSyncPayload(campusSlug, campusId) {
      if (!campusId) {
        return { ok: false, reason: "missing_campus_id" };
      }
      const plan = this.getPlan(campusSlug);
      const unresolvedIds = [];
      const items = [];

      for (const id of plan.selectedIds) {
        const entry = plan.selectedPlacesById.get(id);
        if (!entry || !isApprovedPlace(entry)) {
          unresolvedIds.push(id);
          continue;
        }
        const item = { placeId: String(entry.id) };
        const est = parseNullableNumber(entry.estimatedPricePerPerson ?? entry.price);
        if (est !== null) {
          item.estimatedPricePerPerson = est;
        }
        items.push(item);
      }

      if (unresolvedIds.length > 0) {
        return { ok: false, reason: "unresolved_items", unresolvedIds };
      }

      if (items.length === 0 && !plan.explicitClear && plan.serverItemCount > 0) {
        return { ok: false, reason: "prevented_unintentional_clear" };
      }

      const payload = {
        campusId: String(campusId),
        title: plan.title || "Kèo đi chơi",
        peopleCount: plan.people,
        targetBudgetPerPerson: plan.target,
        transportCostPerPerson: plan.transportPerPerson,
      };

      if (items.length > 0 || plan.explicitClear || !plan.planId || plan.serverItemCount === 0) {
        payload.items = items;
      }

      return {
        ok: true,
        planId: plan.planId,
        payload,
      };
    }

    hydrateFromServerPlans(serverPlans, campusDirectory) {
      this.resetAll();
      const list = Array.isArray(serverPlans) ? serverPlans : [];
      let latestCampusSlug = null;

      for (const serverPlan of list) {
        if (!serverPlan || serverPlan.campusId === undefined || serverPlan.campusId === null) continue;
        const slug = campusDirectory.getSlugById(String(serverPlan.campusId));
        if (!slug) continue;
        // listUserPlans is ordered newest first; keep the newest plan per campus.
        if (this.plansByCampus.has(slug)) continue;
        if (!latestCampusSlug) latestCampusSlug = slug;

        const planState = createEmptyCampusPlan(slug);
        planState.planId = String(serverPlan.id);
        planState.title = parseNullableText(serverPlan.title) || "Kèo đi chơi";
        planState.people = parseNullableNumber(serverPlan.peopleCount) ?? DEFAULT_PEOPLE;
        planState.target = parseNullableNumber(serverPlan.targetBudgetPerPerson) ?? DEFAULT_TARGET;
        const serverTransport = parseNullableNumber(serverPlan.transportCostPerPerson);
        planState.transportPerPerson = serverTransport !== null ? serverTransport : DEFAULT_TRANSPORT;

        const serverItems = Array.isArray(serverPlan.items) ? serverPlan.items : [];
        for (const item of serverItems) {
          const id = String(item.placeId);
          const estimatedPrice = parseNullableNumber(item.estimatedPricePerPerson);
          const avgPrice = parseNullableNumber(item.avgPrice);
          const resolvedPrice = estimatedPrice !== null ? estimatedPrice : avgPrice;
          const snapshot = createPlanPlaceSnapshot(
            {
              id,
              campusId: String(serverPlan.campusId),
              name: item.placeName,
              category: item.category,
              address: item.address,
              photoUrl: item.photoUrl ?? item.photo ?? null,
              price: resolvedPrice,
              avgPrice,
              distance: null,
              rating: null,
              reviewsCount: null,
              open: null,
              hours: null,
              lat: null,
              lng: null,
              sourceType: item.sourceType ?? null,
              _source: "api",
            },
            estimatedPrice,
          );
          if (!planState.selectedIds.includes(id)) {
            planState.selectedIds.push(id);
          }
          planState.selectedPlacesById.set(id, snapshot);
        }
        planState.serverItemCount = planState.selectedIds.length;
        planState.dirty = false;
        planState.syncError = null;
        planState.explicitClear = false;
        this.plansByCampus.set(slug, planState);
      }

      return { latestCampusSlug };
    }

    toGuestSnapshot(activeCampusSlug, favorites) {
      const serializedPlans = {};
      for (const [slug, plan] of this.plansByCampus.entries()) {
        serializedPlans[slug] = {
          people: plan.people,
          target: plan.target,
          transportPerPerson: plan.transportPerPerson,
          selectedIds: [...plan.selectedIds],
          selectedPlaces: plan.selectedIds
            .map((id) => plan.selectedPlacesById.get(id))
            .filter(Boolean),
        };
      }
      return {
        version: 2,
        activeCampusSlug,
        favorites: [...favorites],
        plansByCampus: serializedPlans,
      };
    }

    loadGuestSnapshot(raw) {
      this.resetAll();
      if (!raw || typeof raw !== "object") {
        return { activeCampusSlug: DEFAULT_CAMPUS_SLUG, favorites: new Set() };
      }
      const favorites = new Set(Array.isArray(raw.favorites) ? raw.favorites.map(String) : []);
      if (raw.version === 2 && raw.plansByCampus && typeof raw.plansByCampus === "object") {
        for (const [slug, savedPlan] of Object.entries(raw.plansByCampus)) {
          if (!savedPlan || typeof savedPlan !== "object") continue;
          const plan = createEmptyCampusPlan(slug);
          plan.people = parseNullableNumber(savedPlan.people) ?? DEFAULT_PEOPLE;
          plan.target = parseNullableNumber(savedPlan.target) ?? DEFAULT_TARGET;
          const transport = parseNullableNumber(savedPlan.transportPerPerson);
          plan.transportPerPerson = transport !== null ? transport : DEFAULT_TRANSPORT;
          const savedPlaces = Array.isArray(savedPlan.selectedPlaces) ? savedPlan.selectedPlaces : [];
          for (const entry of savedPlaces) {
            if (!entry || entry.id === undefined || entry.id === null) continue;
            const snapshot = createPlanPlaceSnapshot(entry);
            plan.selectedPlacesById.set(snapshot.id, snapshot);
          }
          const ids = Array.isArray(savedPlan.selectedIds) ? savedPlan.selectedIds.map(String) : [];
          for (const id of ids) {
            if (plan.selectedPlacesById.has(id) && !plan.selectedIds.includes(id)) {
              plan.selectedIds.push(id);
            }
          }
          this.plansByCampus.set(slug, plan);
        }
        return {
          activeCampusSlug: parseNullableText(raw.activeCampusSlug) || DEFAULT_CAMPUS_SLUG,
          favorites,
        };
      }

      // Legacy v1 guest state: keep people/target/favorites safely without unresolvable fake IDs.
      const defaultPlan = this.getPlan(DEFAULT_CAMPUS_SLUG);
      defaultPlan.people = parseNullableNumber(raw.people) ?? DEFAULT_PEOPLE;
      defaultPlan.target = parseNullableNumber(raw.target) ?? DEFAULT_TARGET;
      return { activeCampusSlug: DEFAULT_CAMPUS_SLUG, favorites };
    }
  }

  class PlanSyncCoordinator {
    constructor({
      apiClient,
      plannerStore,
      campusDirectory,
      debounceMs = SYNC_DEBOUNCE_MS,
      onSyncStateChange = () => {},
      onSyncError = () => {},
    }) {
      this.apiClient = apiClient;
      this.plannerStore = plannerStore;
      this.campusDirectory = campusDirectory;
      this.debounceMs = debounceMs;
      this.onSyncStateChange = onSyncStateChange;
      this.onSyncError = onSyncError;

      this.sessionVersion = 0;
      this.currentUserId = null;
      this.campusesReady = false;
      this.accountReady = false;
      this.debounceTimer = null;
      this.inflightByKey = new Map();
      this.queuedByKey = new Map();
    }

    setReadiness({ campusesReady, accountReady } = {}) {
      if (campusesReady !== undefined) this.campusesReady = Boolean(campusesReady);
      if (accountReady !== undefined) this.accountReady = Boolean(accountReady);
    }

    canAutoSync() {
      return Boolean(
        this.campusesReady &&
        this.accountReady &&
        this.apiClient.isAuthenticated &&
        this.currentUserId !== null
      );
    }

    cancelPending() {
      if (this.debounceTimer !== null) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
    }

    bumpSession(user) {
      this.cancelPending();
      this.sessionVersion += 1;
      this.currentUserId = user && user.id !== undefined && user.id !== null ? String(user.id) : null;
      this.queuedByKey.clear();
      if (!this.currentUserId) {
        this.accountReady = true;
      } else {
        this.accountReady = false;
      }
      return this.sessionVersion;
    }

    onCampusSwitch() {
      this.cancelPending();
    }

    scheduleSync(campusSlug) {
      if (!this.canAutoSync()) return false;
      this.cancelPending();
      const capturedVersion = this.sessionVersion;
      const capturedUserId = this.currentUserId;
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        if (capturedVersion !== this.sessionVersion || capturedUserId !== this.currentUserId) {
          return;
        }
        this.syncNow(campusSlug, { expectedVersion: capturedVersion, expectedUserId: capturedUserId });
      }, this.debounceMs);
      return true;
    }

    async syncNow(campusSlug, { expectedVersion = this.sessionVersion, expectedUserId = this.currentUserId } = {}) {
      if (!this.canAutoSync()) return { skipped: true, reason: "not_ready" };
      if (expectedVersion !== this.sessionVersion || expectedUserId !== this.currentUserId) {
        return { skipped: true, reason: "stale_session" };
      }

      const campusId = this.campusDirectory.getIdBySlug(campusSlug);
      if (!campusId) {
        const plan = this.plannerStore.getPlan(campusSlug);
        plan.dirty = true;
        plan.syncError = "Chưa tải được mã trường từ máy chủ nên chưa thể đồng bộ dự toán.";
        this.onSyncStateChange(campusSlug);
        return { skipped: true, reason: "missing_campus_id" };
      }

      const built = this.plannerStore.buildSyncPayload(campusSlug, campusId);
      if (!built.ok) {
        if (built.reason === "unresolved_items") {
          const plan = this.plannerStore.getPlan(campusSlug);
          plan.dirty = true;
          plan.syncError = "Không thể đồng bộ vì một số địa điểm chưa tải đủ thông tin.";
          this.onSyncStateChange(campusSlug);
        }
        return { skipped: true, reason: built.reason };
      }

      const key = `${expectedUserId}:${campusId}`;
      if (this.inflightByKey.has(key)) {
        this.queuedByKey.set(key, {
          campusSlug,
          expectedVersion,
          expectedUserId,
        });
        return this.inflightByKey.get(key);
      }

      const runPromise = this._executeSerializedSync(key, campusSlug, campusId, expectedVersion, expectedUserId);
      this.inflightByKey.set(key, runPromise);
      try {
        return await runPromise;
      } finally {
        if (this.inflightByKey.get(key) === runPromise) {
          this.inflightByKey.delete(key);
        }
      }
    }

    async _executeSerializedSync(key, campusSlug, campusId, expectedVersion, expectedUserId) {
      let lastResult = null;
      let activeSlug = campusSlug;

      while (true) {
        if (expectedVersion !== this.sessionVersion || expectedUserId !== this.currentUserId) {
          this.queuedByKey.delete(key);
          return { skipped: true, reason: "stale_session" };
        }

        const built = this.plannerStore.buildSyncPayload(activeSlug, campusId);
        if (!built.ok) {
          this.queuedByKey.delete(key);
          return { skipped: true, reason: built.reason };
        }

        const plan = this.plannerStore.getPlan(activeSlug);
        try {
          const response = built.planId
            ? await this.apiClient.updatePlan(built.planId, built.payload)
            : await this.apiClient.createPlan(built.payload);

          if (expectedVersion !== this.sessionVersion || expectedUserId !== this.currentUserId) {
            this.queuedByKey.delete(key);
            return { skipped: true, reason: "stale_response_discarded" };
          }

          if (response?.data?.id !== undefined && response?.data?.id !== null) {
            plan.planId = String(response.data.id);
          }
          if (Array.isArray(built.payload.items)) {
            plan.serverItemCount = built.payload.items.length;
          }
          lastResult = { ok: true, planId: plan.planId, response };

          const queued = this.queuedByKey.get(key);
          if (queued && queued.expectedVersion === this.sessionVersion && queued.expectedUserId === this.currentUserId) {
            this.queuedByKey.delete(key);
            activeSlug = queued.campusSlug;
            continue;
          }

          plan.dirty = false;
          plan.syncError = null;
          plan.explicitClear = false;
          this.onSyncStateChange(activeSlug);
          return lastResult;
        } catch (error) {
          this.queuedByKey.delete(key);
          if (expectedVersion !== this.sessionVersion || expectedUserId !== this.currentUserId) {
            return { skipped: true, reason: "stale_error_discarded" };
          }
          plan.dirty = true;
          plan.syncError = error?.message || "Không thể đồng bộ dự toán. Vui lòng thử lưu lại.";
          this.onSyncStateChange(activeSlug);
          this.onSyncError(error, activeSlug);
          return { ok: false, error };
        }
      }
    }
  }

  root.UNIGO_APP_INTERNALS = {
    STORAGE_KEY,
    DEFAULT_CAMPUS_SLUG,
    SYNC_DEBOUNCE_MS,
    CAMPUS_METADATA,
    isFiniteNumber,
    parseNullableNumber,
    parseNullableText,
    categoryFromApi,
    isApprovedPlace,
    escapeHtml,
    sanitizeImageUrl,
    createIllustrativePlaceholderSvg,
    resolveIllustrativePhoto,
    validateGoogleMapsUriClient,
    formatGoogleOpenNow,
    filterGooglePlacesResults,
    money,
    formatPrice,
    formatDistance,
    formatRating,
    formatReviews,
    formatOpenStatus,
    formatHours,
    formatAddress,
    formatTimestamp,
    hasValidCoords,
    buildMapsUrl,
    budgetMatches,
    distanceMatches,
    comparePlaces,
    filterAndSortPlaces,
    CampusDirectory,
    PlannerStore,
    PlanSyncCoordinator,
    createPlanPlaceSnapshot,
  };

  function initBrowserApp() {
    const doc = root.document;
    const apiClient = new root.UniGoApiClient();
    const campusDirectory = new CampusDirectory();
    const plannerStore = new PlannerStore();

    let places = [];
    let placesLoadState = { status: "loading", source: "idle", savedAt: null, errorMessage: "" };
    let placeLoadRequestId = 0;
    let detailModalRequestId = 0;
    let searchDebounceTimer = null;
    let popoverOpenedByHover = false;
    let clickedPopoverCategory = "";
    let leafletMapInstance = null;
    let authMode = "login";
    let suggestedCombos = [];
    let campusesInitPromise = null;
    const favoriteRequestVersionById = new Map();

    const state = {
      campusSlug: DEFAULT_CAMPUS_SLUG,
      category: "Tất cả",
      subcategory: "",
      distance: "all",
      budget: "",
      search: "",
      sort: "near",
      favorites: new Set(),
    };

    const grid = doc.querySelector("#places-grid");
    const planner = doc.querySelector("#planner");

    function loadGuestData() {
      const v2 = apiClient.getGuestState(STORAGE_KEY);
      const raw = Object.keys(v2).length ? v2 : apiClient.getGuestState(LEGACY_STORAGE_KEY);
      const loaded = plannerStore.loadGuestSnapshot(raw);
      state.campusSlug = campusDirectory.getBySlug(loaded.activeCampusSlug)
        ? loaded.activeCampusSlug
        : DEFAULT_CAMPUS_SLUG;
      state.favorites = loaded.favorites;
    }

    function saveGuestState() {
      apiClient.saveGuestState(
        STORAGE_KEY,
        plannerStore.toGuestSnapshot(state.campusSlug, state.favorites),
      );
    }

    function showToast(message) {
      const toast = doc.querySelector("#toast");
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add("show");
      clearTimeout(showToast.timeout);
      showToast.timeout = setTimeout(() => toast.classList.remove("show"), 2600);
    }

    const syncCoordinator = new PlanSyncCoordinator({
      apiClient,
      plannerStore,
      campusDirectory,
      debounceMs: SYNC_DEBOUNCE_MS,
      onSyncStateChange: (slug) => {
        if (slug === state.campusSlug) renderSyncBanner();
      },
      onSyncError: (error) => {
        showToast(error?.message || "Không thể đồng bộ dự toán");
      },
    });

    function renderCampusHeader() {
      const campus = campusDirectory.getBySlug(state.campusSlug);
      const select = doc.querySelector("#campus-select");
      if (select && campus && select.value !== campus.slug) {
        const optionExists = [...select.options].some((opt) => opt.value === campus.slug);
        if (optionExists) select.value = campus.slug;
      }
      const selectedOption = select && select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
      const fullCampusName = (selectedOption?.textContent || campus?.name || "").trim();
      const subtitle = doc.querySelector("#campus-subtitle");
      if (subtitle && fullCampusName) {
        subtitle.textContent = `Địa điểm được sinh viên ${fullCampusName} lựa chọn`;
      }
    }

    function renderStatusBanner() {
      const banner = doc.querySelector("#places-status-banner");
      const titleEl = doc.querySelector("#places-status-title");
      const messageEl = doc.querySelector("#places-status-message");
      if (!banner || !titleEl || !messageEl) return;

      if (placesLoadState.status === "error") {
        banner.hidden = false;
        banner.className = "status-banner is-error";
        titleEl.textContent = "Không thể tải dữ liệu địa điểm";
        messageEl.textContent =
          placesLoadState.errorMessage ||
          "Không thể kết nối đến máy chủ UniGo lúc này. Vui lòng bấm Thử lại.";
        return;
      }

      if (placesLoadState.status === "cache") {
        banner.hidden = false;
        banner.className = "status-banner is-cache";
        titleEl.textContent = "Đang dùng dữ liệu đã lưu trên thiết bị";
        const timeText = formatTimestamp(placesLoadState.savedAt);
        messageEl.textContent = timeText
          ? `Dữ liệu đã lưu lúc ${timeText}. Máy chủ đang gián đoạn — bấm Thử lại để cập nhật.`
          : "Máy chủ đang gián đoạn — bấm Thử lại để cập nhật.";
        return;
      }

      banner.hidden = true;
    }

    function renderSyncBanner() {
      const banner = doc.querySelector("#plan-sync-banner");
      const messageEl = doc.querySelector("#plan-sync-message");
      if (!banner || !messageEl) return;
      const plan = plannerStore.getPlan(state.campusSlug);
      if (apiClient.isAuthenticated && plan.dirty && plan.syncError) {
        banner.hidden = false;
        messageEl.textContent = plan.syncError;
      } else {
        banner.hidden = true;
      }
    }

    function visiblePlaces() {
      return filterAndSortPlaces(places, state);
    }

    function renderPhotoBlock(place, blockClass) {
      const safeUrl = sanitizeImageUrl(place.photoUrl ?? place.photo);
      const isIllustrative = !safeUrl;
      const fallbackSvg = createIllustrativePlaceholderSvg(place.category);
      const src = safeUrl || resolveIllustrativePhoto(place);
      return {
        isPlaceholder: isIllustrative,
        src,
        fallbackSvg,
        className: blockClass,
      };
    }

    function renderPlaces() {
      const results = visiblePlaces();
      grid.setAttribute("aria-busy", "false");
      doc.querySelector("#result-count").textContent = `${results.length}`;
      renderStatusBanner();

      const hasErrorWithNoPlaces = placesLoadState.status === "error" && results.length === 0;
      doc.querySelector("#empty-state").hidden = results.length > 0 || hasErrorWithNoPlaces;
      doc.querySelector("#load-more").hidden = results.length === 0;

      grid.innerHTML = results
        .map((place) => {
          const photo = renderPhotoBlock(place, "place-photo");
          const openStatus = formatOpenStatus(place.open);
          const isFav = state.favorites.has(String(place.id));
          const isAdded = plannerStore.hasSelected(state.campusSlug, place.id);
          const isSeed = place.sourceType === "seed";
          const reviewsText = isFiniteNumber(place.reviewsCount) ? `(${Math.trunc(place.reviewsCount)})` : "";
          return `
    <article class="place-card" data-place-id="${escapeHtml(place.id)}" tabindex="0" aria-label="Xem chi tiết ${escapeHtml(place.name)}">
      <div class="${photo.className}">
        <img class="place-photo-img" src="${escapeHtml(photo.src)}" alt="${escapeHtml(place.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${photo.fallbackSvg}'" />
        <span class="photo-category">${escapeHtml(place.category)}</span>
        <button class="favorite-button ${isFav ? "favorited" : ""}" type="button" data-favorite="${escapeHtml(place.id)}" aria-label="${isFav ? "Bỏ lưu" : "Lưu"} ${escapeHtml(place.name)}" title="${isFav ? "Bỏ lưu" : "Lưu"}">${svgIcon("ico-heart")}</button>
        ${photo.isPlaceholder ? `<span class="photo-illustrative-badge" title="Ảnh minh họa món ăn tương ứng">Minh họa</span>` : ""}
        <span class="distance-badge">${svgIcon("ico-pin")} ${escapeHtml(formatDistance(place.distance))}</span>
      </div>
      <div class="place-info">
        <div class="place-title-row">
          <h3 class="place-title">${escapeHtml(place.name)}</h3>
          <span class="rating ${isFiniteNumber(place.rating) ? "" : "is-unknown"}">${svgIcon("ico-star")}${escapeHtml(formatRating(place.rating))}</span>
        </div>
        <div class="place-meta-bar">
          <span class="place-meta-left">
            <span class="status-dot-inline ${openStatus.className}" title="${escapeHtml(openStatus.label)}" aria-label="${escapeHtml(openStatus.label)}"></span>
            ${reviewsText ? `<span>${escapeHtml(reviewsText)}</span>` : ""}
            ${isSeed ? `<span class="seed-badge" title="Dữ liệu minh họa">Dữ liệu minh họa</span>` : ""}
          </span>
          <b class="place-price-value">${escapeHtml(formatPrice(place.price))}</b>
        </div>
        <div class="place-tags">${(place.tags || []).slice(0, 3).map((tag) => `<span class="food-tag">${escapeHtml(tag)}</span>`).join("")}</div>
        <div class="card-actions">
          <button class="add-button ${isAdded ? "added" : ""}" type="button" data-add="${escapeHtml(place.id)}" aria-label="${isAdded ? "Bỏ khỏi dự toán" : "Thêm vào dự toán"}">${isAdded ? `${svgIcon("ico-check")}<span>Đã chọn</span>` : `${svgIcon("ico-plus")}<span>Dự toán</span>`}</button>
          <button class="detail-button" type="button" data-detail="${escapeHtml(place.id)}" aria-label="Xem chi tiết ${escapeHtml(place.name)}" title="Chi tiết">${svgIcon("ico-arrow-up-right")}</button>
        </div>
      </div>
    </article>`;
        })
        .join("");
    }

    function renderPlaceSkeletons() {
      grid.setAttribute("aria-busy", "true");
      doc.querySelector("#result-count").textContent = "…";
      doc.querySelector("#empty-state").hidden = true;
      doc.querySelector("#load-more").hidden = true;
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
    </article>`,
      ).join("");
    }

    function renderPlanner() {
      const summary = plannerStore.calculateSummary(state.campusSlug, places);
      const { plan, chosen, meal, travel, total, perPerson, budgetPercent, overBudget, unknownPriceCount } = summary;

      planner.classList.toggle("planner-budget-over", overBudget);
      doc.querySelector("#header-count").textContent = chosen.length;
      doc.querySelector("#selected-count").textContent = `${chosen.length}`;
      doc.querySelector("#people-count").textContent = plan.people;
      doc.querySelector("#budget-value").textContent = money(plan.target);
      doc.querySelector("#budget-slider").value = plan.target;
      doc.querySelector("#meal-cost").textContent = money(meal);
      doc.querySelector("#meal-note").textContent = chosen.length
        ? unknownPriceCount > 0
          ? `(${chosen.length} · ${unknownPriceCount} chưa có giá)`
          : `(${chosen.length})`
        : "";
      doc.querySelector("#travel-cost").textContent = money(travel);
      doc.querySelector("#total-cost").textContent = money(total);
      doc.querySelector("#per-person").innerHTML = `${money(perPerson)} <span>/ người</span>`;
      doc.querySelector("#per-person").classList.toggle("over", overBudget);

      const budgetStatus = doc.querySelector("#budget-status-text");
      const statusBox = doc.querySelector(".budget-status");
      const budgetPanel = doc.querySelector(".budget-target");
      const meter = doc.querySelector(".budget-meter");
      const meterFill = doc.querySelector("#budget-meter-fill");
      meter.setAttribute("aria-valuenow", budgetPercent);
      meter.setAttribute("aria-valuetext", `${budgetPercent}% ngân sách mỗi người`);
      meterFill.style.width = `${budgetPercent}%`;
      budgetPanel.classList.toggle("over", overBudget);

      if (!chosen.length) {
        budgetStatus.textContent = "Chọn quán để tính chi phí";
        statusBox.className = "budget-status";
      } else if (!overBudget) {
        budgetStatus.textContent = `Còn ${money(plan.target - perPerson)} / người`;
        statusBox.className = "budget-status within";
      } else {
        budgetStatus.textContent = `Vượt ${money(perPerson - plan.target)} / người`;
        statusBox.className = "budget-status over";
      }

      doc.querySelector("#planned-list").innerHTML = chosen.length
        ? chosen
            .map((place) => {
              const photo = renderPhotoBlock(place, "planned-thumb");
              const unitPrice = parseNullableNumber(place.estimatedPricePerPerson ?? place.price);
              const priceLine = unitPrice === null
                ? "Chưa có giá"
                : `${money(unitPrice)} × ${plan.people}`;
              return `
    <div class="planned-item">
      <div class="${photo.className}">
        <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(place.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${photo.fallbackSvg}'" />
      </div>
      <div class="planned-detail"><b>${escapeHtml(place.name)}</b><small>${escapeHtml(priceLine)}</small></div>
      <button class="remove-item" data-remove="${escapeHtml(place.id)}" type="button" aria-label="Xóa ${escapeHtml(place.name)} khỏi dự toán">×</button>
    </div>`;
            })
            .join("")
        : `<div class="empty-plan"><span class="empty-plan-icon" aria-hidden="true">${svgIcon("ico-pin")}</span>Chưa chọn địa điểm</div>`;

      doc.querySelector("#clear-plan").disabled = chosen.length === 0;
      doc.querySelector("#clear-plan").style.opacity = chosen.length ? "1" : ".45";
      doc.querySelector("#browse-places").style.display = chosen.length ? "none" : "inline-flex";
      renderSyncBanner();
    }

    function updatePlanView({ syncRemote = true } = {}) {
      saveGuestState();
      renderPlaces();
      renderPlanner();
      if (syncRemote) {
        syncCoordinator.scheduleSync(state.campusSlug);
      }
    }

    async function configureCampuses() {
      try {
        const apiCampuses = await apiClient.listCampuses();
        const records = campusDirectory.applyApiCampuses(apiCampuses);
        const select = doc.querySelector("#campus-select");
        if (select) {
          select.innerHTML = records
            .map(
              (campus) =>
                `<option value="${escapeHtml(campus.slug)}" data-campus-slug="${escapeHtml(campus.slug)}" data-campus-id="${escapeHtml(campus.id || "")}">${escapeHtml(campus.name)}</option>`,
            )
            .join("");
          if (campusDirectory.getBySlug(state.campusSlug)) {
            select.value = state.campusSlug;
          }
        }
        syncCoordinator.setReadiness({ campusesReady: campusDirectory.loaded });
        renderCampusHeader();
        return true;
      } catch (error) {
        campusDirectory.markLoadFailed(error);
        syncCoordinator.setReadiness({ campusesReady: false });
        renderCampusHeader();
        throw error;
      }
    }

    async function fetchPlacesForCampus() {
      const requestId = ++placeLoadRequestId;
      const campusId = campusDirectory.getIdBySlug(state.campusSlug);

      if (!campusId) {
        places = [];
        placesLoadState = {
          status: "error",
          source: "error",
          savedAt: null,
          errorMessage:
            campusDirectory.loadError?.message ||
            "Không thể tải danh sách trường từ máy chủ UniGo. Vui lòng bấm Thử lại.",
        };
        renderPlaces();
        return;
      }

      const sortMap = { near: "nearest", cheap: "cheap", rating: "rating", open: "nearest" };
      const filters = {
        campusId,
        category: CATEGORY_API_MAP[state.category],
        subcategory: state.subcategory || undefined,
        maxDistance: state.distance === "all" ? undefined : state.distance,
        budgetRange: state.budget || undefined,
        q: state.search.trim() || undefined,
        sort: sortMap[state.sort] || "nearest",
        limit: 100,
      };

      placesLoadState = { status: "loading", source: "idle", savedAt: null, errorMessage: "" };
      renderPlaceSkeletons();

      try {
        const result = await apiClient.loadPlaces(filters);
        if (requestId !== placeLoadRequestId) return;
        places = result.places.filter(isApprovedPlace);
        if (result.source === "cache") {
          placesLoadState = {
            status: "cache",
            source: "cache",
            savedAt: result.savedAt,
            errorMessage: result.error?.message || "",
          };
        } else {
          placesLoadState = {
            status: "ok",
            source: "api",
            savedAt: result.savedAt,
            errorMessage: "",
          };
        }
        renderPlaces();
        renderPlanner();
      } catch (error) {
        if (requestId !== placeLoadRequestId) return;
        places = [];
        placesLoadState = {
          status: "error",
          source: "error",
          savedAt: null,
          errorMessage:
            error?.message ||
            "Không thể kết nối đến máy chủ UniGo lúc này. Vui lòng kiểm tra mạng và bấm Thử lại.",
        };
        renderPlaces();
        renderPlanner();
      }
    }

    async function retryLoadPlaces() {
      const hadCampusesBefore = campusDirectory.loaded;
      if (!hadCampusesBefore) {
        try {
          await configureCampuses();
          if (apiClient.isAuthenticated) {
            await restoreAccountData(syncCoordinator.sessionVersion);
          }
        } catch (error) {
          places = [];
          placesLoadState = {
            status: "error",
            source: "error",
            savedAt: null,
            errorMessage: error?.message || "Không thể tải danh sách trường. Vui lòng thử lại.",
          };
          renderPlaces();
          return;
        }
      }
      await fetchPlacesForCampus();
    }

    async function restoreAccountData(sessionVersion) {
      if (campusesInitPromise) {
        await campusesInitPromise.catch(() => {});
      }
      if (sessionVersion !== syncCoordinator.sessionVersion) return;

      const [favorites, plansResponse] = await Promise.all([
        apiClient.listFavorites(),
        apiClient.listPlans(),
      ]);

      if (sessionVersion !== syncCoordinator.sessionVersion) return;

      state.favorites = new Set((favorites || []).map((favorite) => String(favorite.placeId)));
      const { latestCampusSlug } = plannerStore.hydrateFromServerPlans(
        plansResponse?.data || [],
        campusDirectory,
      );

      let campusChanged = false;
      if (latestCampusSlug && latestCampusSlug !== state.campusSlug) {
        state.campusSlug = latestCampusSlug;
        campusChanged = true;
      }

      syncCoordinator.setReadiness({
        campusesReady: campusDirectory.loaded,
        accountReady: true,
      });

      renderCampusHeader();
      renderPlaces();
      renderPlanner();
      if (campusChanged) {
        fetchPlacesForCampus();
      }
    }

    function updateAccountUI(user) {
      const button = doc.querySelector("#account-button");
      const form = doc.querySelector("#auth-form");
      const loggedIn = Boolean(user);
      const labelText = loggedIn ? `Hi, ${user.displayName || user.email.split("@")[0]}` : "Đăng nhập";
      const labelEl = button.querySelector(".account-label");
      if (labelEl) labelEl.textContent = labelText;
      else button.textContent = labelText;
      button.setAttribute("aria-label", loggedIn ? `Tài khoản ${user.displayName || user.email}` : "Đăng nhập");
      button.title = loggedIn ? user.email : "Đăng nhập";
      doc.querySelector("#auth-title").textContent = loggedIn
        ? `Xin chào, ${user.displayName || user.email}`
        : authMode === "login"
          ? "Chào mừng bạn trở lại"
          : "Tạo tài khoản UniGo";
      doc.querySelector("#auth-description").textContent = loggedIn
        ? `Đang đồng bộ bằng ${user.email}`
        : "Đăng nhập để đồng bộ quán yêu thích và kèo đi chơi.";
      const submit = doc.querySelector("#auth-submit");
      submit.textContent = authMode === "login" ? "Đăng nhập" : "Tạo tài khoản";
      submit.disabled = false;
      const authError = doc.querySelector("#auth-error");
      if (authError) {
        authError.hidden = true;
        authError.textContent = "";
      }
      doc.querySelector("#auth-mode-toggle").hidden = loggedIn;
      doc.querySelector("#auth-logout").hidden = !loggedIn;
      const nameInput = form.elements.displayName;
      nameInput.closest("label").hidden = loggedIn || authMode === "login";
      form.hidden = loggedIn;
    }

    function renderCombos(combos, offline = false) {
      suggestedCombos = combos;
      const container = doc.querySelector("#combo-results");
      if (!combos.length) {
        container.innerHTML = `<p class="combo-empty">Chưa tìm được combo vừa ngân sách. Hãy tăng mức dự toán nhé.</p>`;
        container.hidden = false;
        return;
      }
      container.innerHTML = `${offline ? `<p class="combo-offline">Gợi ý nhanh từ dữ liệu đã duyệt đang có trên thiết bị.</p>` : ""}
        ${combos
          .map(
            (combo, index) => `
          <article class="combo-card">
            <div class="combo-card-heading"><b>${escapeHtml(combo.title || `Combo ${index + 1}`)}</b><span>★ ${isFiniteNumber(combo.rating) && combo.rating > 0 ? escapeHtml(combo.rating.toFixed(1)) : "Chưa cập nhật"}</span></div>
            <div class="combo-place-names">${combo.places.map((place) => escapeHtml(place.name)).join(" + ")}</div>
            <div class="combo-price">~${money(combo.estimatedTotalPerPerson)} <span>/ người</span></div>
            <button type="button" class="combo-add" data-combo-index="${index}">Thêm cả kèo này</button>
          </article>`,
          )
          .join("")}`;
      container.hidden = false;
    }

    function createOfflineCombos() {
      const plan = plannerStore.getPlan(state.campusSlug);
      const budget = plan.target;
      const transport = plan.transportPerPerson;
      const approvedPriced = places.filter(
        (place) => isApprovedPlace(place) && isFiniteNumber(place.price) && place.price + transport <= budget,
      );
      const mains = approvedPriced.filter((place) => ["Ăn uống", "Ăn vặt"].includes(place.category));
      const sides = approvedPriced.filter((place) => ["Cà phê", "Vui chơi", "Giải trí"].includes(place.category));
      const combos = [];
      for (const main of mains) {
        if (combos.length >= 5) break;
        const side = sides.find((place) => place.id !== main.id && main.price + place.price + transport <= budget);
        const chosen = side ? [main, side] : [main];
        const ratings = chosen.map((p) => p.rating).filter(isFiniteNumber);
        combos.push({
          title: side ? "Kèo ăn uống & đi chơi" : "Kèo vừa ví",
          places: chosen,
          estimatedTotalPerPerson: chosen.reduce((sum, place) => sum + place.price, transport),
          rating: ratings.length ? ratings.reduce((s, r) => s + r, 0) / ratings.length : null,
        });
      }
      return combos;
    }

    async function suggestCombos() {
      const button = doc.querySelector("#suggest-combo");
      const campusId = campusDirectory.getIdBySlug(state.campusSlug);
      if (!campusId) {
        showToast("Chưa tải được danh sách trường. Vui lòng bấm Thử lại trước khi gợi ý combo.");
        return;
      }
      const plan = plannerStore.getPlan(state.campusSlug);
      button.disabled = true;
      button.textContent = "Đang tính combo…";
      try {
        const response = await apiClient.getCombos({
          campusId,
          people: plan.people,
          budgetPerPerson: plan.target,
        });
        renderCombos(response.data || [], false);
      } catch (error) {
        if (error.backendUnavailable && places.length > 0) {
          renderCombos(createOfflineCombos(), true);
        } else {
          showToast(error.message || "Không thể lấy gợi ý combo");
        }
      } finally {
        button.disabled = false;
        button.innerHTML = `${svgIcon("ico-layers")}<span>Gợi ý combo</span>`;
      }
    }

    let wasAuthenticated = false;
    apiClient.onAuthChange((user) => {
      const justLoggedOut = wasAuthenticated && !user;
      wasAuthenticated = Boolean(user);
      const sessionVersion = syncCoordinator.bumpSession(user);
      updateAccountUI(user);

      if (user) {
        restoreAccountData(sessionVersion)
          .then(() => {
            if (sessionVersion === syncCoordinator.sessionVersion) {
              showToast("Đã đồng bộ tài khoản UniGo");
            }
          })
          .catch((error) => {
            if (sessionVersion === syncCoordinator.sessionVersion) {
              syncCoordinator.setReadiness({ accountReady: false });
              showToast(error.message || "Không thể tải dữ liệu tài khoản");
            }
          });
      } else if (justLoggedOut) {
        clearGooglePlacesState();
        loadGuestData();
        renderCampusHeader();
        renderPlaces();
        renderPlanner();
        fetchPlacesForCampus();
      }
    });

    function updateCategoryTabs() {
      doc.querySelectorAll(".category-tab").forEach((tab) => {
        const isActive = tab.dataset.category === state.category;
        tab.classList.toggle("active", isActive);
        if (tab.hasAttribute("aria-haspopup")) {
          tab.setAttribute("aria-expanded", String(isActive && !doc.querySelector("#category-popover").hidden));
        }
      });
      doc.querySelectorAll(".subcategory-chip").forEach((chip) => {
        chip.classList.toggle("selected", chip.dataset.subcategory === state.subcategory);
        chip.setAttribute("aria-pressed", String(chip.dataset.subcategory === state.subcategory));
      });
    }

    function closeCategoryPopover() {
      const popover = doc.querySelector("#category-popover");
      popover.hidden = true;
      popoverOpenedByHover = false;
      clickedPopoverCategory = "";
      doc.querySelectorAll(".category-tab[aria-haspopup]").forEach((tab) => tab.setAttribute("aria-expanded", "false"));
      clearTimeout(closeCategoryPopover.timer);
    }

    function openCategoryPopover(category, openedByHover = false) {
      const popover = doc.querySelector("#category-popover");
      const options = SUBCATEGORY_OPTIONS[category];
      if (!options) return closeCategoryPopover();
      const tab = doc.querySelector(`.category-tab[data-category="${category}"]`);
      const nav = doc.querySelector(".category-nav");
      const navRect = nav.getBoundingClientRect();
      const tabRect = tab.getBoundingClientRect();
      const panelWidth = Math.min(336, nav.clientWidth - 16);
      const left = Math.max(8, Math.min(nav.clientWidth - panelWidth - 8, tabRect.left - navRect.left));
      popover.style.setProperty("--popover-left", `${left}px`);
      popover.style.width = `${panelWidth}px`;
      doc.querySelector("#popover-title").textContent =
        category === "Ăn uống" ? "Ăn gì hôm nay?" : "Cà phê & góc học";
      doc.querySelector("#subcategory-list").innerHTML = `
        <button class="subcategory-chip ${state.subcategory ? "" : "selected"}" type="button" data-subcategory="">Tất cả ${category.toLocaleLowerCase("vi")}</button>
        ${options
          .map(
            (option) =>
              `<button class="subcategory-chip ${state.subcategory === option ? "selected" : ""}" type="button" data-subcategory="${escapeHtml(option)}" aria-pressed="${state.subcategory === option}">${escapeHtml(option)}</button>`,
          )
          .join("")}`;
      popover.hidden = false;
      popoverOpenedByHover = openedByHover;
      doc.querySelectorAll(".category-tab[aria-haspopup]").forEach((item) => item.setAttribute("aria-expanded", String(item === tab)));
    }

    async function openDetails(id) {
      const reqId = ++detailModalRequestId;
      let place =
        places.find((item) => String(item.id) === String(id)) ||
        plannerStore.getPlanPlaceById(state.campusSlug, id);
      if (!place) return;
      if (place._source === "api") {
        try {
          const fresh = await apiClient.getPlace(place.id);
          if (reqId !== detailModalRequestId) return;
          if (fresh && isApprovedPlace(fresh)) place = fresh;
        } catch (error) {
          if (reqId !== detailModalRequestId) return;
          if (!error.backendUnavailable) showToast(error.message || "Không thể tải chi tiết địa điểm");
        }
      }

      const modal = doc.querySelector("#modal-backdrop");
      const alreadyAdded = plannerStore.hasSelected(state.campusSlug, place.id);
      const campus = campusDirectory.getBySlug(state.campusSlug);
      const mapsUrl = buildMapsUrl(place);
      const photo = renderPhotoBlock(place, "modal-photo");
      const openStatus = formatOpenStatus(place.open);
      const isSeed = place.sourceType === "seed";
      const ratingDisplay = isFiniteNumber(place.rating)
        ? `★ ${escapeHtml(formatRating(place.rating))}${isFiniteNumber(place.reviewsCount) ? ` <span style="color:#9a9f96;font-weight:400">(${escapeHtml(place.reviewsCount)})</span>` : ""}`
        : `★ Chưa cập nhật`;
      const menuHtml = (place.menu || []).length
        ? place.menu
            .map(([name, price]) => `<div class="menu-row"><span>${escapeHtml(name)}</span><b>${escapeHtml(price)}</b></div>`)
            .join("")
        : `<p class="modal-empty-menu">Chi phí tham khảo: <b>${escapeHtml(formatPrice(place.price))}</b> · Thực đơn chi tiết chưa cập nhật.</p>`;

      doc.querySelector("#modal-content").innerHTML = `
        <div class="${photo.className}">
          <img src="${escapeHtml(photo.src)}" alt="${escapeHtml(place.name)}" decoding="async" onerror="this.onerror=null;this.src='${photo.fallbackSvg}'" />
          ${photo.isPlaceholder ? `<span class="photo-illustrative-badge">Ảnh minh họa</span>` : ""}
        </div>
        <div class="modal-body">
          <div class="modal-category-row">
            <span class="modal-category">${escapeHtml(place.category)} · ${escapeHtml(formatDistance(place.distance))} từ cổng trường</span>
            ${isSeed ? `<span class="seed-badge">Dữ liệu minh họa</span>` : ""}
          </div>
          <div class="modal-title-row"><h2 id="modal-title">${escapeHtml(place.name)}</h2><span class="modal-rating">${ratingDisplay}</span></div>
          <p class="modal-summary">${escapeHtml(formatAddress(place.address))}</p>
          <div class="modal-facts">
            <div class="modal-fact">Trạng thái<b style="color:${openStatus.color}">${escapeHtml(openStatus.modalLabel)}</b></div>
            <div class="modal-fact">Giờ hoạt động<b>${escapeHtml(formatHours(place.hours))}</b></div>
            <div class="modal-fact">Chi phí ước tính<b>${escapeHtml(formatPrice(place.price))} / người</b></div>
            <div class="modal-fact">Khoảng cách<b>${escapeHtml(formatDistance(place.distance))}</b></div>
          </div>
          <h3>Chi phí dự kiến <span style="color:#92978e;font-weight:500;font-size:10px">(tham khảo)</span></h3>
          ${menuHtml}
          <h3>Vị trí trên bản đồ</h3>
          <div id="leaflet-map" class="modal-map"></div>
          <div class="modal-actions">
            <a href="${mapsUrl}" target="_blank" rel="noopener" class="modal-maps-link">Chỉ đường Google Maps ↗</a>
            <button class="modal-add" type="button" data-modal-add="${escapeHtml(place.id)}">${alreadyAdded ? "✓ Đã có trong dự toán" : "+ Thêm vào dự toán"}</button>
          </div>
        </div>`;

      modal.hidden = false;
      doc.body.style.overflow = "hidden";
      doc.querySelector("#modal-close").focus();

      if (leafletMapInstance) {
        try {
          leafletMapInstance.remove();
        } catch {
          // Ignore Leaflet cleanup errors.
        }
        leafletMapInstance = null;
      }

      const mapContainer = doc.querySelector("#leaflet-map");
      if (!hasValidCoords(place)) {
        mapContainer.innerHTML = `<div class="map-fallback">Chưa cập nhật tọa độ bản đồ cho địa điểm này.</div>`;
        return;
      }
      if (!root.L || typeof root.L.map !== "function") {
        mapContainer.innerHTML = `<div class="map-fallback">Không thể tải bản đồ tương tác lúc này. Bạn vẫn có thể xem thông tin quán hoặc mở chỉ đường Google Maps.</div>`;
        return;
      }

      try {
        leafletMapInstance = root.L.map("leaflet-map").setView([place.lat, place.lng], 15);
        root.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "© OpenStreetMap",
        }).addTo(leafletMapInstance);
        const popup = doc.createElement("div");
        const title = doc.createElement("strong");
        title.textContent = place.name;
        popup.append(title, doc.createElement("br"), doc.createTextNode(formatAddress(place.address)));
        root.L.marker([place.lat, place.lng]).addTo(leafletMapInstance).bindPopup(popup).openPopup();
        if (campus && hasValidCoords(campus)) {
          root.L.circleMarker([campus.lat, campus.lng], { radius: 6, color: "#e87950" })
            .addTo(leafletMapInstance)
            .bindPopup(`Cổng ${campus.name}`);
        }
      } catch {
        leafletMapInstance = null;
        mapContainer.innerHTML = `<div class="map-fallback">Không thể hiển thị bản đồ tương tác lúc này. Bạn vẫn có thể mở chỉ đường Google Maps.</div>`;
      }
    }

    function closeDetails() {
      detailModalRequestId += 1;
      if (leafletMapInstance) {
        try {
          leafletMapInstance.remove();
        } catch {
          // Always allow modal to close cleanly even if Leaflet fails.
        }
        leafletMapInstance = null;
      }
      doc.querySelector("#modal-backdrop").hidden = true;
      doc.body.style.overflow = "";
    }

    // --- Event Listeners ---
    doc.querySelector("#category-list").addEventListener("click", (event) => {
      const tab = event.target.closest("[data-category]");
      if (!tab) return;
      const category = tab.dataset.category;
      const isPopoverCategory = Object.prototype.hasOwnProperty.call(SUBCATEGORY_OPTIONS, category);
      const isOpenForCategory =
        !doc.querySelector("#category-popover").hidden && tab.getAttribute("aria-expanded") === "true";
      const shouldClose = isPopoverCategory && isOpenForCategory && clickedPopoverCategory === category;
      if (state.category !== category) state.subcategory = "";
      state.category = category;
      if (!isPopoverCategory || shouldClose) closeCategoryPopover();
      else {
        openCategoryPopover(category);
        clickedPopoverCategory = category;
      }
      updateCategoryTabs();
      fetchPlacesForCampus();
    });

    doc.querySelector("#category-list").addEventListener("pointerover", (event) => {
      if (event.pointerType === "touch") return;
      const tab = event.target.closest(".category-tab[aria-haspopup]");
      if (!tab || tab.getAttribute("aria-expanded") === "true") return;
      clearTimeout(closeCategoryPopover.timer);
      openCategoryPopover(tab.dataset.category, true);
    });
    doc.querySelector(".category-nav").addEventListener("pointerleave", (event) => {
      if (event.pointerType === "touch") return;
      closeCategoryPopover.timer = setTimeout(closeCategoryPopover, 180);
    });
    doc.querySelector("#category-popover").addEventListener("pointerenter", () =>
      clearTimeout(closeCategoryPopover.timer),
    );
    doc.addEventListener("pointerdown", (event) => {
      if (!event.target.closest(".category-nav")) closeCategoryPopover();
    });
    doc.querySelector("#category-popover").addEventListener("click", (event) => {
      const chip = event.target.closest("[data-subcategory]");
      if (!chip) return;
      state.subcategory = chip.dataset.subcategory;
      const openTab = doc.querySelector(".category-tab[aria-expanded='true']");
      if (openTab) state.category = openTab.dataset.category;
      updateCategoryTabs();
      fetchPlacesForCampus();
    });
    root.addEventListener("resize", () => {
      const openTab = doc.querySelector(".category-tab[aria-expanded='true']");
      if (openTab) openCategoryPopover(openTab.dataset.category, popoverOpenedByHover);
    });
    doc.querySelector(".popover-close").addEventListener("click", closeCategoryPopover);

    doc.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const searchInput = doc.querySelector("#search-input");
        doc.querySelector(".search-box").classList.add("mobile-open");
        searchInput.focus();
        searchInput.select();
        return;
      }
      if (event.key === "Escape" && !doc.querySelector("#category-popover").hidden) {
        closeCategoryPopover();
        doc.querySelector(`.category-tab[data-category="${state.category}"]`)?.focus();
      }
      if (event.key === "Escape" && !doc.querySelector("#modal-backdrop").hidden) closeDetails();
      if (event.key === "Escape" && !doc.querySelector("#auth-backdrop").hidden) {
        doc.querySelector("#auth-backdrop").hidden = true;
        doc.body.style.overflow = "";
      }
      const settingsBackdrop = doc.querySelector("#settings-backdrop");
      if (event.key === "Escape" && settingsBackdrop && !settingsBackdrop.hidden) {
        settingsBackdrop.hidden = true;
        doc.body.style.overflow = "";
      }
      const googleBackdrop = doc.querySelector("#google-places-backdrop");
      if (event.key === "Escape" && googleBackdrop && !googleBackdrop.hidden) {
        closeGooglePlacesModal();
      }
    });

    doc.querySelector(".filters").addEventListener("click", (event) => {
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
      fetchPlacesForCampus();
    });

    doc.querySelector("#search-input").addEventListener("input", (event) => {
      state.search = event.target.value;
      clearTimeout(searchDebounceTimer);
      renderPlaces();
      searchDebounceTimer = setTimeout(() => {
        if (state.search.trim().length >= 2 || state.search.trim() === "") {
          fetchPlacesForCampus();
        }
      }, 300);
    });

    doc.querySelector("#sort-select").addEventListener("change", (event) => {
      state.sort = event.target.value;
      fetchPlacesForCampus();
    });

    doc.querySelector("#retry-places").addEventListener("click", () => {
      retryLoadPlaces();
    });

    doc.querySelector("#retry-plan-sync").addEventListener("click", () => {
      syncCoordinator.syncNow(state.campusSlug);
    });

    doc.querySelector("#people-minus").addEventListener("click", () => {
      const plan = plannerStore.getPlan(state.campusSlug);
      if (plannerStore.setPeople(state.campusSlug, plan.people - 1)) {
        updatePlanView();
      }
    });

    doc.querySelector("#people-plus").addEventListener("click", () => {
      const plan = plannerStore.getPlan(state.campusSlug);
      if (plannerStore.setPeople(state.campusSlug, plan.people + 1)) {
        updatePlanView();
      }
    });

    doc.querySelector("#budget-slider").addEventListener("input", (event) => {
      if (plannerStore.setTarget(state.campusSlug, Number(event.target.value))) {
        saveGuestState();
        renderPlanner();
        syncCoordinator.scheduleSync(state.campusSlug);
      }
    });

    doc.querySelector("#clear-plan").addEventListener("click", () => {
      if (!plannerStore.clearPlan(state.campusSlug)) return;
      updatePlanView();
      showToast("Đã xóa toàn bộ dự toán");
    });

    doc.querySelector("#browse-places").addEventListener("click", () => {
      doc.querySelector("#places-grid").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    doc.querySelector("#budget-focus").addEventListener("click", () => {
      planner.scrollIntoView({ behavior: "smooth", block: "center" });
      planner.classList.add("planner-highlight");
      setTimeout(() => planner.classList.remove("planner-highlight"), 1000);
    });

    doc.querySelector("#map-link").addEventListener("click", () => {
      const firstPlace = visiblePlaces()[0];
      if (firstPlace) openDetails(firstPlace.id);
      else showToast("Hãy chọn địa điểm để xem vị trí nhé");
    });

    doc.querySelector("#reset-filters").addEventListener("click", () => {
      state.category = "Tất cả";
      state.subcategory = "";
      state.distance = "all";
      state.budget = "";
      state.search = "";
      doc.querySelector("#search-input").value = "";
      closeCategoryPopover();
      updateCategoryTabs();
      doc
        .querySelectorAll(".filter-pill")
        .forEach((pill) => pill.classList.toggle("selected", pill.dataset.value === "all"));
      fetchPlacesForCampus();
    });

    doc.querySelector("#load-more").addEventListener("click", () =>
      showToast(`Đang hiển thị tất cả ${visiblePlaces().length} địa điểm tìm được`),
    );

    grid.addEventListener("click", (event) => {
      const favorite = event.target.closest("[data-favorite]");
      if (favorite) {
        const id = String(favorite.dataset.favorite);
        const wasFavorite = state.favorites.has(id);
        if (wasFavorite) state.favorites.delete(id);
        else state.favorites.add(id);
        saveGuestState();
        renderPlaces();
        if (apiClient.isAuthenticated) {
          const capturedSession = syncCoordinator.sessionVersion;
          const reqVer = (favoriteRequestVersionById.get(id) || 0) + 1;
          favoriteRequestVersionById.set(id, reqVer);
          apiClient
            .setFavorite(id, !wasFavorite)
            .then(() => {
              if (capturedSession !== syncCoordinator.sessionVersion) return;
              if (favoriteRequestVersionById.get(id) !== reqVer) return;
              showToast(!wasFavorite ? "Đã đồng bộ địa điểm yêu thích" : "Đã bỏ lưu địa điểm");
            })
            .catch((error) => {
              if (capturedSession !== syncCoordinator.sessionVersion) return;
              if (favoriteRequestVersionById.get(id) !== reqVer) return;
              if (wasFavorite) state.favorites.add(id);
              else state.favorites.delete(id);
              renderPlaces();
              showToast(error.message || "Không thể đồng bộ địa điểm yêu thích");
            });
        } else {
          showToast(state.favorites.has(id) ? "Đã lưu địa điểm yêu thích" : "Đã bỏ lưu địa điểm");
        }
        return;
      }

      const addButton = event.target.closest("[data-add]");
      if (addButton) {
        const id = String(addButton.dataset.add);
        if (plannerStore.hasSelected(state.campusSlug, id)) {
          plannerStore.removePlace(state.campusSlug, id);
          showToast("Đã bỏ địa điểm khỏi dự toán");
        } else {
          const place = places.find((item) => String(item.id) === id);
          if (!place) return;
          plannerStore.addPlace(state.campusSlug, place);
          showToast("Đã thêm vào dự toán buổi đi");
        }
        updatePlanView();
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

    doc.querySelector("#planned-list").addEventListener("click", (event) => {
      const remove = event.target.closest("[data-remove]");
      if (!remove) return;
      if (plannerStore.removePlace(state.campusSlug, remove.dataset.remove)) {
        updatePlanView();
      }
    });

    doc.querySelector("#modal-content").addEventListener("click", (event) => {
      if (event.target.closest("[data-close-modal]")) {
        closeDetails();
        return;
      }
      const add = event.target.closest("[data-modal-add]");
      if (!add) return;
      const id = String(add.dataset.modalAdd);
      if (plannerStore.hasSelected(state.campusSlug, id)) {
        closeDetails();
        planner.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      const place =
        places.find((item) => String(item.id) === id) ||
        plannerStore.getPlanPlaceById(state.campusSlug, id);
      if (!place) return;
      plannerStore.addPlace(state.campusSlug, place);
      updatePlanView();
      closeDetails();
      showToast("Đã thêm vào dự toán buổi đi");
    });

    doc.querySelector("#modal-close").addEventListener("click", closeDetails);
    doc.querySelector("#modal-backdrop").addEventListener("click", (event) => {
      if (event.target.id === "modal-backdrop") closeDetails();
    });

    doc.querySelector("#account-button").addEventListener("click", () => {
      updateAccountUI(apiClient.user);
      doc.querySelector("#auth-backdrop").hidden = false;
      doc.body.style.overflow = "hidden";
      if (!apiClient.isAuthenticated) doc.querySelector("#auth-form").elements.email.focus();
    });

    doc.querySelector("#auth-close").addEventListener("click", () => {
      doc.querySelector("#auth-backdrop").hidden = true;
      doc.body.style.overflow = "";
    });

    doc.querySelector("#auth-backdrop").addEventListener("click", (event) => {
      if (event.target.id === "auth-backdrop") {
        event.currentTarget.hidden = true;
        doc.body.style.overflow = "";
      }
    });

    doc.querySelector("#auth-mode-toggle").addEventListener("click", () => {
      authMode = authMode === "login" ? "register" : "login";
      const form = doc.querySelector("#auth-form");
      form.reset();
      form.elements.displayName.required = authMode === "register";
      form.elements.password.autocomplete = authMode === "register" ? "new-password" : "current-password";
      doc.querySelector("#auth-mode-toggle").textContent =
        authMode === "login" ? "Chưa có tài khoản? Đăng ký" : "Đã có tài khoản? Đăng nhập";
      updateAccountUI(null);
    });

    doc.querySelector("#auth-form").addEventListener("submit", async (event) => {
      event.preventDefault();
      syncCoordinator.cancelPending();
      const form = event.currentTarget;
      const submit = doc.querySelector("#auth-submit");
      const authError = doc.querySelector("#auth-error");
      if (submit.disabled) return;
      submit.disabled = true;
      submit.textContent = authMode === "login" ? "Đang đăng nhập…" : "Đang tạo tài khoản…";
      if (authError) {
        authError.hidden = true;
        authError.textContent = "";
      }
      try {
        const credentials = {
          displayName: form.elements.displayName.value.trim(),
          email: form.elements.email.value.trim(),
          password: form.elements.password.value,
        };
        if (authMode === "register") await apiClient.register(credentials);
        else await apiClient.login(credentials);
        form.elements.password.value = "";
        doc.querySelector("#auth-backdrop").hidden = true;
        doc.body.style.overflow = "";
        showToast("Đăng nhập thành công, đang đồng bộ dữ liệu.");
      } catch (error) {
        const message = error?.message || "Không thể đăng nhập UniGo";
        if (authError) {
          authError.textContent = message;
          authError.hidden = false;
        }
        showToast(message);
      } finally {
        submit.disabled = false;
        submit.textContent = authMode === "login" ? "Đăng nhập" : "Tạo tài khoản";
      }
    });

    doc.querySelector("#auth-logout").addEventListener("click", async () => {
      // Cancel pending debounce timer immediately before logout HTTP request starts.
      syncCoordinator.cancelPending();
      try {
        await apiClient.logout();
        doc.querySelector("#auth-backdrop").hidden = true;
        doc.body.style.overflow = "";
        showToast("Đã đăng xuất. Dữ liệu guest vẫn được giữ trên thiết bị.");
      } catch (error) {
        showToast(error.message || "Không thể đăng xuất");
      }
    });

    doc.querySelector("#suggest-combo").addEventListener("click", suggestCombos);

    doc.querySelector("#combo-results").addEventListener("click", (event) => {
      const button = event.target.closest("[data-combo-index]");
      if (!button) return;
      const combo = suggestedCombos[Number(button.dataset.comboIndex)];
      if (!combo) return;
      for (const place of combo.places || []) {
        if (isApprovedPlace(place)) {
          plannerStore.addPlace(state.campusSlug, place);
        }
      }
      updatePlanView();
      showToast("Đã thêm combo vào dự toán buổi đi");
    });

    doc.querySelector("#mobile-search").addEventListener("click", () => {
      const search = doc.querySelector(".search-box");
      search.classList.toggle("mobile-open");
      if (search.classList.contains("mobile-open")) doc.querySelector("#search-input").focus();
    });

      doc.querySelector("#campus-select").addEventListener("change", (event) => {
        const nextSlug = event.target.value;
        if (!nextSlug || nextSlug === state.campusSlug) return;
        clearGooglePlacesState();
        syncCoordinator.onCampusSwitch();
      state.campusSlug = nextSlug;
      doc.querySelector("#combo-results").hidden = true;
      saveGuestState();
      renderCampusHeader();
      renderPlanner();
      fetchPlacesForCampus();
    });

    // --- Dedicated Google Places Nearby Search Controller (strictly in-memory, isolated) ---
    const googlePlacesState = {
      items: [],
      fetchedAt: null,
      campusSlug: null,
      loading: false,
      openOnly: false,
      requestVersion: 0,
      abortController: null,
      errorMessage: "",
      hasSearched: false,
    };

    function clearGooglePlacesState({ keepOpen = false } = {}) {
      googlePlacesState.requestVersion += 1;
      if (googlePlacesState.abortController) {
        try {
          googlePlacesState.abortController.abort();
        } catch {
          // Ignore abort cleanup errors.
        }
        googlePlacesState.abortController = null;
      }
      googlePlacesState.items = [];
      googlePlacesState.fetchedAt = null;
      googlePlacesState.campusSlug = null;
      googlePlacesState.loading = false;
      googlePlacesState.errorMessage = "";
      googlePlacesState.hasSearched = false;
      if (!keepOpen) {
        const backdrop = doc.querySelector("#google-places-backdrop");
        if (backdrop && !backdrop.hidden) {
          backdrop.hidden = true;
          doc.body.style.overflow = "";
        }
      }
      renderGooglePlacesPanel();
    }

    function closeGooglePlacesModal() {
      clearGooglePlacesState({ keepOpen: false });
    }

    function renderGooglePlacesPanel() {
      const backdrop = doc.querySelector("#google-places-backdrop");
      if (!backdrop) return;
      const select = doc.querySelector("#campus-select");
      const selectedOption = select && select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
      const campusName = (selectedOption?.textContent || campusDirectory.getBySlug(state.campusSlug)?.name || state.campusSlug).trim();
      const noteEl = doc.querySelector("#google-places-campus-note");
      if (noteEl) noteEl.textContent = `Khu vực tìm kiếm: ${campusName}`;

      const isSignedIn = apiClient.isAuthenticated;
      const authGate = doc.querySelector("#google-auth-gate");
      const controls = doc.querySelector("#google-places-controls");
      if (authGate) authGate.hidden = isSignedIn;
      if (controls) controls.hidden = !isSignedIn;

      const searchBtn = doc.querySelector("#google-search-button");
      const refreshBtn = doc.querySelector("#google-refresh-button");
      if (searchBtn) {
        searchBtn.disabled = googlePlacesState.loading;
        searchBtn.textContent = googlePlacesState.loading
          ? "Đang tìm trên Google Maps…"
          : "Tìm quán trên Google Maps";
      }
      if (refreshBtn) {
        refreshBtn.hidden = !googlePlacesState.hasSearched || googlePlacesState.loading;
        refreshBtn.disabled = googlePlacesState.loading;
      }

      const freshnessEl = doc.querySelector("#google-places-freshness");
      if (freshnessEl) {
        if (googlePlacesState.fetchedAt) {
          const ts = formatTimestamp(googlePlacesState.fetchedAt);
          freshnessEl.hidden = false;
          freshnessEl.textContent = ts
            ? `Theo Google Maps · Truy vấn lúc ${ts}`
            : "Theo Google Maps";
        } else {
          freshnessEl.hidden = true;
          freshnessEl.textContent = "";
        }
      }

      const statusEl = doc.querySelector("#google-places-status");
      if (statusEl) {
        if (googlePlacesState.errorMessage) {
          statusEl.hidden = false;
          statusEl.className = "google-places-status is-error";
          statusEl.textContent = googlePlacesState.errorMessage;
        } else if (googlePlacesState.loading) {
          statusEl.hidden = false;
          statusEl.className = "google-places-status";
          statusEl.textContent = "Đang truy vấn trực tiếp từ Google Places API (New)…";
        } else {
          statusEl.hidden = true;
          statusEl.textContent = "";
        }
      }

      const listEl = doc.querySelector("#google-places-list");
      if (!listEl) return;
      if (!isSignedIn || googlePlacesState.loading || !googlePlacesState.hasSearched) {
        listEl.innerHTML = "";
        return;
      }

      const filtered = filterGooglePlacesResults(googlePlacesState.items, {
        openOnly: googlePlacesState.openOnly,
      });

      if (filtered.length === 0) {
        listEl.innerHTML = googlePlacesState.errorMessage
          ? ""
          : `<div class="google-places-status">Không có địa điểm đang hoạt động phù hợp bộ lọc hiện tại theo Google Maps.</div>`;
        return;
      }

      listEl.innerHTML = filtered
        .map((item) => {
          const openState = formatGoogleOpenNow(item.openNow);
          const ratingText = isFiniteNumber(item.rating)
            ? `★ ${escapeHtml(item.rating.toFixed(1))}`
            : "Đánh giá: Chưa cập nhật";
          const countText = isFiniteNumber(item.userRatingCount)
            ? `${Math.trunc(item.userRatingCount)} lượt đánh giá`
            : "Chưa cập nhật lượt đánh giá";
          const safeMapsUri = validateGoogleMapsUriClient(item.googleMapsUri);
          const attributionsHtml = Array.isArray(item.attributions) && item.attributions.length
            ? `<div class="google-attributions">Nguồn: ${item.attributions
                .map((attr) => {
                  const provider = escapeHtml(attr.provider || "");
                  const safeUri = validateHttpsUriClient(attr.providerUri);
                  return safeUri
                    ? `<a href="${escapeHtml(safeUri)}" target="_blank" rel="noopener noreferrer">${provider}</a>`
                    : provider;
                })
                .join(", ")}</div>`
            : "";

          return `
        <article class="google-place-card">
          <div class="google-place-top">
            <h3>${escapeHtml(item.name)}</h3>
            <span class="google-place-open ${openState.className}">${escapeHtml(openState.label)}</span>
          </div>
          <p class="google-place-address">${escapeHtml(item.address || "Địa chỉ: Chưa cập nhật")}</p>
          <div class="google-place-meta">
            <span>${ratingText} · ${escapeHtml(countText)}</span>
            ${
              safeMapsUri
                ? `<a class="google-maps-cta" href="${escapeHtml(safeMapsUri)}" target="_blank" rel="noopener noreferrer">Mở Google Maps ${svgIcon("ico-arrow-up-right")}</a>`
                : ""
            }
          </div>
          ${attributionsHtml}
        </article>`;
        })
        .join("");
    }

    async function runGooglePlacesSearch() {
      if (googlePlacesState.loading) return;
      if (!apiClient.isAuthenticated) {
        renderGooglePlacesPanel();
        return;
      }

      const category = doc.querySelector("#google-category-select")?.value || "food";
      const radiusM = Number.parseInt(doc.querySelector("#google-radius-select")?.value || "1500", 10);
      const campusSlug = state.campusSlug;
      const reqVersion = ++googlePlacesState.requestVersion;
      const controller = new AbortController();
      googlePlacesState.abortController = controller;
      googlePlacesState.loading = true;
      googlePlacesState.errorMessage = "";
      renderGooglePlacesPanel();

      try {
        const response = await apiClient.searchGoogleNearby(
          { campusSlug, category, radiusM },
          { signal: controller.signal },
        );
        if (reqVersion !== googlePlacesState.requestVersion || state.campusSlug !== campusSlug) {
          return;
        }
        googlePlacesState.items = Array.isArray(response.data) ? response.data : [];
        googlePlacesState.fetchedAt = response.fetchedAt || new Date().toISOString();
        googlePlacesState.campusSlug = campusSlug;
        googlePlacesState.hasSearched = true;
        googlePlacesState.errorMessage = "";
      } catch (error) {
        if (error?.name === "AbortError" || reqVersion !== googlePlacesState.requestVersion) {
          return;
        }
        googlePlacesState.items = [];
        googlePlacesState.fetchedAt = null;
        googlePlacesState.hasSearched = true;
        googlePlacesState.errorMessage =
          error?.message || "Không thể tìm địa điểm trên Google Maps lúc này.";
      } finally {
        if (reqVersion === googlePlacesState.requestVersion) {
          googlePlacesState.loading = false;
          googlePlacesState.abortController = null;
          renderGooglePlacesPanel();
        }
      }
    }

    const googleOpenBtn = doc.querySelector("#google-places-open");
    const googleBackdrop = doc.querySelector("#google-places-backdrop");
    if (googleOpenBtn && googleBackdrop) {
      googleOpenBtn.addEventListener("click", () => {
        if (googlePlacesState.campusSlug && googlePlacesState.campusSlug !== state.campusSlug) {
          clearGooglePlacesState({ keepOpen: true });
        }
        googleBackdrop.hidden = false;
        doc.body.style.overflow = "hidden";
        renderGooglePlacesPanel();
        doc.querySelector("#google-places-close")?.focus();
      });
      doc.querySelector("#google-places-close")?.addEventListener("click", closeGooglePlacesModal);
      googleBackdrop.addEventListener("click", (event) => {
        if (event.target === googleBackdrop) closeGooglePlacesModal();
      });
      doc.querySelector("#google-open-login")?.addEventListener("click", () => {
        closeGooglePlacesModal();
        doc.querySelector("#account-button")?.click();
      });
      doc.querySelector("#google-search-button")?.addEventListener("click", runGooglePlacesSearch);
      doc.querySelector("#google-refresh-button")?.addEventListener("click", runGooglePlacesSearch);
      doc.querySelector("#google-open-only")?.addEventListener("change", (event) => {
        googlePlacesState.openOnly = Boolean(event.target.checked);
        renderGooglePlacesPanel();
      });
    }

    // --- Theme & Settings Controller (Modern Web Guidance) ---
    const THEME_STORAGE_KEY = "color-scheme";
    const PREFS_STORAGE_KEY = "unigo_prefs_v1";
    const DEFAULT_PREFS = {
      font: "default",
      scale: "md",
      density: "comfortable",
      showTags: true,
      reduceMotion: false,
    };

    const colorSchemeQuery = typeof root.matchMedia === "function"
      ? root.matchMedia("(prefers-color-scheme: dark)")
      : { matches: false, addEventListener: null };

    function getStoredTheme() {
      try {
        const val = root.localStorage?.getItem(THEME_STORAGE_KEY);
        return val === "light" || val === "dark" ? val : null;
      } catch {
        return null;
      }
    }

    function resolveCurrentTheme() {
      const stored = getStoredTheme();
      if (stored) return stored;
      return colorSchemeQuery.matches ? "dark" : "light";
    }

    function applyTheme(storedValue) {
      const meta = doc.querySelector('meta[name="color-scheme"]');
      const htmlEl = doc.documentElement;
      if (storedValue === "light" || storedValue === "dark") {
        if (meta) meta.content = storedValue;
        htmlEl.dataset.theme = storedValue;
      } else {
        if (meta) meta.content = "light dark";
        delete htmlEl.dataset.theme;
      }
      const resolved = resolveCurrentTheme();
      const toggleBtn = doc.querySelector("#theme-toggle");
      if (toggleBtn) {
        const nextLabel = resolved === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối";
        toggleBtn.setAttribute("aria-label", nextLabel);
        toggleBtn.title = nextLabel;
      }
      const modeValue = storedValue || "system";
      doc.querySelectorAll("#setting-theme button").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.themeValue === modeValue);
        btn.setAttribute("aria-pressed", String(btn.dataset.themeValue === modeValue));
      });
    }

    function setThemePreference(mode) {
      try {
        if (mode === "light" || mode === "dark") {
          root.localStorage?.setItem(THEME_STORAGE_KEY, mode);
        } else {
          root.localStorage?.removeItem(THEME_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors while still applying theme in memory.
      }
      applyTheme(mode === "light" || mode === "dark" ? mode : null);
    }

    function loadPrefs() {
      try {
        const parsed = JSON.parse(root.localStorage?.getItem(PREFS_STORAGE_KEY) || "null");
        if (parsed && typeof parsed === "object") {
          return { ...DEFAULT_PREFS, ...parsed };
        }
      } catch {
        // Ignore malformed preferences.
      }
      return { ...DEFAULT_PREFS };
    }

    function applyPrefs(prefs) {
      const htmlEl = doc.documentElement;
      if (prefs.font && prefs.font !== "default") htmlEl.dataset.font = prefs.font;
      else delete htmlEl.dataset.font;
      if (prefs.scale && prefs.scale !== "md") htmlEl.dataset.scale = prefs.scale;
      else delete htmlEl.dataset.scale;
      if (prefs.density && prefs.density !== "comfortable") htmlEl.dataset.density = prefs.density;
      else delete htmlEl.dataset.density;
      if (prefs.showTags === false) htmlEl.dataset.hideTags = "true";
      else delete htmlEl.dataset.hideTags;
      if (prefs.reduceMotion) htmlEl.dataset.reduceMotion = "true";
      else delete htmlEl.dataset.reduceMotion;

      doc.querySelectorAll("#setting-font-grid button").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.fontValue === (prefs.font || "default"));
        btn.setAttribute("aria-pressed", String(btn.dataset.fontValue === (prefs.font || "default")));
      });
      doc.querySelectorAll("#setting-scale button").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.scaleValue === (prefs.scale || "md"));
        btn.setAttribute("aria-pressed", String(btn.dataset.scaleValue === (prefs.scale || "md")));
      });
      doc.querySelectorAll("#setting-density button").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.densityValue === (prefs.density || "comfortable"));
        btn.setAttribute("aria-pressed", String(btn.dataset.densityValue === (prefs.density || "comfortable")));
      });
      const showTagsInput = doc.querySelector("#setting-show-tags");
      if (showTagsInput) showTagsInput.checked = prefs.showTags !== false;
      const reduceMotionInput = doc.querySelector("#setting-reduce-motion");
      if (reduceMotionInput) reduceMotionInput.checked = Boolean(prefs.reduceMotion);
    }

    let userPrefs = loadPrefs();
    function saveAndApplyPrefs(patch) {
      userPrefs = { ...userPrefs, ...patch };
      try {
        root.localStorage?.setItem(PREFS_STORAGE_KEY, JSON.stringify(userPrefs));
      } catch {
        // Ignore storage write errors.
      }
      applyPrefs(userPrefs);
    }

    const themeToggleBtn = doc.querySelector("#theme-toggle");
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener("click", () => {
        const currentResolved = resolveCurrentTheme();
        const target = currentResolved === "dark" ? "light" : "dark";
        const systemScheme = colorSchemeQuery.matches ? "dark" : "light";
        setThemePreference(target === systemScheme ? "system" : target);
      });
    }

    if (typeof colorSchemeQuery.addEventListener === "function") {
      colorSchemeQuery.addEventListener("change", () => applyTheme(getStoredTheme()));
    }
    if (typeof root.addEventListener === "function") {
      root.addEventListener("storage", (event) => {
        if (event.key === THEME_STORAGE_KEY) applyTheme(getStoredTheme());
        if (event.key === PREFS_STORAGE_KEY) {
          userPrefs = loadPrefs();
          applyPrefs(userPrefs);
        }
      });
    }

    const settingsBtn = doc.querySelector("#settings-button");
    const settingsBackdrop = doc.querySelector("#settings-backdrop");
    const settingsClose = doc.querySelector("#settings-close");
    if (settingsBtn && settingsBackdrop) {
      settingsBtn.addEventListener("click", () => {
        applyTheme(getStoredTheme());
        applyPrefs(userPrefs);
        settingsBackdrop.hidden = false;
        doc.body.style.overflow = "hidden";
        settingsClose?.focus();
      });
      settingsClose?.addEventListener("click", () => {
        settingsBackdrop.hidden = true;
        doc.body.style.overflow = "";
      });
      settingsBackdrop.addEventListener("click", (event) => {
        if (event.target === settingsBackdrop) {
          settingsBackdrop.hidden = true;
          doc.body.style.overflow = "";
        }
      });
      doc.querySelector("#setting-theme")?.addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-theme-value]");
        if (btn) setThemePreference(btn.dataset.themeValue);
      });
      doc.querySelector("#setting-font-grid")?.addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-font-value]");
        if (btn) saveAndApplyPrefs({ font: btn.dataset.fontValue });
      });
      doc.querySelector("#setting-scale")?.addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-scale-value]");
        if (btn) saveAndApplyPrefs({ scale: btn.dataset.scaleValue });
      });
      doc.querySelector("#setting-density")?.addEventListener("click", (event) => {
        const btn = event.target.closest("button[data-density-value]");
        if (btn) saveAndApplyPrefs({ density: btn.dataset.densityValue });
      });
      doc.querySelector("#setting-show-tags")?.addEventListener("change", (event) => {
        saveAndApplyPrefs({ showTags: Boolean(event.target.checked) });
      });
      doc.querySelector("#setting-reduce-motion")?.addEventListener("change", (event) => {
        saveAndApplyPrefs({ reduceMotion: Boolean(event.target.checked) });
      });
      doc.querySelector("#settings-reset")?.addEventListener("click", () => {
        setThemePreference("system");
        saveAndApplyPrefs({ ...DEFAULT_PREFS });
        showToast("Đã khôi phục cài đặt mặc định");
      });
    }

    // --- Bootstrap ---
    applyTheme(getStoredTheme());
    applyPrefs(userPrefs);
    loadGuestData();
    doc.querySelector("#auth-form").elements.displayName.required = false;
    updateAccountUI(null);
    renderCampusHeader();
    renderPlanner();

    campusesInitPromise = configureCampuses().catch((error) => {
      if (!error.backendUnavailable) showToast(error.message || "Không thể tải danh sách trường");
    });

    campusesInitPromise.finally(() => {
      fetchPlacesForCampus();
    });

    apiClient.initializeAuth().catch((error) => {
      showToast(error.message || "Không thể khôi phục phiên UniGo");
    });
  }

  if (typeof root.document !== "undefined" && root.document?.querySelector?.("#places-grid")) {
    initBrowserApp();
  }
})(globalThis);
