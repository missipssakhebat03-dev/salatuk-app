import { useState, useEffect, useCallback, useRef, useMemo, memo } from "react";

// إحداثيات الكعبة المشرفة
const KAABA_LAT = 21.422487;
const KAABA_LNG = 39.826206;

const INITIAL_COORDS = {
  lat: KAABA_LAT,
  lng: KAABA_LNG,
  label: "مكة المكرمة • Makkah",
};

const LAST_LOCATION_STORAGE_KEY = "salatuk_last_coords_v1";

// عتبة السحب العمودي القوي
const HARD_SWIPE_DISTANCE = 80;
const HARD_SWIPE_VELOCITY = 0.5;

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

function normalizeAngle(deg) {
  return ((deg % 360) + 360) % 360;
}

function getShortestSignedAngle(deg) {
  const normalized = normalizeAngle(deg);
  return normalized > 180 ? normalized - 360 : normalized;
}

function calculateBearing(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;

  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLon = toRad(lng2 - lng1);

  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);

  return normalizeAngle(toDeg(Math.atan2(y, x)));
}

function getCardinalArabic(bearing) {
  const dirs = [
    "شمال",
    "شمال شرق",
    "شرق",
    "جنوب شرق",
    "جنوب",
    "جنوب غرب",
    "غرب",
    "شمال غرب",
  ];
  const idx = Math.round(normalizeAngle(bearing) / 45) % 8;
  return dirs[idx];
}

function calculateQiblaBearing(lat, lng) {
  return calculateBearing(lat, lng, KAABA_LAT, KAABA_LNG);
}

// حساب المسافة بالكيلومتر بين نقطتين (Haversine)
function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(km) {
  if (km < 1) {
    return `${Math.round(km * 1000)} م`;
  }
  return `${km.toFixed(2)} كم`;
}

function formatWalkMinutes(km) {
  const mins = Math.max(1, Math.round((km / 4.8) * 60));
  return `${mins} د مشياً`;
}

function extractMasjidName(tags = {}, bearingDeg = 0) {
  const direct =
    tags["name:ar"] ||
    tags.name ||
    tags["name:kab"] ||
    tags["name:ber"] ||
    tags["name:fr"] ||
    tags["name:en"] ||
    tags.alt_name ||
    tags.loc_name ||
    tags.official_name;

  if (typeof direct === "string" && direct.trim()) {
    return {
      name: direct.trim(),
      isNamed: true,
    };
  }

  const area =
    tags["addr:neighbourhood"] ||
    tags["addr:suburb"] ||
    tags["addr:district"] ||
    tags["addr:street"] ||
    tags["addr:city"];

  const dirLabel = getCardinalArabic(bearingDeg);
  if (typeof area === "string" && area.trim()) {
    return {
      name: `مسجد (${area.trim()})`,
      isNamed: false,
    };
  }

  return {
    name: `مسجد جهة ${dirLabel}`,
    isNamed: false,
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8500) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function loadSavedLocation() {
  try {
    const raw = localStorage.getItem(LAST_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.lat === "number" &&
      typeof parsed?.lng === "number" &&
      !Number.isNaN(parsed.lat) &&
      !Number.isNaN(parsed.lng)
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        label:
          parsed.label || `${parsed.lat.toFixed(2)}°, ${parsed.lng.toFixed(2)}°`,
      };
    }
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
  return null;
}

function saveLocation(coordsObj) {
  try {
    localStorage.setItem(LAST_LOCATION_STORAGE_KEY, JSON.stringify(coordsObj));
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

async function getCapacitorPosition() {
  try {
    const cap = window?.Capacitor;
    if (
      !cap ||
      typeof cap.isNativePlatform !== "function" ||
      !cap.isNativePlatform()
    ) {
      return null;
    }
    const geoPlugin = cap?.Plugins?.Geolocation;
    if (!geoPlugin) return null;

    if (
      typeof geoPlugin.checkPermissions === "function" &&
      typeof geoPlugin.requestPermissions === "function"
    ) {
      const perms = await geoPlugin.checkPermissions();
      const fine = perms?.location;
      const coarse = perms?.coarseLocation;
      if (fine !== "granted" && coarse !== "granted") {
        const req = await geoPlugin.requestPermissions();
        if (req?.location !== "granted" && req?.coarseLocation !== "granted") {
          throw new Error("LOCATION_PERMISSION_DENIED");
        }
      }
    }

    if (typeof geoPlugin.getCurrentPosition === "function") {
      const pos = await geoPlugin.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      });
      if (pos?.coords) {
        return {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
      }
    }
  } catch (err) {
    if (err?.message === "LOCATION_PERMISSION_DENIED") {
      throw err;
    }
  }
  return null;
}

function getBrowserPosition(options) {
  return new Promise((resolve, reject) => {
    if (!navigator?.geolocation) {
      reject(new Error("NO_GEOLOCATION"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      (err) => reject(err),
      options
    );
  });
}

async function queryOverpassRadius(lat, lng, radiusMeters) {
  const query = `[out:json][timeout:18];
(
  nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusMeters},${lat},${lng});
  nwr["amenity"="mosque"](around:${radiusMeters},${lat},${lng});
  nwr["building"="mosque"](around:${radiusMeters},${lat},${lng});
  nwr["amenity"="place_of_worship"]["name"~"مسجد|mosquée|mosque|masjid",i](around:${radiusMeters},${lat},${lng});
);
out center 25;`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          body: query,
        },
        8000
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (Array.isArray(data?.elements)) {
        return data.elements;
      }
    } catch {
      // تجربة الخادم البديل التالي
    }
  }
  return null;
}

async function queryNominatimFallback(lat, lng, radiusKm) {
  const deltaLat = radiusKm / 111;
  const deltaLng = radiusKm / Math.max(0.25, 111 * Math.cos((lat * Math.PI) / 180));
  const viewbox = `${lng - deltaLng},${lat + deltaLat},${lng + deltaLng},${lat - deltaLat}`;

  const queries = ["mosque", "مسجد"];
  const collected = [];

  for (const q of queries) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=12&bounded=1&viewbox=${encodeURIComponent(
        viewbox
      )}&q=${encodeURIComponent(q)}`;
      const res = await fetchWithTimeout(
        url,
        { headers: { Accept: "application/json" } },
        7500
      );
      if (!res.ok) continue;
      const rows = await res.json();
      if (Array.isArray(rows)) {
        for (const r of rows) {
          const rLat = Number(r.lat);
          const rLng = Number(r.lon);
          if (Number.isNaN(rLat) || Number.isNaN(rLng)) continue;
          const title = (r.display_name || "").split(",")[0]?.trim() || "مسجد";
          collected.push({
            id: `nom-${r.place_id || `${rLat}_${rLng}`}`,
            lat: rLat,
            lon: rLng,
            tags: { name: title },
          });
        }
      }
    } catch {
      // تجاهل خطأ استعلام احتياطي واحد
    }
  }

  return collected;
}

const COMPASS_TICKS = Array.from({ length: 24 }, (_, idx) => idx * 15);

const MasjidRow = memo(function MasjidRow({ masjid, isSelected, onSelect }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(masjid.id)}
      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border text-right ${
        isSelected
          ? "bg-emerald-500/20 border-emerald-400/50 text-white"
          : "bg-slate-900/80 hover:bg-slate-800/80 border-white/10 text-slate-200"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold shrink-0 ${
            isSelected
              ? "bg-emerald-400 text-slate-950"
              : "bg-white/[0.08] text-emerald-300"
          }`}
        >
          {masjid.index}
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold truncate">{masjid.name}</p>
          <p className="text-[9px] text-slate-400 truncate">
            {masjid.directionLabel} • {formatWalkMinutes(masjid.distKm)}
          </p>
        </div>
      </div>

      <span
        dir="ltr"
        className="font-mono text-[10px] font-bold text-emerald-300 shrink-0"
      >
        {formatDistance(masjid.distKm)}
      </span>
    </button>
  );
});

export default function HomePage({
  locationCoords,
  onRequestGps,
  onLocationChange,
  screen,
  isCompact,
}) {
  const initialLoc = locationCoords || loadSavedLocation() || INITIAL_COORDS;
  const [coords, setCoords] = useState(initialLoc);
  const [qiblaBearing, setQiblaBearing] = useState(() =>
    calculateQiblaBearing(initialLoc.lat, initialLoc.lng)
  );

  // اتجاه الجهاز بالدرجات (0..359) للتحديث النصي الخفيف فقط
  const [heading, setHeading] = useState(0);

  const targetHeadingRef = useRef(0);
  const smoothedHeadingRef = useRef(0);
  const continuousPointerRef = useRef(
    calculateQiblaBearing(initialLoc.lat, initialLoc.lng)
  );
  const qiblaRef = useRef(calculateQiblaBearing(initialLoc.lat, initialLoc.lng));
  const hasAbsoluteSensorRef = useRef(false);
  const needleRef = useRef(null);
  const verticalTrackRef = useRef(null);
  const gestureRafRef = useRef(null);

  useEffect(() => {
    qiblaRef.current = qiblaBearing;
  }, [qiblaBearing]);

  const [gpsStatus, setGpsStatus] = useState(
    locationCoords ? "متزامن مع GPS" : "بانتظار تحديد الموقع..."
  );
  const [sensorActive, setSensorActive] = useState(false);

  // البحث العالمي بالمدينة أو الدولة
  const [cityQuery, setCityQuery] = useState("");
  const [searchingCity, setSearchingCity] = useState(false);

  // حالة نظام البحث عن المساجد القريبة (Masjid Finder)
  const [masjids, setMasjids] = useState([]);
  const [loadingMasjids, setLoadingMasjids] = useState(false);
  const [selectedMasjidId, setSelectedMasjidId] = useState(null);
  const [masjidSourceNote, setMasjidSourceNote] = useState("نطاق 5 كم");

  // 0 = الجزء الأول (الآية + البوصلة) | 1 = الجزء الثاني (Masjid Finder + Mini Map)
  const [activePart, setActivePart] = useState(0);
  const [stageHeight, setStageHeight] = useState(() =>
    typeof window !== "undefined"
      ? Math.max(260, window.innerHeight - 220)
      : 430
  );

  const stageRef = useRef(null);
  const activePartRef = useRef(0);
  const stageHeightRef = useRef(stageHeight);
  const gestureRef = useRef({
    active: false,
    startY: 0,
    startTime: 0,
    lastY: 0,
    currentDelta: 0,
  });

  useEffect(() => {
    activePartRef.current = activePart;
  }, [activePart]);

  useEffect(() => {
    stageHeightRef.current = stageHeight;
  }, [stageHeight]);

  const applyVerticalTransform = useCallback((deltaY = 0, animate = true) => {
    const el = verticalTrackRef.current;
    if (!el) return;
    const baseY = activePartRef.current === 0 ? 0 : -stageHeightRef.current;
    el.style.transition = animate
      ? "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)"
      : "none";
    el.style.transform = `translate3d(0, ${baseY + deltaY}px, 0)`;
  }, []);

  useEffect(() => {
    if (gestureRef.current.active) return;
    applyVerticalTransform(0, true);
  }, [activePart, stageHeight, applyVerticalTransform]);

  useEffect(() => {
    return () => {
      if (gestureRafRef.current) {
        cancelAnimationFrame(gestureRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const syncStageHeight = () => {
      if (!stageRef.current) return;
      const h = stageRef.current.clientHeight;
      if (h > 180) {
        setStageHeight((prev) => (Math.abs(prev - h) > 1 ? h : prev));
      }
    };

    syncStageHeight();

    let observer;
    if (typeof ResizeObserver !== "undefined" && stageRef.current) {
      observer = new ResizeObserver(syncStageHeight);
      observer.observe(stageRef.current);
    }

    window.addEventListener("resize", syncStageHeight);
    window.addEventListener("orientationchange", syncStageHeight);

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", syncStageHeight);
      window.removeEventListener("orientationchange", syncStageHeight);
    };
  }, [screen?.width, screen?.height]);

  // حلقة تنعيم 60+ fps بتحديث مباشر لـ DOM الإبرة لتجنب إعادة تصيير شجرة React كل إطار
  useEffect(() => {
    let rafId;
    let lastShownHeading = -1;

    if (needleRef.current) {
      needleRef.current.style.transform = `rotate(${continuousPointerRef.current}deg)`;
    }

    const tick = () => {
      const currentHeading = smoothedHeadingRef.current;
      const targetHeading = targetHeadingRef.current;
      const headingDiff = getShortestSignedAngle(targetHeading - currentHeading);

      const nextHeading =
        Math.abs(headingDiff) < 0.08
          ? targetHeading
          : normalizeAngle(currentHeading + headingDiff * 0.28);

      smoothedHeadingRef.current = nextHeading;

      const desiredPointerMod = normalizeAngle(qiblaRef.current - nextHeading);
      const currentPointerMod = normalizeAngle(continuousPointerRef.current);
      const pointerDelta = getShortestSignedAngle(
        desiredPointerMod - currentPointerMod
      );
      const nextContinuousPointer = continuousPointerRef.current + pointerDelta;

      if (Math.abs(pointerDelta) > 0.03) {
        continuousPointerRef.current = nextContinuousPointer;
        if (needleRef.current) {
          needleRef.current.style.transform = `rotate(${nextContinuousPointer.toFixed(
            2
          )}deg)`;
        }
      }

      const roundedHeading = Math.round(nextHeading);
      if (roundedHeading !== lastShownHeading) {
        lastShownHeading = roundedHeading;
        setHeading(nextHeading);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const buildRankedMasjids = useCallback((lat, lng, elements, radiusMeters) => {
    const seenKeys = new Set();
    return elements
      .map((el, idx) => {
        const mLat = el.lat ?? el.center?.lat;
        const mLng = el.lon ?? el.center?.lon;
        if (typeof mLat !== "number" || typeof mLng !== "number") return null;

        const dist = distanceKm(lat, lng, mLat, mLng);
        const bearing = calculateBearing(lat, lng, mLat, mLng);
        const { name, isNamed } = extractMasjidName(el.tags || {}, bearing);

        const dedupeKey = `${name.trim().toLowerCase()}_${mLat.toFixed(
          3
        )}_${mLng.toFixed(3)}`;
        if (seenKeys.has(dedupeKey)) return null;
        seenKeys.add(dedupeKey);

        return {
          id: String(el.id ?? `m-${radiusMeters}-${idx}`),
          name,
          isNamed,
          bearing,
          directionLabel: getCardinalArabic(bearing),
          lat: mLat,
          lng: mLng,
          distKm: dist,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (a.isNamed !== b.isNamed) return a.isNamed ? -1 : 1;
        return a.distKm - b.distKm;
      })
      .slice(0, 10);
  }, []);

  const fetchNearbyMasjids = useCallback(
    async (lat, lng) => {
      setLoadingMasjids(true);
      const radiiMeters = [5000, 15000, 30000];

      try {
        let hadNetworkResponse = false;

        for (const radius of radiiMeters) {
          const elements = await queryOverpassRadius(lat, lng, radius);
          if (!Array.isArray(elements)) continue;
          hadNetworkResponse = true;

          const parsed = buildRankedMasjids(lat, lng, elements, radius);
          if (parsed.length > 0) {
            setMasjids(parsed);
            setSelectedMasjidId(parsed[0].id);
            setMasjidSourceNote(
              `نطاق ${Math.round(radius / 1000)} كم • ${parsed.length} مساجد`
            );
            return;
          }
        }

        // محاولة احتياطية عبر Nominatim إذا لم تُرجع Overpass نتائج أو تعطّلت
        for (const radiusKm of [10, 30]) {
          const fallbackElements = await queryNominatimFallback(
            lat,
            lng,
            radiusKm
          );
          const parsedFallback = buildRankedMasjids(
            lat,
            lng,
            fallbackElements,
            radiusKm * 1000
          );
          if (parsedFallback.length > 0) {
            setMasjids(parsedFallback);
            setSelectedMasjidId(parsedFallback[0].id);
            setMasjidSourceNote(
              `نطاق ${radiusKm} كم • ${parsedFallback.length} مساجد`
            );
            return;
          }
        }

        setMasjids([]);
        setSelectedMasjidId(null);
        setMasjidSourceNote(
          hadNetworkResponse
            ? "لا توجد مساجد مسجلة حتى 30 كم"
            : "تعذر الوصول لخوادم الخريطة حالياً"
        );
      } catch {
        setMasjids([]);
        setSelectedMasjidId(null);
        setMasjidSourceNote("تعذر جلب المساجد (تحقق من الاتصال)");
      } finally {
        setLoadingMasjids(false);
      }
    },
    [buildRankedMasjids]
  );

  const applyLocationCoords = useCallback(
    (lat, lng, label, statusText, persist = true, notifyParent = true) => {
      const nextCoords = { lat, lng, label };
      setCoords(nextCoords);
      setQiblaBearing(calculateQiblaBearing(lat, lng));
      if (statusText) setGpsStatus(statusText);
      if (persist) saveLocation(nextCoords);
      fetchNearbyMasjids(lat, lng);
      if (notifyParent) {
        onLocationChange?.({ lat, lng, label });
      }
    },
    [fetchNearbyMasjids, onLocationChange]
  );

  useEffect(() => {
    if (
      !locationCoords ||
      typeof locationCoords.lat !== "number" ||
      typeof locationCoords.lng !== "number"
    ) {
      return;
    }
    const label =
      locationCoords.label ||
      `${locationCoords.lat.toFixed(2)}°, ${locationCoords.lng.toFixed(2)}°`;
    applyLocationCoords(
      locationCoords.lat,
      locationCoords.lng,
      label,
      "متزامن مع GPS",
      true,
      false
    );
  }, [locationCoords, applyLocationCoords]);

  const requestLocation = useCallback(async () => {
    if (onRequestGps) {
      setGpsStatus("جاري تحديد موقعك عبر GPS...");
      const res = await onRequestGps();
      if (!res) {
        setGpsStatus(
          "تعذر الوصول لـ GPS — استخدم البحث بالمدينة أو تأكد من تفعيل الموقع"
        );
      }
      return;
    }

    setGpsStatus("جاري تحديد موقعك عبر GPS...");

    try {
      const capPos = await getCapacitorPosition();
      if (capPos) {
        const { latitude, longitude } = capPos;
        applyLocationCoords(
          latitude,
          longitude,
          `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`,
          "تم تحديد الموقع عبر GPS"
        );
        return;
      }
    } catch (err) {
      if (err?.message === "LOCATION_PERMISSION_DENIED") {
        const fallback = loadSavedLocation() || INITIAL_COORDS;
        setGpsStatus(
          "تم رفض صلاحية الموقع — فعّلها من الإعدادات أو ابحث بمدينة"
        );
        applyLocationCoords(
          fallback.lat,
          fallback.lng,
          fallback.label,
          null,
          false
        );
        return;
      }
    }

    try {
      const highAccPos = await getBrowserPosition({
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 30000,
      });
      const { latitude, longitude } = highAccPos;
      applyLocationCoords(
        latitude,
        longitude,
        `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`,
        "تم تحديد الموقع عبر GPS"
      );
      return;
    } catch {
      // محاولة احتياطية سريعة بدقة قياسية
    }

    try {
      const lowAccPos = await getBrowserPosition({
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 300000,
      });
      const { latitude, longitude } = lowAccPos;
      applyLocationCoords(
        latitude,
        longitude,
        `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`,
        "تم تحديد الموقع تقريبياً"
      );
      return;
    } catch {
      const fallback = loadSavedLocation() || INITIAL_COORDS;
      setGpsStatus(
        "تعذر الوصول لـ GPS — استخدم البحث بالمدينة أو تأكد من تفعيل الموقع"
      );
      applyLocationCoords(
        fallback.lat,
        fallback.lng,
        fallback.label,
        null,
        false
      );
    }
  }, [onRequestGps, applyLocationCoords]);

  useEffect(() => {
    if (onRequestGps) return;
    requestLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onRequestGps]);

  const handleCitySearch = async (e) => {
    e?.preventDefault?.();
    const q = cityQuery.trim();
    if (!q) return;

    setSearchingCity(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        q
      )}`;
      const res = await fetchWithTimeout(
        url,
        { headers: { Accept: "application/json" } },
        8000
      );
      if (!res.ok) {
        setGpsStatus("تعذر البحث عن المدينة حالياً");
        return;
      }
      const results = await res.json();
      const first = Array.isArray(results) ? results[0] : null;
      const lat = first ? Number(first.lat) : NaN;
      const lng = first ? Number(first.lon) : NaN;

      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        const shortLabel =
          (first.display_name || q).split(",").slice(0, 2).join(", ").trim() ||
          q;
        applyLocationCoords(
          lat,
          lng,
          shortLabel,
          "موقع محدد بالبحث",
          true,
          true
        );
      } else {
        setGpsStatus("لم يتم العثور على الموقع المطلوب");
      }
    } catch {
      setGpsStatus("تعذر إتمام البحث عن الموقع");
    } finally {
      setSearchingCity(false);
    }
  };

  useEffect(() => {
    const extractHeading = (event, isAbsoluteEvent) => {
      if (
        typeof event.webkitCompassHeading === "number" &&
        !Number.isNaN(event.webkitCompassHeading)
      ) {
        return normalizeAngle(event.webkitCompassHeading);
      }

      if (typeof event.alpha !== "number" || Number.isNaN(event.alpha)) {
        return null;
      }

      if (
        !isAbsoluteEvent &&
        event.absolute !== true &&
        hasAbsoluteSensorRef.current
      ) {
        return null;
      }

      const screenAngle =
        typeof window.screen?.orientation?.angle === "number"
          ? window.screen.orientation.angle
          : typeof window.orientation === "number"
          ? window.orientation
          : 0;

      return normalizeAngle(360 - event.alpha + screenAngle);
    };

    const onAbsolute = (event) => {
      const deg = extractHeading(event, true);
      if (deg === null) return;
      hasAbsoluteSensorRef.current = true;
      setSensorActive(true);
      targetHeadingRef.current = deg;
    };

    const onRelativeOrDevice = (event) => {
      const isAbs = event.absolute === true;
      const deg = extractHeading(event, isAbs);
      if (deg === null) return;
      if (isAbs) hasAbsoluteSensorRef.current = true;
      setSensorActive(true);
      targetHeadingRef.current = deg;
    };

    window.addEventListener("deviceorientationabsolute", onAbsolute, {
      passive: true,
      capture: true,
    });
    window.addEventListener("deviceorientation", onRelativeOrDevice, {
      passive: true,
      capture: true,
    });

    return () => {
      window.removeEventListener("deviceorientationabsolute", onAbsolute, true);
      window.removeEventListener(
        "deviceorientation",
        onRelativeOrDevice,
        true
      );
    };
  }, []);

  const enableIosCompass = async () => {
    if (
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      try {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission === "granted") {
          setSensorActive(true);
        }
      } catch {
        // تجاهل في حال الرفض
      }
    }
  };

  const switchPart = useCallback(
    (nextIdx) => {
      if (gestureRafRef.current) {
        cancelAnimationFrame(gestureRafRef.current);
        gestureRafRef.current = null;
      }
      activePartRef.current = nextIdx;
      gestureRef.current.active = false;
      gestureRef.current.currentDelta = 0;
      setActivePart(nextIdx);
      applyVerticalTransform(0, true);
    },
    [applyVerticalTransform]
  );

  const scheduleVerticalFrame = useCallback(
    (delta) => {
      if (gestureRafRef.current) {
        cancelAnimationFrame(gestureRafRef.current);
      }
      gestureRafRef.current = requestAnimationFrame(() => {
        gestureRafRef.current = null;
        if (!gestureRef.current.active) return;
        applyVerticalTransform(delta, false);
      });
    },
    [applyVerticalTransform]
  );

  const beginGesture = (clientY, targetEl) => {
    const tag = targetEl?.tagName;
    if (
      tag === "INPUT" ||
      tag === "BUTTON" ||
      tag === "LABEL" ||
      tag === "A" ||
      targetEl?.closest?.("[data-masjid-list]")
    ) {
      return;
    }

    if (gestureRafRef.current) {
      cancelAnimationFrame(gestureRafRef.current);
      gestureRafRef.current = null;
    }

    gestureRef.current = {
      active: true,
      startY: clientY,
      startTime: performance.now(),
      lastY: clientY,
      currentDelta: 0,
    };
    applyVerticalTransform(0, false);
  };

  const moveGesture = useCallback(
    (clientY) => {
      if (!gestureRef.current.active) return;
      gestureRef.current.lastY = clientY;
      const deltaY = clientY - gestureRef.current.startY;
      const clamped = Math.max(-90, Math.min(90, deltaY * 0.6));
      gestureRef.current.currentDelta = clamped;
      scheduleVerticalFrame(clamped);
    },
    [scheduleVerticalFrame]
  );

  const endGesture = useCallback(
    (finalClientY) => {
      if (!gestureRef.current.active) return;
      if (gestureRafRef.current) {
        cancelAnimationFrame(gestureRafRef.current);
        gestureRafRef.current = null;
      }

      const endY =
        typeof finalClientY === "number"
          ? finalClientY
          : gestureRef.current.lastY;
      const deltaY = endY - gestureRef.current.startY;
      const elapsed = Math.max(
        1,
        performance.now() - gestureRef.current.startTime
      );
      const velocity = Math.abs(deltaY) / elapsed;
      const currentPart = activePartRef.current;

      gestureRef.current.active = false;
      gestureRef.current.currentDelta = 0;

      const qualifiesAsHardSwipe =
        Math.abs(deltaY) >= HARD_SWIPE_DISTANCE ||
        (Math.abs(deltaY) >= 42 && velocity >= HARD_SWIPE_VELOCITY);

      if (qualifiesAsHardSwipe && deltaY < 0 && currentPart === 0) {
        switchPart(1);
        return;
      }

      if (qualifiesAsHardSwipe && deltaY > 0 && currentPart === 1) {
        switchPart(0);
        return;
      }

      applyVerticalTransform(0, true);
    },
    [applyVerticalTransform, switchPart]
  );

  useEffect(() => {
    const onMouseMove = (e) => moveGesture(e.clientY);
    const onMouseUp = (e) => endGesture(e.clientY);

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseup", onMouseUp, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [moveGesture, endGesture]);

  const signedDelta = getShortestSignedAngle(qiblaBearing - heading);
  const isAligned = Math.abs(signedDelta) <= 4;

  const compactMode = Boolean(
    isCompact || screen?.isCompact || stageHeight < 390
  );
  const compassSize = Math.max(
    148,
    Math.min(240, Math.round(stageHeight * (compactMode ? 0.42 : 0.48)))
  );
  const radarSize = Math.max(
    118,
    Math.min(166, Math.round(stageHeight * (compactMode ? 0.28 : 0.34)))
  );

  const mappedMasjids = useMemo(() => {
    if (!masjids.length) return [];
    const maxDist = Math.max(0.6, ...masjids.map((m) => m.distKm));
    const maxRadiusPx = 68;

    return masjids.map((m, i) => {
      const rad = ((m.bearing - 90) * Math.PI) / 180;
      const ratio = Math.min(1, m.distKm / maxDist);
      const r = 18 + ratio * (maxRadiusPx - 18);

      const x = 100 + r * Math.cos(rad);
      const y = 100 + r * Math.sin(rad);
      const shortLabel = m.name
        .replace(/^مسجد\s+/u, "")
        .split("•")[0]
        .trim()
        .slice(0, 12);

      return {
        ...m,
        index: i + 1,
        shortLabel: shortLabel || `#${i + 1}`,
        mapX: x,
        mapY: y,
      };
    });
  }, [masjids]);

  const activeMasjid =
    mappedMasjids.find((m) => m.id === selectedMasjidId) ||
    mappedMasjids[0] ||
    null;

  return (
    <div
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        beginGesture(e.clientY, e.target);
      }}
      onTouchStart={(e) => {
        const t = e.touches?.[0];
        if (t) beginGesture(t.clientY, e.target);
      }}
      onTouchMove={(e) => {
        const t = e.touches?.[0];
        if (t) moveGesture(t.clientY);
      }}
      onTouchEnd={(e) => {
        const t = e.changedTouches?.[0];
        endGesture(t?.clientY);
      }}
      className="h-full w-full min-w-0 flex flex-col gap-1.5 cursor-grab active:cursor-grabbing select-none overflow-hidden"
    >
      {/* شريط علوي بأسهم واضحة لاتجاه السحب */}
      <div className="shrink-0 flex items-center justify-between px-3 py-1 rounded-full bg-slate-900/90 border border-white/10 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 shrink-0 rounded-full ${
              activePart === 0 ? "bg-emerald-400" : "bg-slate-600"
            }`}
          />
          <span className="font-semibold text-slate-200 text-[11px] truncate">
            {activePart === 0
              ? "الجزء 1: الآية والبوصلة"
              : "الجزء 2: أقرب المساجد"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => switchPart(activePart === 0 ? 1 : 0)}
          className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35 font-bold text-[11px] shrink-0"
        >
          {activePart === 0 ? (
            <>
              <span>اسحب للأعلى</span>
              <span className="text-sm leading-none">↑</span>
            </>
          ) : (
            <>
              <span>اسحب للأسفل</span>
              <span className="text-sm leading-none">↓</span>
            </>
          )}
        </button>
      </div>

      {/* مسرح الجزأين المتصل */}
      <div
        ref={stageRef}
        className="flex-1 min-h-0 w-full relative overflow-hidden rounded-3xl"
      >
        <div
          ref={verticalTrackRef}
          style={{
            transform: `translate3d(0, ${
              activePart === 0 ? 0 : -stageHeight
            }px, 0)`,
            willChange: "transform",
          }}
          className="w-full"
        >
          {/* الجزء الأول: الآية المكبّرة وبوصلة القبلة المطوّرة */}
          <section
            style={{ height: `${stageHeight}px` }}
            className="flex flex-col justify-between gap-1.5"
          >
            {/* بطاقة الآية الكريمة */}
            <div
              className={`shrink-0 bg-slate-900/90 border border-emerald-300/20 rounded-2xl px-3 text-center shadow-lg ${
                compactMode ? "py-1.5" : "px-3.5 py-2"
              }`}
            >
              <p className="text-[10px] text-emerald-400 font-semibold leading-tight mb-0.5">
                سورة النساء • آية 103
              </p>
              <p
                className={`${
                  compactMode ? "text-base" : "text-lg sm:text-xl"
                } font-black leading-snug text-white tracking-wide`}
              >
                ﴿ إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا ﴾
              </p>
            </div>

            {/* بطاقة بوصلة القبلة الاحترافية */}
            <div
              className={`flex-1 min-h-0 border rounded-2xl px-3 py-2.5 text-center shadow-xl flex flex-col justify-between ${
                isAligned
                  ? "bg-emerald-950/75 border-emerald-400/50"
                  : "bg-slate-900/90 border-white/15"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                <span className="truncate">{gpsStatus}</span>
                <button
                  type="button"
                  onClick={requestLocation}
                  className="px-2 py-0.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-emerald-300 border border-white/10 shrink-0"
                >
                  تحديث GPS
                </button>
              </div>

              <div className="leading-tight">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <h2 className="text-xs font-extrabold text-emerald-300">
                    بوصلة القبلة
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                      isAligned
                        ? "bg-emerald-400/25 text-emerald-200 border-emerald-300/45"
                        : "bg-white/[0.05] text-slate-300 border-white/10"
                    }`}
                  >
                    {isAligned
                      ? "باتجاه القبلة ✓"
                      : signedDelta > 0
                      ? `يميناً ${Math.round(Math.abs(signedDelta))}°`
                      : `يساراً ${Math.round(Math.abs(signedDelta))}°`}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                  القبلة:{" "}
                  <span className="font-mono text-emerald-200">
                    {qiblaBearing.toFixed(1)}°
                  </span>{" "}
                  - <span className="text-slate-300">{coords.label}</span>
                </p>
              </div>

              {/* قرص البوصلة */}
              <div className="flex-1 min-h-0 flex items-center justify-center py-1">
                <div
                  style={{ width: `${compassSize}px`, height: `${compassSize}px` }}
                  className={`relative rounded-full bg-gradient-to-b from-slate-800/95 via-slate-900 to-slate-950 border-2 flex items-center justify-center shrink-0 ${
                    isAligned
                      ? "border-emerald-300/85 ring-4 ring-emerald-400/20"
                      : "border-white/25"
                  }`}
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="pointer-events-none absolute inset-0 w-full h-full"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      r="46.5"
                      fill="none"
                      stroke="rgba(255,255,255,0.14)"
                      strokeWidth="0.7"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="36"
                      fill="none"
                      stroke="rgba(52,211,153,0.12)"
                      strokeDasharray="1.5 2.5"
                      strokeWidth="0.6"
                    />
                    {COMPASS_TICKS.map((deg) => {
                      const isMajor = deg % 90 === 0;
                      const isMid = deg % 45 === 0 && !isMajor;
                      const r1 = isMajor ? 40 : isMid ? 42 : 44;
                      const r2 = 46.5;
                      const rad = ((deg - 90) * Math.PI) / 180;
                      const x1 = 50 + r1 * Math.cos(rad);
                      const y1 = 50 + r1 * Math.sin(rad);
                      const x2 = 50 + r2 * Math.cos(rad);
                      const y2 = 50 + r2 * Math.sin(rad);
                      return (
                        <line
                          key={deg}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={
                            isMajor
                              ? "rgba(52,211,153,0.9)"
                              : isMid
                              ? "rgba(255,255,255,0.5)"
                              : "rgba(255,255,255,0.22)"
                          }
                          strokeWidth={isMajor ? "1.6" : isMid ? "1.0" : "0.65"}
                        />
                      );
                    })}
                  </svg>

                  <span className="absolute top-2.5 text-[11px] font-extrabold text-emerald-300">
                    شمال
                  </span>
                  <span className="absolute bottom-2.5 text-[10px] font-bold text-slate-400">
                    جنوب
                  </span>
                  <span className="absolute right-2.5 text-[10px] font-bold text-slate-400">
                    شرق
                  </span>
                  <span className="absolute left-2.5 text-[10px] font-bold text-slate-400">
                    غرب
                  </span>

                  {/* إبرة القبلة بتحديث مباشر 60+ fps */}
                  <div
                    ref={needleRef}
                    style={{
                      transform: `rotate(${continuousPointerRef.current}deg)`,
                      willChange: "transform",
                    }}
                    className="absolute inset-0 flex items-start justify-center pointer-events-none"
                  >
                    <div className="mt-[13%] flex flex-col items-center">
                      <div
                        className={`w-0 h-0 border-l-[10px] border-l-transparent border-r-[10px] border-r-transparent border-b-[24px] ${
                          isAligned
                            ? "border-b-emerald-300"
                            : "border-b-emerald-400"
                        }`}
                      />
                      <div
                        className="w-1.5 rounded-full bg-gradient-to-b from-emerald-300 via-emerald-500/75 to-transparent"
                        style={{ height: `${Math.round(compassSize * 0.24)}px` }}
                      />
                    </div>
                  </div>

                  {/* المحور المركزي للبوصلة */}
                  <div className="relative z-10 w-6 h-6 rounded-full bg-slate-900 border-2 border-emerald-400 flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-emerald-300" />
                  </div>
                </div>
              </div>

              {!sensorActive && (
                <button
                  type="button"
                  onClick={enableIosCompass}
                  className="shrink-0 w-full py-1.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 text-[10px] font-semibold truncate"
                >
                  تفعيل مستشعر البوصلة (حرّك الجهاز على شكل 8 للمعايرة)
                </button>
              )}
            </div>

            {/* سهم للأعلى للانتقال للجزء الثاني */}
            <div className="shrink-0 flex items-center justify-center gap-1.5 text-[11px] text-emerald-300/90 leading-none py-0.5">
              <span>↑</span>
              <span>اسحب بقوة للأعلى</span>
            </div>
          </section>

          {/* الجزء الثاني: نظام البحث عن المساجد القريبة */}
          <section
            style={{ height: `${stageHeight}px` }}
            className="flex flex-col justify-between gap-1.5"
          >
            {/* مؤشر علوي بسهم للأسفل للعودة للجزء الأول */}
            <div className="shrink-0 flex items-center justify-center gap-1.5 text-[11px] text-emerald-300/90 leading-none py-0.5">
              <span>↓</span>
              <span>اسحب بقوة للأسفل للعودة</span>
            </div>

            <div className="flex-1 min-h-0 bg-slate-900/90 border border-emerald-400/20 rounded-3xl p-3 shadow-xl flex flex-col gap-2 overflow-hidden">
              {/* ترويسة المساجد + زر التحديث */}
              <div className="shrink-0 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
                    <h2 className="text-xs font-extrabold text-emerald-300 truncate">
                      المساجد القريبة
                    </h2>
                  </div>
                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                    {masjidSourceNote} • {coords.label}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => fetchNearbyMasjids(coords.lat, coords.lng)}
                  className="px-2.5 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-400/30 text-[10px] font-bold shrink-0"
                >
                  {loadingMasjids ? "جاري البحث..." : "تحديث ↻"}
                </button>
              </div>

              {/* شريط البحث عن مدينة */}
              <form onSubmit={handleCitySearch} className="shrink-0 flex gap-1.5">
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="مدينة أو ولاية (مثال: Boumerdes, Algiers, Tizi Ouzou)..."
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/10 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/60"
                />
                <button
                  type="submit"
                  disabled={searchingCity}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-[10px] font-extrabold text-emerald-100 shrink-0"
                >
                  {searchingCity ? "..." : "بحث"}
                </button>
              </form>

              {/* قسم الرادار + تفاصيل المسجد المحدد */}
              <div className="shrink-0 rounded-2xl bg-slate-950/70 border border-white/10 p-2.5 flex items-center gap-3">
                <div
                  style={{ width: `${radarSize}px`, height: `${radarSize}px` }}
                  className="shrink-0 rounded-full bg-slate-950 border border-emerald-400/25 relative flex items-center justify-center overflow-hidden"
                >
                  <svg
                    viewBox="0 0 200 200"
                    className="w-full h-full"
                    aria-label="رادار اتجاه المساجد القريبة"
                  >
                    <circle
                      cx="100"
                      cy="100"
                      r="38"
                      fill="none"
                      stroke="rgba(52,211,153,0.14)"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <circle
                      cx="100"
                      cy="100"
                      r="68"
                      fill="none"
                      stroke="rgba(52,211,153,0.22)"
                      strokeWidth="1"
                    />
                    <line
                      x1="100"
                      y1="14"
                      x2="100"
                      y2="186"
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="0.9"
                    />
                    <line
                      x1="14"
                      y1="100"
                      x2="186"
                      y2="100"
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="0.9"
                    />

                    {activeMasjid && (
                      <line
                        x1="100"
                        y1="100"
                        x2={activeMasjid.mapX}
                        y2={activeMasjid.mapY}
                        stroke="rgba(52,211,153,0.75)"
                        strokeWidth="1.8"
                        strokeDasharray="3 2"
                      />
                    )}

                    {mappedMasjids.map((m) => {
                      const isSelected = activeMasjid?.id === m.id;
                      return (
                        <g
                          key={m.id}
                          onClick={() => setSelectedMasjidId(m.id)}
                          className="cursor-pointer"
                        >
                          {isSelected && (
                            <circle
                              cx={m.mapX}
                              cy={m.mapY}
                              r="13"
                              fill="rgba(52,211,153,0.24)"
                            />
                          )}
                          <circle
                            cx={m.mapX}
                            cy={m.mapY}
                            r={isSelected ? "7.5" : "5.5"}
                            fill={isSelected ? "#34d399" : "#f59e0b"}
                            stroke="#020617"
                            strokeWidth="1.5"
                          />
                          <text
                            x={m.mapX}
                            y={m.mapY - 9}
                            textAnchor="middle"
                            fontSize="8.5"
                            fontWeight="700"
                            fill={isSelected ? "#a7f3d0" : "#e2e8f0"}
                          >
                            {m.index}
                          </text>
                        </g>
                      );
                    })}

                    <circle
                      cx="100"
                      cy="100"
                      r="9"
                      fill="rgba(56,189,248,0.25)"
                    />
                    <circle
                      cx="100"
                      cy="100"
                      r="5"
                      fill="#38bdf8"
                      stroke="#020617"
                      strokeWidth="1.5"
                    />
                  </svg>
                </div>

                {/* بطاقة المسجد المختار */}
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 text-right">
                  {activeMasjid ? (
                    <>
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold">
                            #{activeMasjid.index}
                          </span>
                          <span className="text-[10px] text-slate-400 truncate">
                            {activeMasjid.directionLabel} •{" "}
                            {formatWalkMinutes(activeMasjid.distKm)}
                          </span>
                        </div>
                        <p className="text-xs font-extrabold text-white leading-snug line-clamp-2">
                          {activeMasjid.name}
                        </p>
                        <p
                          dir="ltr"
                          className="text-[11px] font-mono text-emerald-300 font-semibold text-right"
                        >
                          {formatDistance(activeMasjid.distKm)}
                        </p>
                      </div>

                      <a
                        href={`https://www.google.com/maps/dir/?api=1&origin=${coords.lat},${coords.lng}&destination=${activeMasjid.lat},${activeMasjid.lng}&travelmode=walking`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 text-[10px] font-extrabold w-fit"
                      >
                        <span>فتح الاتجاهات</span>
                        <span>↗</span>
                      </a>
                    </>
                  ) : (
                    <div className="text-[11px] text-slate-400 leading-relaxed">
                      {loadingMasjids
                        ? "جاري فحص المساجد القريبة..."
                        : "اختر مدينة أو حدّث الموقع لعرض المساجد القريبة."}
                    </div>
                  )}
                </div>
              </div>

              {/* قائمة المساجد */}
              <div
                data-masjid-list="true"
                className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5 touch-pan-y"
              >
                {loadingMasjids ? (
                  <div className="h-full flex items-center justify-center text-[11px] text-slate-400">
                    جاري البحث عن المساجد القريبة...
                  </div>
                ) : mappedMasjids.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center px-3 text-[11px] text-slate-400">
                    {masjidSourceNote} — جرّب البحث باسم المدينة أو تحديث GPS.
                  </div>
                ) : (
                  mappedMasjids.map((m) => (
                    <MasjidRow
                      key={m.id}
                      masjid={m}
                      isSelected={activeMasjid?.id === m.id}
                      onSelect={setSelectedMasjidId}
                    />
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}