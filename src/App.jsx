import { useState, useEffect, useCallback, useRef, memo } from "react";
import Header from "./components/Header";
import Navbar from "./components/Navbar";
import AdBanner from "./components/AdBanner";
import IntroPage from "./components/IntroPage";
import SadaqaModal from "./components/SadaqaModal";
import AdhanPage from "./pages/AdhanPage";
import HomePage from "./pages/HomePage";
import PrayerTimesPage from "./pages/PrayerTimesPage";
import TasbihPage from "./pages/TasbihPage";
import LiveBgPage, {
  LiveBackgroundCanvas,
  LIVE_BG_STORAGE_KEY,
  LIVE_BG_SPEED_KEY,
  LIVE_BG_MOTION_KEY,
} from "./pages/LiveBgPage";

const PRAYER_NAMES = {
  Fajr: "الفجر",
  Sunrise: "الشروق",
  Dhuhr: "الظهر",
  Asr: "العصر",
  Maghrib: "المغرب",
  Isha: "العشاء",
};

const ALL_PRAYER_KEYS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
const ALARM_PRAYER_KEYS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const KNOWN_ALGERIAN_CITIES = new Set([
  "makouda",
  "tizi ouzou",
  "algiers",
  "boumerdes",
  "boumerdès",
  "bejaia",
  "béjaïa",
  "oran",
  "constantine",
  "annaba",
  "setif",
  "sétif",
  "blida",
]);
const ADHAN_AUDIO_SRC = "./audio/adhan.mp3";
const PENDING_ADHAN_KEY = "salatuk_pending_adhan_v1";

function safeGetStorage(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val === null ? fallback : val;
  } catch {
    return fallback;
  }
}

function safeSetStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

function safeRemoveStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

function parseHoursMinutes(rawValue) {
  if (!rawValue || typeof rawValue !== "string") return null;
  const clean = rawValue.split(" ")[0].trim();
  const [hStr, mStr] = clean.split(":");
  const hours = Number(hStr);
  const minutes = Number(mStr);
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return { hours, minutes };
}

function computeNextPrayerInfo(timings, now = new Date()) {
  if (!timings) {
    return { key: "", name: "", time: "", countdown: "--:--:--" };
  }

  let found = null;
  for (const key of ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]) {
    const parsed = parseHoursMinutes(timings[key] || "");
    if (!parsed) continue;

    const prayerDate = new Date(now);
    prayerDate.setHours(parsed.hours, parsed.minutes, 0, 0);
    if (prayerDate > now) {
      found = { key, date: prayerDate };
      break;
    }
  }

  if (!found) {
    const parsedFajr = parseHoursMinutes(timings["Fajr"] || "05:30") || {
      hours: 5,
      minutes: 30,
    };
    const tomorrowFajr = new Date(now);
    tomorrowFajr.setDate(tomorrowFajr.getDate() + 1);
    tomorrowFajr.setHours(parsedFajr.hours, parsedFajr.minutes, 0, 0);
    found = { key: "Fajr", date: tomorrowFajr };
  }

  const diff = Math.max(0, found.date - now);
  const hrs = String(Math.floor(diff / 3600000)).padStart(2, "0");
  const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, "0");
  const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, "0");

  return {
    key: found.key,
    name: PRAYER_NAMES[found.key],
    time: timings[found.key] || "",
    countdown: `${hrs}:${mins}:${secs}`,
  };
}

const NextPrayerCountdown = memo(function NextPrayerCountdown({ timings }) {
  const [info, setInfo] = useState(() => computeNextPrayerInfo(timings));

  useEffect(() => {
    setInfo(computeNextPrayerInfo(timings));
    if (!timings) return;

    const timer = setInterval(() => {
      setInfo(computeNextPrayerInfo(timings));
    }, 1000);
    return () => clearInterval(timer);
  }, [timings]);

  if (!info.name) return null;

  return (
    <span>
      {info.countdown && info.countdown !== "--:--:--" ? (
        <span dir="ltr" className="font-mono text-emerald-300">
          ({info.countdown})
        </span>
      ) : null}
    </span>
  );
});

function readDeviceScreen() {
  const width = typeof window !== "undefined" ? window.innerWidth : 390;
  const height = typeof window !== "undefined" ? window.innerHeight : 844;
  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

  const breakpoint =
    width < 360 ? "xs" : width < 480 ? "sm" : width < 768 ? "md" : "lg";

  return {
    width,
    height,
    dpr,
    physicalWidth: Math.round(width * dpr),
    physicalHeight: Math.round(height * dpr),
    isPortrait: height >= width,
    isCompact: height < 680 || width < 360,
    breakpoint,
  };
}

function readExternalAdhanTrigger() {
  try {
    const params = new URLSearchParams(window.location.search || "");
    const qPrayer = params.get("adhan");
    const qTime = params.get("time") || "";
    if (qPrayer) {
      params.delete("adhan");
      params.delete("time");
      const nextQuery = params.toString();
      const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash || ""}`;
      window.history.replaceState({}, "", cleanUrl);
      return { key: qPrayer, time: qTime };
    }
  } catch {
    // تجاهل أخطاء قراءة الرابط
  }

  const pending = safeReadJson(PENDING_ADHAN_KEY, null);
  if (pending && pending.key) {
    safeRemoveStorage(PENDING_ADHAN_KEY);
    return { key: pending.key, time: pending.time || "" };
  }

  return null;
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    return await response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

async function detectInitialCoords() {
  try {
    const cap = window?.Capacitor;
    if (cap?.isNativePlatform?.() && cap?.Plugins?.Geolocation) {
      const geo = cap.Plugins.Geolocation;
      if (geo.checkPermissions && geo.requestPermissions) {
        const status = await geo.checkPermissions();
        if (
          status?.location !== "granted" &&
          status?.coarseLocation !== "granted"
        ) {
          const req = await geo.requestPermissions();
          if (
            req?.location !== "granted" &&
            req?.coarseLocation !== "granted"
          ) {
            return null;
          }
        }
      }
      if (geo.getCurrentPosition) {
        const pos = await geo.getCurrentPosition({
          enableHighAccuracy: true,
          timeout: 9000,
          maximumAge: 30000,
        });
        if (pos?.coords) {
          return {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
        }
      }
    }
  } catch {
    // الانتقال إلى Geolocation في المتصفح/WebView
  }

  if (!navigator?.geolocation) return null;

  const tryPos = (options) =>
    new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        reject,
        options
      );
    });

  try {
    return await tryPos({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 30000,
    });
  } catch {
    try {
      return await tryPos({
        enableHighAccuracy: false,
        timeout: 7000,
        maximumAge: 300000,
      });
    } catch {
      return null;
    }
  }
}

export default function App() {
  const [screen, setScreen] = useState(readDeviceScreen);
  const [showIntro, setShowIntro] = useState(true);
  const [showSadaqa, setShowSadaqa] = useState(false);

  // Always start on the home tab whenever the app is opened
  const [activeTab, setActiveTab] = useState("home");

  const [liveBg, setLiveBg] = useState(() =>
    safeGetStorage(LIVE_BG_STORAGE_KEY, "emerald-corner-drops")
  );

  const [bgSpeed, setBgSpeed] = useState(() =>
    safeGetStorage(LIVE_BG_SPEED_KEY, "normal")
  );

  const [bgMotion, setBgMotion] = useState(
    () => safeGetStorage(LIVE_BG_MOTION_KEY, "1") === "1"
  );

  const [city, setCity] = useState(() =>
    safeGetStorage("salatuk_selected_city", "")
  );

  const [locationCoords, setLocationCoords] = useState(null);
  const [timings, setTimings] = useState(null);
  const [dates, setDates] = useState({ hijri: "", gregorian: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nextPrayer, setNextPrayer] = useState({
    key: "",
    name: "",
    time: "",
    countdown: "--:--:--",
  });

  const [adhanEnabled, setAdhanEnabled] = useState(
    () => safeGetStorage("salatuk_adhan_enabled", "1") === "1"
  );
  const [mutedPrayers, setMutedPrayers] = useState(() =>
    safeReadJson("salatuk_adhan_muted_prayers", {})
  );
  const [isPlayingAdhan, setIsPlayingAdhan] = useState(false);
  const [activeAdhanAlert, setActiveAdhanAlert] = useState(null);
  const [adhanAudioError, setAdhanAudioError] = useState("");
  const [notificationPermission, setNotificationPermission] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const audioRef = useRef(null);
  const triggeredTodayRef = useRef(new Set());
  const activeDayRef = useRef("");
  const gpsInFlightRef = useRef(null);
  const cityRef = useRef(city);

  useEffect(() => {
    cityRef.current = city;
  }, [city]);

  useEffect(() => {
    const syncScreen = () => {
      const next = readDeviceScreen();
      setScreen(next);

      if (typeof document !== "undefined") {
        const root = document.documentElement;
        root.style.setProperty("--app-vw", `${next.width}px`);
        root.style.setProperty("--app-vh", `${next.height}px`);
        root.style.setProperty("--app-dpr", String(next.dpr));
        root.dataset.screenBreakpoint = next.breakpoint;
        root.dataset.screenCompact = next.isCompact ? "1" : "0";
      }
    };

    syncScreen();
    window.addEventListener("resize", syncScreen);
    window.addEventListener("orientationchange", syncScreen);

    return () => {
      window.removeEventListener("resize", syncScreen);
      window.removeEventListener("orientationchange", syncScreen);
    };
  }, []);

  useEffect(() => {
    safeSetStorage("salatuk_active_tab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    safeSetStorage(LIVE_BG_STORAGE_KEY, liveBg);
  }, [liveBg]);

  useEffect(() => {
    safeSetStorage(LIVE_BG_SPEED_KEY, bgSpeed);
  }, [bgSpeed]);

  useEffect(() => {
    safeSetStorage(LIVE_BG_MOTION_KEY, bgMotion ? "1" : "0");
  }, [bgMotion]);

  useEffect(() => {
    safeSetStorage("salatuk_adhan_enabled", adhanEnabled ? "1" : "0");
  }, [adhanEnabled]);

  useEffect(() => {
    safeWriteJson("salatuk_adhan_muted_prayers", mutedPrayers);
  }, [mutedPrayers]);

  useEffect(() => {
    if (typeof Audio === "undefined") return;
    const audio = new Audio(ADHAN_AUDIO_SRC);
    audio.preload = "auto";

    const onPlay = () => {
      setIsPlayingAdhan(true);
      setAdhanAudioError("");
    };
    const onStop = () => {
      setIsPlayingAdhan(false);
    };
    const onError = () => {
      setIsPlayingAdhan(false);
      setAdhanAudioError("تعذر تشغيل ملف الأذان ./audio/adhan.mp3");
    };

    audio.addEventListener("play", onPlay);
    audio.addEventListener("ended", onStop);
    audio.addEventListener("pause", onStop);
    audio.addEventListener("error", onError);
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("ended", onStop);
      audio.removeEventListener("pause", onStop);
      audio.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, []);

  const stopAdhan = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlayingAdhan(false);
    try {
      window?.SalatukNative?.stopAdhan?.();
    } catch {
      // تجاهل في غير أندرويد
    }
  }, []);

  const dismissAdhanAlert = useCallback(() => {
    setActiveAdhanAlert(null);
  }, []);

  const handleFinishIntro = useCallback(() => {
    setShowIntro(false);
    if (!activeAdhanAlert) {
      setShowSadaqa(true);
    }
  }, [activeAdhanAlert]);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === "undefined") {
      setNotificationPermission("unsupported");
      return "unsupported";
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      return result;
    } catch {
      return notificationPermission;
    }
  }, [notificationPermission]);

  const togglePrayerMute = useCallback((prayerKey) => {
    setMutedPrayers((prev) => ({
      ...prev,
      [prayerKey]: !prev[prayerKey],
    }));
  }, []);

  const playAdhanForPrayer = useCallback(
    async (prayerKey, customTimeLabel = "") => {
      const cleanKey = String(prayerKey || "").trim();
      if (!cleanKey) return;

      const prayerName = PRAYER_NAMES[cleanKey] || cleanKey;
      const currentCity = cityRef.current;
      setShowIntro(false);
      setShowSadaqa(false);
      setActiveAdhanAlert({
        key: cleanKey,
        name: prayerName,
        time: customTimeLabel,
        city: currentCity,
        timestamp: Date.now(),
      });

      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`حان وقت ${prayerName}`, {
            body: customTimeLabel
              ? `${prayerName} • ${customTimeLabel}${currentCity ? ` (${currentCity})` : ""}`
              : `تنبيه مواقيت الصلاة - ${prayerName}`,
            silent: false,
          });
        } catch {
          // تجاهل في حال عدم دعم WebView للإشعارات المباشرة
        }
      }

      const audio = audioRef.current;
      if (!audio) return;

      try {
        audio.pause();
        audio.currentTime = 0;
        await audio.play();
      } catch {
        setAdhanAudioError("اضغط على زر تشغيل الأذان لتفعيل الصوت على الجهاز");
      }
    },
    []
  );

  useEffect(() => {
    const consumeTrigger = () => {
      const incoming = readExternalAdhanTrigger();
      if (incoming?.key) {
        playAdhanForPrayer(incoming.key, incoming.time);
      }
    };

    const onNativeAdhanEvent = (event) => {
      const detail = event?.detail;
      if (detail?.prayerKey) {
        playAdhanForPrayer(detail.prayerKey, detail.time || "");
      }
    };

    consumeTrigger();

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        consumeTrigger();
      }
    };

    window.addEventListener("salatuk:openAdhan", onNativeAdhanEvent);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("salatuk:openAdhan", onNativeAdhanEvent);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [playAdhanForPrayer]);

  useEffect(() => {
    if (!timings) return;
    try {
      const bridge = window?.SalatukNative;
      if (!bridge || typeof bridge.syncPrayerAlarms !== "function") return;

      const payload = adhanEnabled
        ? ALARM_PRAYER_KEYS.filter(
            (key) => !mutedPrayers[key] && timings[key]
          ).map((key) => ({ key, time: timings[key] }))
        : [];

      bridge.syncPrayerAlarms(JSON.stringify(payload));
    } catch {
      // تجاهل في المتصفح غير المزوّد بجسر أندرويد
    }
  }, [timings, adhanEnabled, mutedPrayers]);

  useEffect(() => {
    if (!timings || !adhanEnabled) return;

    const checkPrayerSchedule = () => {
      const now = new Date();
      const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      if (activeDayRef.current !== dayKey) {
        activeDayRef.current = dayKey;
        triggeredTodayRef.current.clear();
      }

      const currentH = now.getHours();
      const currentM = now.getMinutes();

      for (const key of ALL_PRAYER_KEYS) {
        if (mutedPrayers[key]) continue;

        const parsed = parseHoursMinutes(timings[key]);
        if (!parsed) continue;

        if (parsed.hours === currentH && parsed.minutes === currentM) {
          const triggerId = `${dayKey}:${key}`;
          if (!triggeredTodayRef.current.has(triggerId)) {
            triggeredTodayRef.current.add(triggerId);
            playAdhanForPrayer(key, timings[key]);
            break;
          }
        }
      }
    };

    checkPrayerSchedule();
    const intervalId = setInterval(checkPrayerSchedule, 15000);
    return () => clearInterval(intervalId);
  }, [timings, adhanEnabled, mutedPrayers, playAdhanForPrayer]);

  const applyAladhanData = useCallback((json, labelToSave) => {
    if (json?.code === 200 && json?.data?.timings) {
      setTimings(json.data.timings);
      setDates({
        hijri: `${json.data.date.hijri.day} ${json.data.date.hijri.month.ar} ${json.data.date.hijri.year}`,
        gregorian: json.data.date.readable,
      });
      if (labelToSave) {
        setCity(labelToSave);
        safeSetStorage("salatuk_selected_city", labelToSave);
      }
      setError("");
      return true;
    }
    return false;
  }, []);

  const fetchPrayerTimes = useCallback(
    async (targetInput) => {
      const cleanInput = String(targetInput || "").trim();
      if (!cleanInput) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const parts = cleanInput
          .split(",")
          .map((p) => p.trim())
          .filter(Boolean);
        const cityPart = parts[0] || cleanInput;
        const countryPart = parts[1] || "";

        const isAlgeria =
          countryPart.toLowerCase() === "algeria" ||
          KNOWN_ALGERIAN_CITIES.has(cityPart.toLowerCase());

        const params = new URLSearchParams({ city: cityPart });
        if (countryPart) {
          params.set("country", countryPart);
        } else if (isAlgeria) {
          params.set("country", "Algeria");
        }
        if (isAlgeria) {
          params.set("method", "19");
        }

        const url = `https://api.aladhan.com/v1/timingsByCity?${params.toString()}`;
        const json = await fetchJsonWithTimeout(url, 10000);

        if (!applyAladhanData(json, cleanInput)) {
          setError("تعذر جلب المواقيت، تأكد من اسم المدينة.");
        }
      } catch {
        setError("تحقق من اتصالك بالإنترنت.");
      } finally {
        setLoading(false);
      }
    },
    [applyAladhanData]
  );

  const fetchPrayerTimesByCoords = useCallback(
    async (lat, lng, label) => {
      if (typeof lat !== "number" || typeof lng !== "number") return;

      setLoading(true);
      setError("");

      try {
        const url = `https://api.aladhan.com/v1/timings?latitude=${encodeURIComponent(
          lat
        )}&longitude=${encodeURIComponent(lng)}`;
        const json = await fetchJsonWithTimeout(url, 10000);

        const displayLabel =
          label || `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;

        if (!applyAladhanData(json, displayLabel)) {
          setError("تعذر جلب المواقيت لإحداثيات الموقع.");
        }
      } catch {
        setError("تحقق من اتصالك بالإنترنت.");
      } finally {
        setLoading(false);
      }
    },
    [applyAladhanData]
  );

  const applyUnifiedLocation = useCallback(
    async ({ lat, lng, label }) => {
      if (
        typeof lat !== "number" ||
        typeof lng !== "number" ||
        Number.isNaN(lat) ||
        Number.isNaN(lng)
      ) {
        return;
      }

      let resolvedLabel = String(label || "").trim();
      if (!resolvedLabel) {
        try {
          const data = await fetchJsonWithTimeout(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
              lat
            )}&lon=${encodeURIComponent(lng)}&zoom=10`,
            7000
          );
          resolvedLabel =
            data?.address?.city ||
            data?.address?.town ||
            data?.address?.village ||
            data?.address?.county ||
            data?.address?.state ||
            `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
        } catch {
          resolvedLabel = `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
        }
      }

      const unified = { lat, lng, label: resolvedLabel };
      setLocationCoords(unified);
      setCity(resolvedLabel);
      safeSetStorage("salatuk_selected_city", resolvedLabel);
      await fetchPrayerTimesByCoords(lat, lng, resolvedLabel);
    },
    [fetchPrayerTimesByCoords]
  );

  const refreshGlobalGps = useCallback(async () => {
    if (gpsInFlightRef.current) {
      return gpsInFlightRef.current;
    }

    const task = (async () => {
      try {
        const coords = await detectInitialCoords();
        if (!coords) return null;
        await applyUnifiedLocation({ lat: coords.lat, lng: coords.lng });
        return coords;
      } finally {
        gpsInFlightRef.current = null;
      }
    })();

    gpsInFlightRef.current = task;
    return task;
  }, [applyUnifiedLocation]);

  useEffect(() => {
    const onLocationReady = () => {
      refreshGlobalGps();
    };
    window.addEventListener("salatuk:locationReady", onLocationReady);
    return () =>
      window.removeEventListener("salatuk:locationReady", onLocationReady);
  }, [refreshGlobalGps]);

  const handleSelectCityOrCoords = useCallback(
    (selection) => {
      if (selection && typeof selection === "object") {
        const { lat, lng, city: label } = selection;
        if (typeof lat === "number" && typeof lng === "number") {
          applyUnifiedLocation({ lat, lng, label });
          return;
        }
        if (label) {
          fetchPrayerTimes(label);
        }
        return;
      }
      fetchPrayerTimes(selection);
    },
    [applyUnifiedLocation, fetchPrayerTimes]
  );

  useEffect(() => {
    let active = true;

    (async () => {
      const gpsCoords = await refreshGlobalGps();
      if (!active) return;

      if (!gpsCoords) {
        if (cityRef.current) {
          await fetchPrayerTimes(cityRef.current);
        } else {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshGlobalGps, fetchPrayerTimes]);

  useEffect(() => {
    if (!timings) {
      setNextPrayer({ key: "", name: "", time: "", countdown: "--:--:--" });
      return;
    }

    const syncPrayerSummary = () => {
      const info = computeNextPrayerInfo(timings);
      setNextPrayer((prev) =>
        prev.key === info.key &&
        prev.name === info.name &&
        prev.time === info.time &&
        prev.countdown === info.countdown
          ? prev
          : info
      );
    };

    syncPrayerSummary();
    const timer = setInterval(syncPrayerSummary, 1000);
    return () => clearInterval(timer);
  }, [timings]);

  const handleSearch = (e) => {
    e?.preventDefault?.();
    fetchPrayerTimes(city);
  };

  const pageProps = {
    screen,
    isCompact: screen.isCompact,
    breakpoint: screen.breakpoint,
  };

  const adhanProps = {
    adhanEnabled,
    setAdhanEnabled,
    mutedPrayers,
    togglePrayerMute,
    isPlayingAdhan,
    activeAdhanAlert,
    dismissAdhanAlert,
    adhanAudioError,
    notificationPermission,
    requestNotificationPermission,
    playAdhanForPrayer,
    stopAdhan,
    allPrayerKeys: ALL_PRAYER_KEYS,
    prayerLabelsAr: PRAYER_NAMES,
  };

  return (
    <div
      dir="rtl"
      data-breakpoint={screen.breakpoint}
      data-compact={screen.isCompact ? "true" : "false"}
      className="relative h-dvh w-full max-w-full bg-slate-950 text-slate-100 overflow-hidden select-none flex flex-col"
    >
      {showIntro && (
        <IntroPage
          onFinish={handleFinishIntro}
          city={city}
          loading={loading}
          hasTimings={Boolean(timings)}
          hasDates={Boolean(dates.hijri && dates.gregorian)}
          error={error}
          nextPrayerName={nextPrayer.name}
          nextPrayerCountdown={
            timings ? <NextPrayerCountdown timings={timings} /> : ""
          }
          onRetry={() => fetchPrayerTimes(city)}
          {...pageProps}
        />
      )}

      <SadaqaModal
        open={showSadaqa && !showIntro && !activeAdhanAlert}
        onClose={() => setShowSadaqa(false)}
      />

      <AdhanPage
        alert={activeAdhanAlert}
        isPlaying={isPlayingAdhan}
        onStopAdhan={stopAdhan}
        onClose={dismissAdhanAlert}
      />

      <LiveBackgroundCanvas
        bgId={liveBg}
        speed={bgSpeed}
        motionEnabled={bgMotion}
        screen={screen}
      />

      <Header
        city={city}
        hijriDate={dates.hijri}
        gregorianDate={dates.gregorian}
        {...pageProps}
      />

      <main
        className={`relative z-10 flex-1 basis-0 w-full max-w-md sm:max-w-lg mx-auto px-3 sm:px-4 ${
          screen.isCompact
            ? "pt-[calc(env(safe-area-inset-top)+5.75rem)] pb-[calc(env(safe-area-inset-bottom)+4.5rem)] gap-1.5"
            : "pt-[calc(env(safe-area-inset-top)+6.25rem)] pb-[calc(env(safe-area-inset-bottom)+5rem)] gap-2.5"
        } flex flex-col justify-between min-h-0`}
      >
        <div className="flex-1 basis-0 min-h-0 w-full pt-0.5 pb-2 flex flex-col overflow-y-auto overflow-x-hidden overscroll-contain">
          {activeTab === "home" && (
            <HomePage
              locationCoords={locationCoords}
              onRequestGps={refreshGlobalGps}
              onLocationChange={applyUnifiedLocation}
              {...pageProps}
            />
          )}

          {activeTab === "prayers" && (
            <PrayerTimesPage
              city={city}
              setCity={setCity}
              locationCoords={locationCoords}
              onRequestGps={refreshGlobalGps}
              onSearch={handleSearch}
              onSelectCity={handleSelectCityOrCoords}
              nextPrayer={nextPrayer}
              loading={loading}
              error={error}
              timings={timings}
              {...adhanProps}
              {...pageProps}
            />
          )}

          {activeTab === "tasbih" && <TasbihPage {...pageProps} />}

          {activeTab === "live-bg" && (
            <LiveBgPage
              selectedBg={liveBg}
              onSelectBg={setLiveBg}
              speed={bgSpeed}
              onChangeSpeed={setBgSpeed}
              motionEnabled={bgMotion}
              onToggleMotion={setBgMotion}
              {...pageProps}
            />
          )}
        </div>

        <div className="shrink-0">
          <AdBanner
            slotId="bottom-banner"
            label="إعلان سفلي (Footer Ad)"
            {...pageProps}
          />
        </div>
      </main>

      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} {...pageProps} />
    </div>
  );
}