import { useState, useEffect, useRef, useCallback } from "react";

const ADHAN_AUDIO_SRC = "./audio/adhan.mp3";
const ADHAN_ENABLED_KEY = "salatuk_adhan_enabled";
const ADHAN_MUTED_PRAYERS_KEY = "salatuk_adhan_muted_prayers";

const PRAYER_LABELS_AR = {
  Fajr: "الفجر",
  Sunrise: "الشروق",
  Dhuhr: "الظهر",
  Asr: "العصر",
  Maghrib: "المغرب",
  Isha: "العشاء",
};

const ALL_PRAYER_KEYS = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];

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

export function usePrayerAdhan(timings, city = "") {
  const [adhanEnabled, setAdhanEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(ADHAN_ENABLED_KEY);
      return saved === null ? true : saved === "1";
    } catch {
      return true;
    }
  });

  const [mutedPrayers, setMutedPrayers] = useState(() =>
    safeReadJson(ADHAN_MUTED_PRAYERS_KEY, {})
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const [activeAlert, setActiveAlert] = useState(null);
  const [audioError, setAudioError] = useState("");
  const [notificationPermission, setNotificationPermission] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const audioRef = useRef(null);
  const triggeredTodayRef = useRef(new Set());

  useEffect(() => {
    try {
      localStorage.setItem(ADHAN_ENABLED_KEY, adhanEnabled ? "1" : "0");
    } catch {
      // تجاهل أخطاء التخزين المحلي
    }
  }, [adhanEnabled]);

  useEffect(() => {
    safeWriteJson(ADHAN_MUTED_PRAYERS_KEY, mutedPrayers);
  }, [mutedPrayers]);

  useEffect(() => {
    const audio = new Audio(ADHAN_AUDIO_SRC);
    audio.preload = "auto";

    const onPlay = () => {
      setIsPlaying(true);
      setAudioError("");
    };
    const onEnded = () => {
      setIsPlaying(false);
    };
    const onPause = () => {
      setIsPlaying(false);
    };
    const onError = () => {
      setIsPlaying(false);
      setAudioError("تعذر تشغيل ملف الأذان ./audio/adhan.mp3");
    };

    audio.addEventListener("play", onPlay);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, []);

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

  const stopAdhan = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setIsPlaying(false);
  }, []);

  const playAdhanForPrayer = useCallback(
    async (prayerKey, customTimeLabel = "") => {
      const prayerName = PRAYER_LABELS_AR[prayerKey] || prayerKey;
      setActiveAlert({
        key: prayerKey,
        name: prayerName,
        time: customTimeLabel,
        city,
        timestamp: Date.now(),
      });

      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`حان وقت ${prayerName}`, {
            body: customTimeLabel
              ? `${prayerName} • ${customTimeLabel}${city ? ` (${city})` : ""}`
              : `تنبيه مواقيت الصلاة - ${prayerName}`,
            silent: false,
          });
        } catch {
          // بعض بيئات WebView لا تدعم new Notification مباشرة
        }
      }

      const audio = audioRef.current;
      if (!audio) return;

      try {
        audio.currentTime = 0;
        await audio.play();
      } catch {
        setAudioError(
          "اضغط على زر تشغيل الأذان لتفعيل الصوت على الجهاز"
        );
      }
    },
    [city]
  );

  const togglePrayerMute = useCallback((prayerKey) => {
    setMutedPrayers((prev) => ({
      ...prev,
      [prayerKey]: !prev[prayerKey],
    }));
  }, []);

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  useEffect(() => {
    if (!timings || !adhanEnabled) return;

    const checkPrayerTimes = () => {
      const now = new Date();
      const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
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

    checkPrayerTimes();
    const intervalId = setInterval(checkPrayerTimes, 15000);
    return () => clearInterval(intervalId);
  }, [timings, adhanEnabled, mutedPrayers, playAdhanForPrayer]);

  return {
    adhanEnabled,
    setAdhanEnabled,
    mutedPrayers,
    togglePrayerMute,
    isPlaying,
    activeAlert,
    dismissAlert,
    audioError,
    notificationPermission,
    requestNotificationPermission,
    playAdhanForPrayer,
    stopAdhan,
    allPrayerKeys: ALL_PRAYER_KEYS,
    prayerLabelsAr: PRAYER_LABELS_AR,
  };
}