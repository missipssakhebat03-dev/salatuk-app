import { useState, useEffect, useRef, useCallback, memo } from "react";

const PRAYER_NAMES = {
  Fajr: "الفجر",
  Sunrise: "الشروق",
  Dhuhr: "الظهر",
  Asr: "العصر",
  Maghrib: "المغرب",
  Isha: "العشاء",
};

const PRAYER_ORDER = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
const ALARM_PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const ADHAN_AUDIO_SRC = "./audio/adhan.mp3";
const ALERT_PREFS_KEY = "salatuk_prayer_alert_prefs_v1";

const DAILY_ADHKAR = [
  {
    id: "morning-evening-1",
    topic: "الصباح والمساء",
    title: "الرضا بالله والرسول والإسلام",
    text: "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ ﷺ نَبِيًّا",
  },
  {
    id: "morning-evening-2",
    topic: "الصباح والمساء",
    title: "الاستعاذة من الهم والكسل",
    text: "اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَأَعُوذُ بِكَ مِنَ الْعَجْزِ وَالْكَسَلِ، وَأَعُوذُ بِكَ مِنَ الْجُبْنِ وَالْبُخْلِ",
  },
  {
    id: "after-prayer",
    topic: "دبر الصلوات",
    title: "الإعانة على الذكر والشكر وحسن العبادة",
    text: "اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ",
  },
  {
    id: "leaving-home",
    topic: "الخروج من المنزل",
    title: "التوكل على الله عند الخروج",
    text: "بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ؛ اللَّهُمَّ إِنِّي أَعُوذُ بِكَ أَنْ أَضِلَّ أَوْ أُضَلَّ",
  },
  {
    id: "entering-home",
    topic: "دخول المنزل",
    title: "ذكر الدخول إلى البيت",
    text: "بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى اللَّهِ رَبِّنَا تَوَكَّلْنَا",
  },
  {
    id: "before-sleep",
    topic: "عند النوم",
    title: "دعاء النوم",
    text: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا",
  },
];

const HARD_SWIPE_DISTANCE = 80;
const HARD_SWIPE_VELOCITY = 0.5;
const DHIKR_SWIPE_THRESHOLD = 38;

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const clean = timeStr.split(" ")[0].trim();
  const [h, m] = clean.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function formatHms(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

function computeLiveTimerState(timings, nextPrayerFallback, nowDate = new Date()) {
  const nowSec =
    nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds();
  const daySec = 24 * 3600;

  const validPrayers = ALARM_PRAYERS.map((key) => {
    const raw = timings?.[key];
    if (!raw || raw === "--:--") return null;
    const mins = parseTimeToMinutes(raw);
    return { key, time: raw.split(" ")[0].trim(), sec: mins * 60 };
  }).filter(Boolean);

  if (validPrayers.length > 0) {
    let targetIdx = validPrayers.findIndex((p) => p.sec > nowSec);
    let targetSec = 0;
    let prevSec = 0;

    if (targetIdx === -1) {
      // After last daily prayer (e.g., Isha) -> next is Fajr tomorrow
      const fajr = validPrayers.find((p) => p.key === "Fajr") || validPrayers[0];
      const lastPrayer = validPrayers[validPrayers.length - 1];
      targetIdx = validPrayers.findIndex((p) => p.key === fajr.key);
      prevSec = lastPrayer.sec;
      targetSec = fajr.sec + daySec;
    } else if (targetIdx === 0) {
      // Before first prayer of the day (Fajr) -> previous was last prayer yesterday
      const lastPrayer = validPrayers[validPrayers.length - 1];
      prevSec = lastPrayer.sec - daySec;
      targetSec = validPrayers[0].sec;
    } else {
      prevSec = validPrayers[targetIdx - 1].sec;
      targetSec = validPrayers[targetIdx].sec;
    }

    const activePrayer = validPrayers[targetIdx];
    const remainingSec = Math.max(0, targetSec - nowSec);
    const spanSec = Math.max(1, targetSec - prevSec);
    const passedSec = Math.max(0, Math.min(spanSec, nowSec - prevSec));
    const pct = Math.min(100, Math.round((passedSec / spanSec) * 100));

    return {
      key: activePrayer.key,
      name: PRAYER_NAMES[activePrayer.key] || activePrayer.key,
      time: activePrayer.time,
      countdown: formatHms(remainingSec),
      remainingSec,
      progressPercent: pct,
    };
  }

  return {
    key: nextPrayerFallback?.key || "",
    name: nextPrayerFallback?.name || "...",
    time: nextPrayerFallback?.time || "",
    countdown: nextPrayerFallback?.countdown || "--:--:--",
    remainingSec: null,
    progressPercent: 0,
  };
}

function loadAlertPrefs() {
  try {
    const raw = localStorage.getItem(ALERT_PREFS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      soundAlert:
        typeof parsed.soundAlert === "boolean" ? parsed.soundAlert : true,
      adhanAudioEnabled:
        typeof parsed.adhanAudioEnabled === "boolean"
          ? parsed.adhanAudioEnabled
          : true,
      mutedPrayers:
        parsed.mutedPrayers && typeof parsed.mutedPrayers === "object"
          ? parsed.mutedPrayers
          : {},
    };
  } catch {
    return null;
  }
}

function saveAlertPrefs(prefs) {
  try {
    localStorage.setItem(ALERT_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // تجاهل أخطاء التخزين المحلي
  }
}

function syncNativePrayerAlarms(timings, mutedPrayers) {
  try {
    const bridge = window?.SalatukNative;
    if (!bridge || typeof bridge.syncPrayerAlarms !== "function" || !timings) {
      return;
    }

    const payload = ALARM_PRAYERS.filter((key) => !mutedPrayers?.[key])
      .map((key) => ({
        key,
        time: timings[key] || "",
      }))
      .filter((item) => item.time && item.time !== "--:--");

    bridge.syncPrayerAlarms(JSON.stringify(payload));
  } catch {
    // تجاهل إذا لم يكن الجسر متاحاً
  }
}

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.35);

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // تجاهل إذا منع المتصفح تشغيل الصوت
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 7000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

async function resolveNativeOrBrowserCoords() {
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
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          };
        }
      }
    }
  } catch {
    // الانتقال للـ WebView Geolocation
  }

  if (!navigator?.geolocation) return null;

  const tryPos = (options) =>
    new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (p) =>
          resolve({
            latitude: p.coords.latitude,
            longitude: p.coords.longitude,
          }),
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

const PrayerListSection = memo(function PrayerListSection({
  stageHeight,
  loading,
  error,
  timings,
  nextPrayerKey,
  mutedPrayers,
  onUseGps,
  onToggleMute,
  onSwitchToPart0,
}) {
  return (
    <section
      style={{ height: `${stageHeight}px` }}
      className="flex flex-col justify-between py-1 overflow-hidden"
    >
      <div className="shrink-0 flex items-center justify-between px-1 pb-1 text-[11px] text-emerald-300/90">
        <span>↓ اسحب للأسفل للعودة إلى GPS والعدّاد</span>
        <button
          type="button"
          onClick={onSwitchToPart0}
          className="text-emerald-200 underline underline-offset-2"
        >
          العدّاد والأذكار
        </button>
      </div>

      {loading ? (
        <div className="my-auto text-center py-10 rounded-3xl bg-slate-900/90 border border-white/10 text-slate-400">
          جاري جلب مواقيت الصلاة...
        </div>
      ) : error ? (
        <div className="my-auto text-center py-6 px-4 bg-red-950/75 border border-red-400/30 rounded-3xl text-red-200 text-sm space-y-2.5">
          <p>{error}</p>
          <button
            type="button"
            onClick={onUseGps}
            className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-emerald-200 border border-white/15 text-xs font-bold transition"
          >
            إعادة المحاولة عبر GPS
          </button>
        </div>
      ) : (
        <div className="space-y-1.5 my-auto overflow-hidden">
          {PRAYER_ORDER.map((key) => {
            const isNext = nextPrayerKey === key;
            const isSunrise = key === "Sunrise";
            const isMuted = Boolean(mutedPrayers[key]);

            return (
              <div
                key={key}
                className={`flex items-center justify-between px-3.5 py-2 rounded-2xl border ${
                  isNext
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                    : isSunrise
                    ? "bg-slate-900/80 border-white/10 text-slate-300"
                    : "bg-slate-900/90 border-white/10 text-slate-200"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 shrink-0 rounded-full ${
                      isNext
                        ? "bg-emerald-400"
                        : isSunrise
                        ? "bg-amber-300/70"
                        : "bg-slate-600"
                    }`}
                  />
                  <div className="truncate">
                    <span className="font-semibold text-sm sm:text-base">
                      {PRAYER_NAMES[key]}
                    </span>
                    {isNext && (
                      <span className="mr-2 text-[10px] px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-300/25">
                        القادمة
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    dir="ltr"
                    className="font-mono text-sm sm:text-base font-bold"
                  >
                    {timings?.[key] || "--:--"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleMute(key)}
                    title={
                      isMuted ? "تفعيل تنبيه الصلاة" : "كتم تنبيه الصلاة"
                    }
                    className={`px-2 py-1 rounded-lg border text-[11px] ${
                      isMuted
                        ? "bg-slate-950 border-white/10 text-slate-500"
                        : "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                    }`}
                  >
                    {isMuted ? "🔇" : "🔊"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
});

export default function PrayerTimesPage({
  city,
  setCity,
  locationCoords,
  onRequestGps,
  onSearch,
  onSelectCity,
  nextPrayer,
  loading,
  error,
  timings,
  screen,
  isCompact,
}) {
  const savedPrefs = loadAlertPrefs();

  const [activePart, setActivePart] = useState(0);
  const [stageHeight, setStageHeight] = useState(() =>
    typeof window !== "undefined"
      ? Math.max(320, window.innerHeight - 230)
      : 480
  );

  const [soundAlert, setSoundAlert] = useState(
    savedPrefs ? savedPrefs.soundAlert : true
  );
  const [adhanAudioEnabled, setAdhanAudioEnabled] = useState(
    savedPrefs ? savedPrefs.adhanAudioEnabled : true
  );
  const [mutedPrayers, setMutedPrayers] = useState(
    savedPrefs ? savedPrefs.mutedPrayers : {}
  );
  const [playingAdhan, setPlayingAdhan] = useState(false);
  const [adhanNotice, setAdhanNotice] = useState("");
  const [adhanScreenData, setAdhanScreenData] = useState(null);
  const [gpsNotice, setGpsNotice] = useState("");
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const [locating, setLocating] = useState(false);
  const [liveTimer, setLiveTimer] = useState(() =>
    computeLiveTimerState(timings, nextPrayer, new Date())
  );
  const [dhikrIndex, setDhikrIndex] = useState(0);

  const stageRef = useRef(null);
  const verticalTrackRef = useRef(null);
  const dhikrCardRef = useRef(null);
  const rafRef = useRef(null);
  const audioRef = useRef(null);
  const lastAlertedRef = useRef("");
  const autoLocatedRef = useRef(false);

  const activePartRef = useRef(0);
  const stageHeightRef = useRef(stageHeight);
  const gestureRef = useRef({
    active: false,
    startY: 0,
    startTime: 0,
    lastY: 0,
    currentDelta: 0,
  });
  const dhikrGestureRef = useRef({
    active: false,
    startX: 0,
    lastX: 0,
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

  const applyDhikrTransform = useCallback((deltaX = 0, animate = true) => {
    const el = dhikrCardRef.current;
    if (!el) return;
    el.style.transition = animate
      ? "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)"
      : "none";
    el.style.transform = `translate3d(${deltaX}px, 0, 0)`;
  }, []);

  useEffect(() => {
    if (gestureRef.current.active) return;
    applyVerticalTransform(0, true);
  }, [activePart, stageHeight, applyVerticalTransform]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const activeDhikr = DAILY_ADHKAR[dhikrIndex] || DAILY_ADHKAR[0];

  useEffect(() => {
    saveAlertPrefs({ soundAlert, adhanAudioEnabled, mutedPrayers });
  }, [soundAlert, adhanAudioEnabled, mutedPrayers]);

  useEffect(() => {
    syncNativePrayerAlarms(timings, mutedPrayers);
  }, [timings, mutedPrayers]);

  useEffect(() => {
    if (locationCoords?.label) {
      setCity(locationCoords.label);
      setGpsNotice("");
    }
  }, [locationCoords, setCity]);

  useEffect(() => {
    const syncStageHeight = () => {
      if (!stageRef.current) return;
      const h = stageRef.current.clientHeight;
      if (h > 200) {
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

  useEffect(() => {
    const audio = new Audio(ADHAN_AUDIO_SRC);
    audio.preload = "auto";

    const handlePlay = () => {
      setPlayingAdhan(true);
      setAdhanNotice("");
    };
    const handleStop = () => {
      setPlayingAdhan(false);
    };
    const handleError = () => {
      setPlayingAdhan(false);
      setAdhanNotice(
        "لم يتم العثور على ./audio/adhan.mp3 — تم استخدام النغمة الاحتياطية"
      );
    };

    audio.addEventListener("play", handlePlay);
    audio.addEventListener("ended", handleStop);
    audio.addEventListener("pause", handleStop);
    audio.addEventListener("error", handleError);
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("ended", handleStop);
      audio.removeEventListener("pause", handleStop);
      audio.removeEventListener("error", handleError);
      audioRef.current = null;
    };
  }, []);

  const stopAdhan = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    try {
      window?.SalatukNative?.stopAdhan?.();
    } catch {
      // تجاهل إذا لم تتوفر الدالة على الجسر
    }
    setPlayingAdhan(false);
    setAdhanNotice("");
    setAdhanScreenData(null);
  }, []);

  useEffect(() => {
    const openAdhanOverlay = (rawKey, rawTime) => {
      const key = rawKey || liveTimer.key || nextPrayer?.key || "Maghrib";
      setAdhanScreenData({
        key,
        name: PRAYER_NAMES[key] || key,
        time: rawTime || timings?.[key] || liveTimer.time || nextPrayer?.time || "",
      });
      setPlayingAdhan(true);
    };

    const onOpenAdhanEvent = (event) => {
      openAdhanOverlay(event?.detail?.prayerKey, event?.detail?.time);
    };

    window.addEventListener("salatuk:openAdhan", onOpenAdhanEvent);

    try {
      const params = new URLSearchParams(window.location.search);
      const qAdhan = params.get("adhan");
      const qTime = params.get("time");
      if (qAdhan) {
        openAdhanOverlay(qAdhan, qTime);
      }
    } catch {
      // تجاهل أخطاء قراءة بارامترات الرابط
    }

    return () => window.removeEventListener("salatuk:openAdhan", onOpenAdhanEvent);
  }, [liveTimer.key, liveTimer.time, nextPrayer, timings]);

  const triggerPrayerNotificationAndAdhan = useCallback(
    async (prayerKey, prayerTime = "") => {
      if (!prayerKey || mutedPrayers[prayerKey]) return;

      const label = PRAYER_NAMES[prayerKey] || prayerKey;
      setAdhanScreenData({
        key: prayerKey,
        name: label,
        time: prayerTime || timings?.[prayerKey] || "",
      });

      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`حان وقت ${label}`, {
            body: prayerTime
              ? `${label} • ${prayerTime} (${city})`
              : `مواقيت الصلاة • ${city}`,
            silent: false,
          });
        } catch {
          // تجاهل إذا لم يدعم WebView إشعارات المتصفح المباشرة
        }
      }

      if (!soundAlert) return;

      if (adhanAudioEnabled && audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
          await audioRef.current.play();
          return;
        } catch {
          setAdhanNotice("اضغط على زر تشغيل الأذان للسماح بتشغيل الصوت");
        }
      }

      playSoftChime();
    },
    [adhanAudioEnabled, city, mutedPrayers, soundAlert, timings]
  );

  const requestNotifications = async () => {
    if (typeof Notification === "undefined") {
      setNotifPermission("unsupported");
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotifPermission(res);
    } catch {
      // تجاهل في حال الرفض
    }
  };

  const togglePrayerMute = useCallback((prayerKey) => {
    setMutedPrayers((prev) => ({
      ...prev,
      [prayerKey]: !prev[prayerKey],
    }));
  }, []);

  // Live 1-second timer tick for countdown, period progress, adhan alert, and native notification
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const computed = computeLiveTimerState(timings, nextPrayer, now);
      setLiveTimer(computed);

      if (computed.key) {
        try {
          window?.SalatukNative?.updateSalatCountdown?.(
            computed.name,
            computed.countdown
          );
        } catch {
          // تجاهل إذا لم يتوفر الجسر الأصلي
        }

        const alertSignature = `${now.toDateString()}_${computed.key}`;
        if (
          computed.remainingSec === 0 &&
          lastAlertedRef.current !== alertSignature
        ) {
          lastAlertedRef.current = alertSignature;
          triggerPrayerNotificationAndAdhan(computed.key, computed.time);
        }
      }
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [timings, nextPrayer, triggerPrayerNotificationAndAdhan]);

  const switchPart = useCallback(
    (nextIdx) => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      activePartRef.current = nextIdx;
      gestureRef.current.active = false;
      gestureRef.current.currentDelta = 0;
      setActivePart(nextIdx);
      applyVerticalTransform(0, true);
    },
    [applyVerticalTransform]
  );

  const scheduleFrame = useCallback((fn) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      fn();
    });
  }, []);

  const beginGesture = (clientY, targetEl) => {
    const tag = targetEl?.tagName;
    if (
      tag === "INPUT" ||
      tag === "BUTTON" ||
      tag === "LABEL" ||
      tag === "A"
    ) {
      return;
    }

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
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
      const rawDelta = clientY - gestureRef.current.startY;
      const clamped = Math.max(-100, Math.min(100, rawDelta * 0.6));
      gestureRef.current.currentDelta = clamped;
      scheduleFrame(() => {
        if (!gestureRef.current.active) return;
        applyVerticalTransform(clamped, false);
      });
    },
    [applyVerticalTransform, scheduleFrame]
  );

  const endGesture = useCallback(
    (finalClientY) => {
      if (!gestureRef.current.active) return;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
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

  const cycleDhikr = useCallback(
    (dir = 1) => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      dhikrGestureRef.current.active = false;
      dhikrGestureRef.current.currentDelta = 0;
      setDhikrIndex(
        (prev) => (prev + dir + DAILY_ADHKAR.length) % DAILY_ADHKAR.length
      );
      applyDhikrTransform(0, true);
    },
    [applyDhikrTransform]
  );

  const beginDhikrSwipe = (clientX) => {
    gestureRef.current.active = false;
    gestureRef.current.currentDelta = 0;
    applyVerticalTransform(0, true);

    dhikrGestureRef.current = {
      active: true,
      startX: clientX,
      lastX: clientX,
      currentDelta: 0,
    };
    applyDhikrTransform(0, false);
  };

  const moveDhikrSwipe = useCallback(
    (clientX) => {
      if (!dhikrGestureRef.current.active) return;
      dhikrGestureRef.current.lastX = clientX;
      const dx = clientX - dhikrGestureRef.current.startX;
      const clamped = Math.max(-64, Math.min(64, dx * 0.55));
      dhikrGestureRef.current.currentDelta = clamped;
      scheduleFrame(() => {
        if (!dhikrGestureRef.current.active) return;
        applyDhikrTransform(clamped, false);
      });
    },
    [applyDhikrTransform, scheduleFrame]
  );

  const endDhikrSwipe = useCallback(
    (finalClientX) => {
      if (!dhikrGestureRef.current.active) return;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const endX =
        typeof finalClientX === "number"
          ? finalClientX
          : dhikrGestureRef.current.lastX;
      const dx = endX - dhikrGestureRef.current.startX;

      dhikrGestureRef.current.active = false;
      dhikrGestureRef.current.currentDelta = 0;

      if (Math.abs(dx) >= DHIKR_SWIPE_THRESHOLD) {
        cycleDhikr(dx < 0 ? 1 : -1);
        return;
      }

      applyDhikrTransform(0, true);
    },
    [applyDhikrTransform, cycleDhikr]
  );

  useEffect(() => {
    const onMouseMove = (e) => {
      if (dhikrGestureRef.current.active) {
        moveDhikrSwipe(e.clientX);
        return;
      }
      moveGesture(e.clientY);
    };
    const onMouseUp = (e) => {
      if (dhikrGestureRef.current.active) {
        endDhikrSwipe(e.clientX);
        return;
      }
      endGesture(e.clientY);
    };

    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("mouseup", onMouseUp, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [moveDhikrSwipe, endDhikrSwipe, moveGesture, endGesture]);

  const handleUseGps = useCallback(async () => {
    if (locating) return;
    setLocating(true);
    setGpsNotice("");

    try {
      if (onRequestGps) {
        const res = await onRequestGps();
        if (!res) {
          setGpsNotice(
            "تعذر تحديد موقعك تلقائياً — فعّل GPS أو اكتب اسم مدينتك"
          );
        }
        return;
      }

      const pos = await resolveNativeOrBrowserCoords();
      if (!pos) {
        setGpsNotice(
          "تعذر تحديد موقعك تلقائياً — فعّل GPS أو اكتب اسم مدينتك"
        );
        return;
      }

      const { latitude, longitude } = pos;
      const data = await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10`
      );
      const detectedCity =
        data?.address?.city ||
        data?.address?.town ||
        data?.address?.village ||
        data?.address?.county ||
        data?.address?.state ||
        `${latitude.toFixed(2)}°, ${longitude.toFixed(2)}°`;

      setCity(detectedCity);
      onSelectCity?.({ city: detectedCity, lat: latitude, lng: longitude });
    } catch {
      setGpsNotice(
        "تعذر جلب الموقع أو المواقيت — حاول مجدداً أو ابحث بالمدينة"
      );
    } finally {
      setLocating(false);
    }
  }, [locating, onRequestGps, onSelectCity, setCity]);

  useEffect(() => {
    if (onRequestGps) return;
    if (autoLocatedRef.current) return;
    autoLocatedRef.current = true;
    handleUseGps();
  }, [onRequestGps, handleUseGps]);

  const compactMode = Boolean(
    isCompact || screen?.isCompact || stageHeight < 480
  );
  const progressPercent = liveTimer.progressPercent;
  const elapsedLabel = `${progressPercent}% مضى من الفترة`;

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
      className="relative h-full w-full min-w-0 flex flex-col gap-1.5 cursor-grab active:cursor-grabbing select-none overflow-hidden"
    >
      {adhanScreenData && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-sm w-full bg-slate-900 border border-emerald-300/35 rounded-3xl p-6 shadow-2xl space-y-4">
            <p className="text-xs font-bold tracking-wider uppercase text-emerald-300">
              حان الآن وقت الصلاة
            </p>
            <h2 className="text-4xl font-black text-white">
              {adhanScreenData.name}
            </h2>
            {adhanScreenData.time && (
              <p className="text-sm font-mono text-emerald-100/85">
                {adhanScreenData.time}
              </p>
            )}
            {city && <p className="text-xs text-slate-300">{city}</p>}

            <div className="pt-2 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={stopAdhan}
                className="w-full py-3.5 rounded-full bg-rose-500/85 hover:bg-rose-500 text-white font-bold text-sm border border-rose-300/30 transition"
              >
                إيقاف الأذان
              </button>
              <button
                type="button"
                onClick={() => setAdhanScreenData(null)}
                className="w-full py-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-xs font-semibold border border-white/10 transition"
              >
                إخفاء الشاشة
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="shrink-0 flex items-center justify-between px-3 py-1 rounded-full bg-slate-900/90 border border-white/10 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 shrink-0 rounded-full ${
              activePart === 0 ? "bg-emerald-400" : "bg-slate-600"
            }`}
          />
          <span className="font-semibold text-slate-200 truncate">
            {activePart === 0
              ? "الجزء 1: GPS والعدّاد والأذكار"
              : "الجزء 2: مواقيت الصلاة"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => switchPart(activePart === 0 ? 1 : 0)}
          className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35 font-bold shrink-0"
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

      <div
        ref={stageRef}
        style={{ height: `${stageHeight}px` }}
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
          <section
            style={{ height: `${stageHeight}px` }}
            className="flex flex-col justify-between gap-2 overflow-hidden"
          >
            {/* شريط البحث والتحكم العلوي المضغوط */}
            <div className="shrink-0 bg-slate-900/90 border border-white/15 rounded-2xl p-2 space-y-1.5 overflow-hidden">
              <form onSubmit={onSearch} className="flex gap-1.5">
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="ابحث عن مدينتك أو اترك GPS يحددها..."
                  className="flex-1 min-w-0 bg-white/[0.05] border border-white/10 rounded-full px-3 py-1 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-400/60"
                />
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={locating}
                  className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-emerald-300 border border-white/10 shrink-0"
                >
                  {locating ? "..." : "GPS"}
                </button>
                <button
                  type="submit"
                  className="bg-emerald-500/85 hover:bg-emerald-500 text-white px-3 py-1 rounded-full text-xs font-semibold border border-emerald-300/25 shrink-0"
                >
                  تحديث
                </button>
              </form>

              <div className="flex items-center justify-between gap-1 flex-wrap text-[10px]">
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSoundAlert((s) => !s)}
                    className={`px-2 py-0.5 rounded-full font-medium border ${
                      soundAlert
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/35"
                        : "bg-white/[0.04] text-slate-400 border-white/10"
                    }`}
                  >
                    {soundAlert ? "تنبيه: مفعّل" : "تنبيه: صامت"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdhanNotice("");
                      setAdhanAudioEnabled((v) => !v);
                    }}
                    className={`px-2 py-0.5 rounded-full border ${
                      adhanAudioEnabled
                        ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/30"
                        : "bg-white/[0.03] text-slate-400 border-white/10"
                    }`}
                  >
                    {adhanAudioEnabled
                      ? "MP3 المؤذن: مفعّل"
                      : "MP3 المؤذن: نغمة"}
                  </button>
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      playingAdhan
                        ? stopAdhan()
                        : triggerPrayerNotificationAndAdhan(
                            liveTimer.key || nextPrayer?.key || "Maghrib",
                            liveTimer.time || nextPrayer?.time || ""
                          )
                    }
                    className={`px-2 py-0.5 rounded-full font-bold border ${
                      playingAdhan
                        ? "bg-rose-500/25 text-rose-200 border-rose-400/40"
                        : "bg-emerald-500/20 text-emerald-200 border-emerald-400/35"
                    }`}
                  >
                    {playingAdhan ? "إيقاف الأذان" : "تجربة المؤذن"}
                  </button>

                  {notifPermission !== "granted" &&
                  notifPermission !== "unsupported" ? (
                    <button
                      type="button"
                      onClick={requestNotifications}
                      className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/35 font-semibold"
                    >
                      تفعيل الإشعارات
                    </button>
                  ) : (
                    <span className="text-slate-400 px-1">
                      {notifPermission === "granted"
                        ? "الإشعارات مفعّلة"
                        : "تنبيه مباشر"}
                    </span>
                  )}
                </div>
              </div>

              {gpsNotice && (
                <p className="text-[10px] text-amber-300 truncate">{gpsNotice}</p>
              )}
              {adhanNotice && (
                <p className="text-[10px] text-amber-300 truncate">
                  {adhanNotice}
                </p>
              )}
            </div>

            {/* صندوق العدّاد المدمج */}
            <div
              className={`shrink-0 bg-gradient-to-br from-emerald-400/25 via-teal-700/15 to-slate-900/90 border border-emerald-200/25 rounded-2xl text-center ${
                compactMode ? "px-3 py-2.5" : "px-4 py-3.5"
              }`}
            >
              <div className="flex items-center justify-center gap-2 text-[11px] text-emerald-200/90 mb-0.5">
                <span className="truncate">
                  الصلاة القادمة{city ? ` • ${city}` : ""}
                </span>
                {liveTimer.time && (
                  <span className="text-emerald-300/85 shrink-0">
                    ({liveTimer.time})
                  </span>
                )}
              </div>

              <h2
                className={`${
                  compactMode ? "text-xl" : "text-2xl"
                } font-black text-white leading-tight mb-1.5`}
              >
                {liveTimer.name || "..."}
              </h2>

              <div className="inline-block bg-black/40 border border-white/10 px-4 py-1.5 rounded-xl mb-2">
                <span
                  dir="ltr"
                  className={`${
                    compactMode ? "text-2xl" : "text-3xl"
                  } font-mono font-bold tracking-wider text-white`}
                >
                  {liveTimer.countdown || "--:--:--"}
                </span>
              </div>

              <div className="max-w-sm mx-auto">
                <div className="flex justify-between text-[10px] text-emerald-100/80 mb-1">
                  <span>تقدم الفترة الحالية</span>
                  <span className="font-mono">{elapsedLabel}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden border border-white/10">
                  <div
                    style={{ width: `${progressPercent}%` }}
                    className="h-full bg-gradient-to-r from-emerald-300 to-teal-200 transition-all duration-500 ease-out"
                  />
                </div>
              </div>
            </div>

            {/* صندوق الذكر المستقل مع سحب 60fps */}
            <div className="flex-1 min-h-0 w-full flex flex-col">
              <div
                ref={dhikrCardRef}
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  beginDhikrSwipe(e.clientX);
                }}
                onTouchStart={(e) => {
                  e.stopPropagation();
                  const t = e.touches?.[0];
                  if (t) beginDhikrSwipe(t.clientX);
                }}
                onTouchMove={(e) => {
                  e.stopPropagation();
                  const t = e.touches?.[0];
                  if (t) moveDhikrSwipe(t.clientX);
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  const t = e.changedTouches?.[0];
                  endDhikrSwipe(t?.clientX);
                }}
                style={{ willChange: "transform" }}
                className={`h-full w-full bg-slate-900/90 border border-emerald-300/25 rounded-2xl flex flex-col justify-between gap-1.5 cursor-ew-resize touch-pan-y ${
                  compactMode ? "p-3" : "p-4"
                }`}
              >
                <div className="shrink-0 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 text-[10px] font-bold shrink-0">
                      {activeDhikr.topic}
                    </span>
                    <span className="text-xs font-bold text-slate-200 truncate">
                      {activeDhikr.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        cycleDhikr(-1);
                      }}
                      aria-label="الذكر السابق"
                      className="w-6 h-6 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-xs text-emerald-200 flex items-center justify-center"
                    >
                      ›
                    </button>
                    <span className="text-[11px] font-mono text-emerald-200/90 bg-black/30 px-2 py-0.5 rounded-full border border-white/10">
                      {dhikrIndex + 1}/{DAILY_ADHKAR.length}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        cycleDhikr(1);
                      }}
                      aria-label="الذكر التالي"
                      className="w-6 h-6 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-xs text-emerald-200 flex items-center justify-center"
                    >
                      ‹
                    </button>
                  </div>
                </div>

                <p
                  className={`text-center font-extrabold text-white leading-relaxed my-auto px-1 py-1 ${
                    compactMode ? "text-sm" : "text-base sm:text-lg"
                  }`}
                >
                  {activeDhikr.text}
                </p>

                <div className="shrink-0 flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-[10px] text-slate-400">
                  <span>اسحب يميناً أو يساراً لتغيير الذكر</span>
                  <div className="flex items-center gap-1">
                    {DAILY_ADHKAR.map((item, idx) => (
                      <span
                        key={item.id}
                        className={`h-1.5 rounded-full ${
                          idx === dhikrIndex
                            ? "w-4 bg-emerald-400"
                            : "w-1.5 bg-white/20"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="shrink-0 flex items-center justify-center gap-2 text-[11px] text-emerald-300/90">
              <span>↑</span>
              <span>اسحب بقوة للأعلى لعرض مواقيت الصلاة</span>
            </div>
          </section>

          <PrayerListSection
            stageHeight={stageHeight}
            loading={loading}
            error={error}
            timings={timings}
            nextPrayerKey={liveTimer.key || nextPrayer?.key}
            mutedPrayers={mutedPrayers}
            onUseGps={handleUseGps}
            onToggleMute={togglePrayerMute}
            onSwitchToPart0={() => switchPart(0)}
          />
        </div>
      </div>
    </div>
  );
}