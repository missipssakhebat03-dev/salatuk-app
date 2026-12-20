import { useState, useEffect, useCallback, useRef, useMemo } from "react";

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
const HARD_SWIPE_DISTANCE = 85;
const HARD_SWIPE_VELOCITY = 0.55;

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

function lerpAngle(current, target, factor) {
  const diff = getShortestSignedAngle(target - current);
  return normalizeAngle(current + diff * factor);
}

function calculateQiblaBearing(lat, lng) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;

  const lat1 = toRad(lat);
  const lat2 = toRad(KAABA_LAT);
  const dLon = toRad(KAABA_LNG - lng);

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

  return normalizeAngle(toDeg(Math.atan2(y, x)));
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
        label: parsed.label || `${parsed.lat.toFixed(2)}°, ${parsed.lng.toFixed(2)}°`,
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
    if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) {
      return null;
    }
    const geoPlugin = cap?.Plugins?.Geolocation;
    if (!geoPlugin) return null;

    if (typeof geoPlugin.checkPermissions === "function" && typeof geoPlugin.requestPermissions === "function") {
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
  const query = `[out:json][timeout:10];
(
  nwr["amenity"="place_of_worship"]["religion"="muslim"](around:${radiusMeters},${lat},${lng});
  nwr["amenity"="mosque"](around:${radiusMeters},${lat},${lng});
  nwr["building"="mosque"](around:${radiusMeters},${lat},${lng});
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
        8500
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

const COMPASS_TICKS = Array.from({ length: 24 }, (_, idx) => idx * 15);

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

  // heading يمثل الاتجاه الممهد للعرض بسلاسة
  const [heading, setHeading] = useState(0);
  const targetHeadingRef = useRef(0);
  const smoothedHeadingRef = useRef(0);
  const manualOverrideRef = useRef(false);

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
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [stageHeight, setStageHeight] = useState(() =>
    typeof window !== "undefined"
      ? Math.max(260, window.innerHeight - 220)
      : 430
  );

  const stageRef = useRef(null);
  const gestureRef = useRef({
    active: false,
    startY: 0,
    startTime: 0,
    lastY: 0,
  });

  useEffect(() => {
    const syncStageHeight = () => {
      if (!stageRef.current) return;
      const h = stageRef.current.clientHeight;
      if (h > 180) {
        setStageHeight(h);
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

  // حلقة تنعيم حركة البوصلة لتقليل الاهتزاز وتفادي قفزة 0°/360°
  useEffect(() => {
    let rafId;
    let lastUiCommit = 0;

    const tick = (now) => {
      const current = smoothedHeadingRef.current;
      const target = targetHeadingRef.current;
      const diff = Math.abs(getShortestSignedAngle(target - current));

      if (diff > 0.25) {
        const next = lerpAngle(current, target, 0.18);
        smoothedHeadingRef.current = next;

        if (now - lastUiCommit >= 45 || diff < 1.5) {
          lastUiCommit = now;
          setHeading(next);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const fetchNearbyMasjids = useCallback(async (lat, lng) => {
    setLoadingMasjids(true);
    const radiiMeters = [5000, 15000, 30000];

    try {
      let hadNetworkResponse = false;

      for (const radius of radiiMeters) {
        const elements = await queryOverpassRadius(lat, lng, radius);
        if (!Array.isArray(elements)) continue;
        hadNetworkResponse = true;

        const seenKeys = new Set();
        const parsed = elements
          .map((el, idx) => {
            const mLat = el.lat ?? el.center?.lat;
            const mLng = el.lon ?? el.center?.lon;
            if (typeof mLat !== "number" || typeof mLng !== "number") return null;

            const name =
              el.tags?.["name:ar"] ||
              el.tags?.name ||
              el.tags?.["name:en"] ||
              el.tags?.["name:fr"] ||
              `مسجد قريب ${idx + 1}`;

            const dist = distanceKm(lat, lng, mLat, mLng);
            const dedupeKey = `${name.trim().toLowerCase()}_${mLat.toFixed(3)}_${mLng.toFixed(3)}`;
            if (seenKeys.has(dedupeKey)) return null;
            seenKeys.add(dedupeKey);

            return {
              id: String(el.id ?? `m-${radius}-${idx}`),
              name,
              lat: mLat,
              lng: mLng,
              distKm: dist,
            };
          })
          .filter(Boolean)
          .sort((a, b) => a.distKm - b.distKm)
          .slice(0, 8);

        if (parsed.length > 0) {
          setMasjids(parsed);
          setSelectedMasjidId(parsed[0].id);
          setMasjidSourceNote(
            `خريطة حية (${Math.round(radius / 1000)} كم) • ${parsed.length} مساجد`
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
  }, []);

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

  // مزامنة تلقائية مع الموقع الموحّد القادم من App.jsx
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
        setGpsStatus("تعذر الوصول لـ GPS — استخدم البحث بالمدينة أو تأكد من تفعيل الموقع");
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
        setGpsStatus("تم رفض صلاحية الموقع — فعّلها من الإعدادات أو ابحث بمدينة");
        applyLocationCoords(fallback.lat, fallback.lng, fallback.label, null, false);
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
      setGpsStatus("تعذر الوصول لـ GPS — استخدم البحث بالمدينة أو تأكد من تفعيل الموقع");
      applyLocationCoords(fallback.lat, fallback.lng, fallback.label, null, false);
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
        applyLocationCoords(lat, lng, shortLabel, "موقع محدد بالبحث", true, true);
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
    const handleOrientation = (event) => {
      let compassHeading = null;

      if (typeof event.webkitCompassHeading === "number" && !Number.isNaN(event.webkitCompassHeading)) {
        compassHeading = normalizeAngle(event.webkitCompassHeading);
      } else if (typeof event.alpha === "number" && !Number.isNaN(event.alpha)) {
        const screenAngle =
          typeof window.screen?.orientation?.angle === "number"
            ? window.screen.orientation.angle
            : typeof window.orientation === "number"
            ? window.orientation
            : 0;
        compassHeading = normalizeAngle(360 - event.alpha + screenAngle);
      }

      if (compassHeading === null) return;

      manualOverrideRef.current = false;
      setSensorActive(true);

      const deltaFromTarget = Math.abs(
        getShortestSignedAngle(compassHeading - targetHeadingRef.current)
      );
      if (deltaFromTarget >= 1.2) {
        targetHeadingRef.current = compassHeading;
      }
    };

    window.addEventListener("deviceorientationabsolute", handleOrientation, true);
    window.addEventListener("deviceorientation", handleOrientation, true);

    return () => {
      window.removeEventListener(
        "deviceorientationabsolute",
        handleOrientation,
        true
      );
      window.removeEventListener("deviceorientation", handleOrientation, true);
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

  const switchPart = useCallback((nextIdx) => {
    setActivePart(nextIdx);
    setDragY(0);
    setIsDragging(false);
    gestureRef.current.active = false;
  }, []);

  const beginGesture = (clientY, targetEl) => {
    const tag = targetEl?.tagName;
    if (tag === "INPUT" || tag === "BUTTON" || tag === "LABEL" || tag === "A") {
      return;
    }

    gestureRef.current = {
      active: true,
      startY: clientY,
      startTime: performance.now(),
      lastY: clientY,
    };
    setIsDragging(true);
  };

  const moveGesture = useCallback((clientY) => {
    if (!gestureRef.current.active) return;
    gestureRef.current.lastY = clientY;
    const deltaY = clientY - gestureRef.current.startY;
    setDragY(Math.max(-90, Math.min(90, deltaY * 0.6)));
  }, []);

  const endGesture = useCallback(
    (finalClientY) => {
      if (!gestureRef.current.active) return;
      const endY =
        typeof finalClientY === "number"
          ? finalClientY
          : gestureRef.current.lastY;
      const deltaY = endY - gestureRef.current.startY;
      const elapsed = Math.max(1, performance.now() - gestureRef.current.startTime);
      const velocity = Math.abs(deltaY) / elapsed;

      gestureRef.current.active = false;
      setIsDragging(false);

      const qualifiesAsHardSwipe =
        Math.abs(deltaY) >= HARD_SWIPE_DISTANCE ||
        (Math.abs(deltaY) >= 45 && velocity >= HARD_SWIPE_VELOCITY);

      if (qualifiesAsHardSwipe && deltaY < 0 && activePart === 0) {
        switchPart(1);
        return;
      }

      if (qualifiesAsHardSwipe && deltaY > 0 && activePart === 1) {
        switchPart(0);
        return;
      }

      setDragY(0);
    },
    [activePart, switchPart]
  );

  useEffect(() => {
    const onMouseMove = (e) => moveGesture(e.clientY);
    const onMouseUp = (e) => endGesture(e.clientY);

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [moveGesture, endGesture]);

  const pointerRotation = normalizeAngle(qiblaBearing - heading);
  const signedDelta = getShortestSignedAngle(pointerRotation);
  const isAligned = Math.abs(signedDelta) <= 4;
  const baseTranslateY = activePart === 0 ? 0 : -stageHeight;
  const combinedTranslateY = baseTranslateY + dragY;

  const compactMode = Boolean(isCompact || screen?.isCompact || stageHeight < 390);
  const compassSize = Math.max(
    116,
    Math.min(184, Math.round(stageHeight * (compactMode ? 0.31 : 0.36)))
  );
  const miniMapHeight = Math.max(
    112,
    Math.min(176, Math.round(stageHeight * (compactMode ? 0.28 : 0.34)))
  );

  const mappedMasjids = useMemo(() => {
    if (!masjids.length) return [];
    const maxDist = Math.max(0.6, ...masjids.map((m) => m.distKm));
    const maxRadiusPx = 74;

    return masjids.map((m) => {
      const dLat = m.lat - coords.lat;
      const dLng =
        (m.lng - coords.lng) * Math.cos((coords.lat * Math.PI) / 180);
      const angle = Math.atan2(dLng, dLat);
      const ratio = Math.min(1, m.distKm / maxDist);
      const r = 16 + ratio * (maxRadiusPx - 16);

      const x = 100 + r * Math.sin(angle);
      const y = 100 - r * Math.cos(angle);
      return { ...m, mapX: x, mapY: y };
    });
  }, [masjids, coords.lat, coords.lng]);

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
      <div className="shrink-0 flex items-center justify-between px-3 py-1 rounded-full bg-white/[0.04] backdrop-blur-md border border-white/10 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 shrink-0 rounded-full transition ${
              activePart === 0 ? "bg-emerald-400 scale-125" : "bg-slate-600"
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
          className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35 font-bold text-[11px] transition shrink-0"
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
          style={{
            transform: `translateY(${combinedTranslateY}px)`,
            transition: isDragging
              ? "none"
              : "transform 380ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="w-full"
        >
          {/* الجزء الأول: الآية المكبّرة وبوصلة القبلة المطوّرة */}
          <section
            style={{ height: `${stageHeight}px` }}
            className="flex flex-col justify-between gap-1.5"
          >
            {/* بطاقة الآية الكريمة بخط أكبر وواضح */}
            <div
              className={`shrink-0 bg-white/[0.05] backdrop-blur-xl border border-emerald-300/20 rounded-2xl px-3 text-center shadow-xl shadow-black/30 ${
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
              className={`flex-1 min-h-0 backdrop-blur-xl border rounded-2xl px-3 py-2 text-center shadow-2xl flex flex-col justify-between transition-colors duration-300 ${
                isAligned
                  ? "bg-emerald-950/35 border-emerald-400/50 shadow-emerald-950/50"
                  : "bg-white/[0.04] border-white/15 shadow-black/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                <span className="truncate">{gpsStatus}</span>
                <button
                  type="button"
                  onClick={requestLocation}
                  className="px-2 py-0.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-emerald-300 border border-white/10 transition shrink-0"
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
                  • <span className="text-slate-300">{coords.label}</span>
                </p>
              </div>

              {/* قرص البوصلة الزجاجي الدقيق مع تدريجات الزوايا */}
              <div
                style={{ width: `${compassSize}px`, height: `${compassSize}px` }}
                className={`relative mx-auto rounded-full bg-gradient-to-b from-white/[0.09] via-slate-900/50 to-black/50 backdrop-blur-md border shadow-inner flex items-center justify-center shrink-0 transition-all duration-300 ${
                  isAligned
                    ? "border-emerald-300/80 ring-4 ring-emerald-400/20"
                    : "border-white/20"
                }`}
              >
                <svg
                  viewBox="0 0 100 100"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="46"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="0.8"
                  />
                  {COMPASS_TICKS.map((deg) => {
                    const isMajor = deg % 90 === 0;
                    const r1 = isMajor ? 41 : 43.5;
                    const r2 = 46;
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
                            ? "rgba(52,211,153,0.75)"
                            : "rgba(255,255,255,0.28)"
                        }
                        strokeWidth={isMajor ? "1.3" : "0.7"}
                      />
                    );
                  })}
                </svg>

                <span className="absolute top-2 text-[10px] font-extrabold text-emerald-300/90">
                  شمال
                </span>
                <span className="absolute bottom-2 text-[10px] font-bold text-slate-400">
                  جنوب
                </span>
                <span className="absolute right-2 text-[10px] font-bold text-slate-400">
                  شرق
                </span>
                <span className="absolute left-2 text-[10px] font-bold text-slate-400">
                  غرب
                </span>

                <div
                  style={{
                    transform: `rotate(${pointerRotation}deg)`,
                  }}
                  className="w-full h-full flex items-start justify-center will-change-transform"
                >
                  <div className="mt-3.5 flex flex-col items-center">
                    <div
                      className={`w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-b-[18px] transition-colors ${
                        isAligned
                          ? "border-b-emerald-300 drop-shadow-[0_0_14px_rgba(110,231,183,0.95)]"
                          : "border-b-emerald-400 drop-shadow-[0_0_10px_rgba(52,211,153,0.75)]"
                      }`}
                    />
                    <div className="w-1 h-8 bg-gradient-to-b from-emerald-300 via-emerald-500/60 to-transparent rounded-full" />
                  </div>
                </div>

                <div className="w-5 h-5 rounded-full bg-slate-900 border-2 border-emerald-400 shadow-md flex items-center justify-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                </div>
              </div>

              <div className="space-y-1">
                {!sensorActive && (
                  <button
                    type="button"
                    onClick={enableIosCompass}
                    className="w-full py-1 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/30 text-[10px] font-semibold transition truncate"
                  >
                    تفعيل مستشعر البوصلة (حرّك الجهاز على شكل 8 للمعايرة)
                  </button>
                )}

                <div className="text-right">
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>معايرة اتجاه الجهاز يدويًا</span>
                    <span dir="ltr" className="font-mono text-slate-300">
                      {Math.round(heading)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="359"
                    value={Math.round(heading)}
                    onChange={(e) => {
                      const val = normalizeAngle(Number(e.target.value));
                      manualOverrideRef.current = true;
                      targetHeadingRef.current = val;
                      smoothedHeadingRef.current = val;
                      setSensorActive(true);
                      setHeading(val);
                    }}
                    className="w-full h-1.5 accent-emerald-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* سهم للأعلى للانتقال للجزء الثاني */}
            <div className="shrink-0 flex items-center justify-center gap-1.5 text-[11px] text-emerald-300/90 leading-none py-0.5">
              <span className="animate-bounce">↑</span>
              <span>اسحب بقوة للأعلى</span>
            </div>
          </section>

          {/* الجزء الثاني: نظام البحث عن المساجد القريبة (Masjid Finder) مع بحث عالمي وخريطة مصغّرة */}
          <section
            style={{ height: `${stageHeight}px` }}
            className="flex flex-col justify-between gap-1.5"
          >
            {/* مؤشر علوي بسهم للأسفل للعودة للجزء الأول */}
            <div className="shrink-0 flex items-center justify-center gap-1.5 text-[11px] text-emerald-300/90 leading-none py-0.5">
              <span className="animate-bounce">↓</span>
              <span>اسحب بقوة للأسفل للعودة</span>
            </div>

            <div className="flex-1 min-h-0 bg-white/[0.04] backdrop-blur-xl border border-white/15 rounded-2xl p-3 shadow-2xl shadow-black/30 flex flex-col justify-between gap-2 overflow-hidden">
              {/* رأس نظام المساجد + بحث عالمي بأي مدينة أو دولة */}
              <div className="shrink-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xs font-extrabold text-emerald-300 truncate">
                      Masjid Finder • أقرب المساجد
                    </h2>
                    <p className="text-[10px] text-slate-400 truncate">
                      {masjidSourceNote} • {coords.label}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchNearbyMasjids(coords.lat, coords.lng)}
                    className="px-2.5 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35 text-[10px] font-bold transition shrink-0"
                  >
                    {loadingMasjids ? "..." : "بحث مجدد"}
                  </button>
                </div>

                <form onSubmit={handleCitySearch} className="flex gap-1.5">
                  <input
                    type="text"
                    value={cityQuery}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="ابحث عن مدينة أو دولة (مثال: Boumerdes, Algiers, Paris)..."
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-xl bg-slate-950/60 border border-white/10 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400/50"
                  />
                  <button
                    type="submit"
                    disabled={searchingCity}
                    className="px-2.5 py-1 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-[10px] font-bold text-emerald-200 transition shrink-0"
                  >
                    {searchingCity ? "..." : "انتقال"}
                  </button>
                </form>
              </div>

              {/* الخريطة المصغّرة التفاعلية (Mini Map) */}
              <div
                style={{ height: `${miniMapHeight}px` }}
                className="shrink-0 relative rounded-2xl bg-slate-900/70 border border-white/10 overflow-hidden flex items-center justify-center"
              >
                <svg
                  viewBox="0 0 200 200"
                  className="w-full h-full"
                  aria-label="خريطة مصغرة للمساجد القريبة"
                >
                  <defs>
                    <pattern
                      id="miniGrid"
                      width="25"
                      height="25"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 25 0 L 0 0 0 25"
                        fill="none"
                        stroke="rgba(255,255,255,0.05)"
                        strokeWidth="0.7"
                      />
                    </pattern>
                  </defs>
                  <rect width="200" height="200" fill="url(#miniGrid)" />

                  <circle
                    cx="100"
                    cy="100"
                    r="42"
                    fill="none"
                    stroke="rgba(52,211,153,0.16)"
                    strokeDasharray="3 3"
                    strokeWidth="0.9"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="74"
                    fill="none"
                    stroke="rgba(52,211,153,0.22)"
                    strokeDasharray="4 4"
                    strokeWidth="0.9"
                  />

                  {activeMasjid && (
                    <line
                      x1="100"
                      y1="100"
                      x2={activeMasjid.mapX}
                      y2={activeMasjid.mapY}
                      stroke="rgba(52,211,153,0.65)"
                      strokeWidth="1.4"
                      strokeDasharray="2 2"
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
                            r="11"
                            fill="rgba(52,211,153,0.22)"
                          />
                        )}
                        <circle
                          cx={m.mapX}
                          cy={m.mapY}
                          r={isSelected ? "5.5" : "4"}
                          fill={isSelected ? "#34d399" : "#fbbf24"}
                          stroke="#020617"
                          strokeWidth="1.4"
                        />
                      </g>
                    );
                  })}

                  <circle
                    cx="100"
                    cy="100"
                    r="8"
                    fill="rgba(56,189,248,0.25)"
                  />
                  <circle
                    cx="100"
                    cy="100"
                    r="4.5"
                    fill="#38bdf8"
                    stroke="#020617"
                    strokeWidth="1.5"
                  />
                </svg>

                {activeMasjid && (
                  <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/80 backdrop-blur-md border border-white/10 text-[10px]">
                    <div className="truncate">
                      <span className="font-bold text-emerald-300">
                        {activeMasjid.name}
                      </span>{" "}
                      <span className="font-mono text-slate-300">
                        ({formatDistance(activeMasjid.distKm)})
                      </span>
                    </div>

                    <a
                      href={`https://www.google.com/maps/dir/?api=1&origin=${coords.lat},${coords.lng}&destination=${activeMasjid.lat},${activeMasjid.lng}&travelmode=walking`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-0.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-200 border border-emerald-400/40 font-bold shrink-0 transition"
                    >
                      المسار ↗
                    </a>
                  </div>
                )}
              </div>

              {/* قائمة المساجد القريبة للاختيار */}
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
                {loadingMasjids ? (
                  <div className="h-full flex items-center justify-center text-[11px] text-slate-400">
                    جاري البحث عن المساجد القريبة...
                  </div>
                ) : mappedMasjids.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center px-2 text-[11px] text-slate-400">
                    {masjidSourceNote} — جرّب البحث عن مدينة أو تحديث GPS.
                  </div>
                ) : (
                  mappedMasjids.map((m) => {
                    const isSelected = activeMasjid?.id === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMasjidId(m.id)}
                        className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl border text-right text-[11px] transition ${
                          isSelected
                            ? "bg-emerald-500/20 border-emerald-400/45 text-emerald-100"
                            : "bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]"
                        }`}
                      >
                        <span className="font-semibold truncate">{m.name}</span>
                        <span
                          dir="ltr"
                          className="font-mono text-[10px] text-emerald-300 shrink-0 mr-2"
                        >
                          {formatDistance(m.distKm)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}