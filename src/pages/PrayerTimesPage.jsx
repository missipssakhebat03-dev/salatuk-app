import { useState, useEffect, useRef, useCallback } from "react";

const PRAYER_NAMES = {
  Fajr: "الفجر",
  Sunrise: "الشروق",
  Dhuhr: "الظهر",
  Asr: "العصر",
  Maghrib: "المغرب",
  Isha: "العشاء",
};

const PRAYER_ORDER = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
const QUICK_CITIES = ["Tizi Ouzou", "Algiers", "Boumerdes", "Bejaia", "Oran"];
const ADHAN_AUDIO_SRC = "./audio/adhan.mp3";

const HARD_SWIPE_DISTANCE = 85;
const HARD_SWIPE_VELOCITY = 0.55;

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const clean = timeStr.split(" ")[0];
  const [h, m] = clean.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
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
        if (status?.location !== "granted" && status?.coarseLocation !== "granted") {
          const req = await geo.requestPermissions();
          if (req?.location !== "granted" && req?.coarseLocation !== "granted") {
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
        (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude }),
        reject,
        options
      );
    });

  try {
    return await tryPos({ enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
  } catch {
    try {
      return await tryPos({ enableHighAccuracy: false, timeout: 7000, maximumAge: 300000 });
    } catch {
      return null;
    }
  }
}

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
  const [activePart, setActivePart] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [stageHeight, setStageHeight] = useState(() =>
    typeof window !== "undefined" ? Math.max(320, window.innerHeight - 230) : 480
  );

  const [soundAlert, setSoundAlert] = useState(true);
  const [adhanAudioEnabled, setAdhanAudioEnabled] = useState(true);
  const [mutedPrayers, setMutedPrayers] = useState({});
  const [playingAdhan, setPlayingAdhan] = useState(false);
  const [adhanNotice, setAdhanNotice] = useState("");
  const [gpsNotice, setGpsNotice] = useState("");
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const [locating, setLocating] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [elapsedLabel, setElapsedLabel] = useState("0% مضى من الفترة");

  const stageRef = useRef(null);
  const audioRef = useRef(null);
  const lastAlertedRef = useRef("");
  const autoLocatedRef = useRef(false);
  const gestureRef = useRef({
    active: false,
    startY: 0,
    startTime: 0,
    lastY: 0,
  });

  // مزامنة اسم الموقع مع locationCoords الموحّد من App.jsx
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
      setAdhanNotice("لم يتم العثور على ./audio/adhan.mp3 — تم استخدام النغمة الاحتياطية");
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

  const triggerPrayerNotificationAndAdhan = useCallback(
    async (prayerKey, prayerTime = "") => {
      if (!prayerKey || mutedPrayers[prayerKey]) return;

      const label = PRAYER_NAMES[prayerKey] || prayerKey;

      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification(`حان وقت ${label}`, {
            body: prayerTime ? `${label} • ${prayerTime} (${city})` : `مواقيت الصلاة • ${city}`,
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
    [adhanAudioEnabled, city, mutedPrayers, soundAlert]
  );

  const stopAdhan = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setPlayingAdhan(false);
  }, []);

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

  const togglePrayerMute = (prayerKey) => {
    setMutedPrayers((prev) => ({
      ...prev,
      [prayerKey]: !prev[prayerKey],
    }));
  };

  useEffect(() => {
    if (!timings || !nextPrayer?.key) return;

    const now = new Date();
    const nowMin =
      now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;

    const fivePrayers = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
    const nextIdx = fivePrayers.indexOf(nextPrayer.key);

    let prevMin = 0;
    let targetMin = 0;

    if (nextIdx > 0) {
      prevMin = parseTimeToMinutes(timings[fivePrayers[nextIdx - 1]]);
      targetMin = parseTimeToMinutes(timings[nextPrayer.key]);
    } else {
      prevMin = parseTimeToMinutes(timings["Isha"]);
      targetMin = parseTimeToMinutes(timings["Fajr"]) + 24 * 60;
    }

    const fajrMin = parseTimeToMinutes(timings["Fajr"]);
    const adjustedNow =
      nextIdx === 0 && nowMin < fajrMin ? nowMin + 24 * 60 : nowMin;

    const span = Math.max(1, targetMin - prevMin);
    const passed = Math.max(0, Math.min(span, adjustedNow - prevMin));
    const pct = Math.min(100, Math.round((passed / span) * 100));

    setProgressPercent(pct);
    setElapsedLabel(`${pct}% مضى من الفترة`);

    const alertSignature = `${now.toDateString()}_${nextPrayer.key}`;
    if (
      nextPrayer.countdown === "00:00:00" &&
      lastAlertedRef.current !== alertSignature
    ) {
      lastAlertedRef.current = alertSignature;
      triggerPrayerNotificationAndAdhan(nextPrayer.key, nextPrayer.time);
    }
  }, [timings, nextPrayer, triggerPrayerNotificationAndAdhan]);

  const switchPart = useCallback((nextIdx) => {
    setActivePart(nextIdx);
    setDragY(0);
    setIsDragging(false);
    gestureRef.current.active = false;
  }, []);

  const beginGesture = (clientY, targetEl) => {
    const tag = targetEl?.tagName;
    if (tag === "INPUT" || tag === "BUTTON" || tag === "LABEL" || tag === "A") return;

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
    setDragY(Math.max(-110, Math.min(110, deltaY * 0.65)));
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

  const handleQuickCity = (presetCity) => {
    setGpsNotice("");
    setCity(presetCity);
    onSelectCity?.(presetCity);
  };

  const handleUseGps = useCallback(async () => {
    if (locating) return;
    setLocating(true);
    setGpsNotice("");

    try {
      if (onRequestGps) {
        const res = await onRequestGps();
        if (!res) {
          setGpsNotice("تعذر تحديد موقعك تلقائياً — فعّل GPS أو اكتب اسم مدينتك");
        }
        return;
      }

      const pos = await resolveNativeOrBrowserCoords();
      if (!pos) {
        setGpsNotice("تعذر تحديد موقعك تلقائياً — فعّل GPS أو اكتب اسم مدينتك");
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
      setGpsNotice("تعذر جلب الموقع أو المواقيت — حاول مجدداً أو ابحث بالمدينة");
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

  const compactMode = Boolean(isCompact || screen?.isCompact || stageHeight < 420);
  const baseTranslateY = activePart === 0 ? 0 : -stageHeight;
  const combinedTranslateY = baseTranslateY + dragY;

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
      className="h-full w-full min-w-0 flex flex-col gap-2 cursor-grab active:cursor-grabbing select-none overflow-hidden"
    >
      <div className="shrink-0 flex items-center justify-between px-3.5 py-2 rounded-full bg-white/[0.04] backdrop-blur-md border border-white/10 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 shrink-0 rounded-full transition ${
              activePart === 0 ? "bg-emerald-400 scale-125" : "bg-slate-600"
            }`}
          />
          <span className="font-semibold text-slate-200 truncate">
            {activePart === 0 ? "الجزء 1: GPS والعدّاد" : "الجزء 2: مواقيت الصلاة"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => switchPart(activePart === 0 ? 1 : 0)}
          className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/35 font-bold transition shrink-0"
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
          style={{
            transform: `translateY(${combinedTranslateY}px)`,
            transition: isDragging
              ? "none"
              : "transform 380ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="w-full"
        >
          <section
            style={{ height: `${stageHeight}px` }}
            className="flex flex-col justify-between gap-2 overflow-y-auto"
          >
            <div className="bg-white/[0.04] backdrop-blur-xl border border-white/15 rounded-3xl p-3.5 shadow-xl shadow-black/25">
              <form onSubmit={onSearch} className="flex gap-2 mb-2.5">
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="ابحث عن مدينتك أو اترك GPS يحددها..."
                  className="flex-1 min-w-0 bg-white/[0.05] backdrop-blur-md border border-white/10 rounded-full px-3.5 py-2 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-emerald-400/60"
                />
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={locating}
                  className="px-3 py-2 rounded-full text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-emerald-300 border border-white/10 transition shrink-0"
                >
                  {locating ? "..." : "GPS"}
                </button>
                <button
                  type="submit"
                  className="bg-emerald-500/85 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold backdrop-blur-md border border-emerald-300/25 transition shrink-0"
                >
                  تحديث
                </button>
              </form>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CITIES.map((preset) => {
                    const active = city.toLowerCase() === preset.toLowerCase();
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleQuickCity(preset)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                          active
                            ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/40"
                            : "bg-white/[0.03] text-slate-400 border-white/10 hover:text-slate-200"
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSoundAlert((s) => !s)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                      soundAlert
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/35"
                        : "bg-white/[0.04] text-slate-400 border-white/10"
                    }`}
                  >
                    {soundAlert ? "تنبيه: مفعّل" : "تنبيه: صامت"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      playingAdhan
                        ? stopAdhan()
                        : triggerPrayerNotificationAndAdhan(
                            nextPrayer?.key || "Maghrib",
                            nextPrayer?.time || ""
                          )
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                      playingAdhan
                        ? "bg-rose-500/25 text-rose-200 border-rose-400/40"
                        : "bg-emerald-500/20 text-emerald-200 border-emerald-400/35"
                    }`}
                  >
                    {playingAdhan ? "إيقاف الأذان" : "تجربة المؤذن"}
                  </button>
                </div>
              </div>

              <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2 flex-wrap text-[11px]">
                <button
                  type="button"
                  onClick={() => setAdhanAudioEnabled((v) => !v)}
                  className={`px-2.5 py-1 rounded-full border transition ${
                    adhanAudioEnabled
                      ? "bg-emerald-500/15 text-emerald-200 border-emerald-400/30"
                      : "bg-white/[0.03] text-slate-400 border-white/10"
                  }`}
                >
                  {adhanAudioEnabled ? "MP3 المؤذن: مفعّل" : "MP3 المؤذن: نغمة فقط"}
                </button>

                {notifPermission !== "granted" && notifPermission !== "unsupported" ? (
                  <button
                    type="button"
                    onClick={requestNotifications}
                    className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/35 font-semibold"
                  >
                    تفعيل الإشعارات
                  </button>
                ) : (
                  <span className="text-slate-400">
                    {notifPermission === "granted" ? "الإشعارات مفعّلة" : "تنبيه داخل التطبيق"}
                  </span>
                )}
              </div>

              {gpsNotice && (
                <p className="mt-1.5 text-[11px] text-amber-300">{gpsNotice}</p>
              )}
              {adhanNotice && (
                <p className="mt-1.5 text-[11px] text-amber-300">{adhanNotice}</p>
              )}
            </div>

            <div
              className={`bg-gradient-to-br from-emerald-500/30 via-teal-600/20 to-slate-900/60 backdrop-blur-xl border border-emerald-300/25 rounded-3xl text-center shadow-2xl shadow-emerald-950/40 ${
                compactMode ? "p-3.5" : "p-5"
              }`}
            >
              <p className="text-emerald-200/90 text-xs mb-1">
                الصلاة القادمة{city ? ` • ${city}` : ""}
              </p>
              <h2
                className={`${
                  compactMode ? "text-2xl" : "text-3xl"
                } font-black text-white mb-1`}
              >
                {nextPrayer?.name || "..."}
              </h2>
              <p className="text-emerald-100/80 text-xs mb-2.5">
                {nextPrayer?.time ? `على الساعة ${nextPrayer.time}` : ""}
              </p>

              <div className="inline-block bg-black/30 backdrop-blur-md border border-white/10 px-5 py-1.5 rounded-2xl mb-2.5">
                <span
                  dir="ltr"
                  className={`${
                    compactMode ? "text-2xl" : "text-3xl"
                  } font-mono font-bold tracking-widest text-white`}
                >
                  {nextPrayer?.countdown || "--:--:--"}
                </span>
              </div>

              <div className="max-w-xs mx-auto">
                <div className="flex justify-between text-[11px] text-emerald-100/75 mb-1">
                  <span>تقدم الفترة الحالية</span>
                  <span className="font-mono">{elapsedLabel}</span>
                </div>
                <div className="w-full h-2 rounded-full bg-black/30 overflow-hidden border border-white/10">
                  <div
                    style={{ width: `${progressPercent}%` }}
                    className="h-full bg-gradient-to-r from-emerald-300 to-teal-200 transition-all duration-500 ease-out"
                  />
                </div>
              </div>
            </div>

            <div className="shrink-0 flex items-center justify-center gap-2 py-0.5 text-xs text-emerald-300/90">
              <span className="animate-bounce">↑</span>
              <span>اسحب بقوة للأعلى لعرض مواقيت الصلاة</span>
            </div>
          </section>

          <section
            style={{ height: `${stageHeight}px` }}
            className="flex flex-col justify-between py-1 overflow-y-auto"
          >
            <div className="shrink-0 flex items-center justify-center gap-2 pb-1 text-xs text-emerald-300/90">
              <span className="animate-bounce">↓</span>
              <span>اسحب بقوة للأسفل للعودة إلى GPS والعدّاد</span>
            </div>

            {loading ? (
              <div className="my-auto text-center py-10 rounded-3xl bg-white/[0.03] backdrop-blur-md border border-white/10 text-slate-400">
                جاري جلب مواقيت الصلاة...
              </div>
            ) : error ? (
              <div className="my-auto text-center py-6 bg-red-500/10 backdrop-blur-md border border-red-400/30 rounded-3xl text-red-200 text-sm">
                {error}
              </div>
            ) : (
              <div className="space-y-2 my-auto">
                {PRAYER_ORDER.map((key) => {
                  const isNext = nextPrayer?.key === key;
                  const isSunrise = key === "Sunrise";
                  const isMuted = Boolean(mutedPrayers[key]);

                  return (
                    <div
                      key={key}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl backdrop-blur-md border transition ${
                        isNext
                          ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200 shadow-lg shadow-emerald-950/30"
                          : isSunrise
                          ? "bg-white/[0.025] border-white/10 text-slate-300"
                          : "bg-white/[0.04] border-white/10 text-slate-200"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 shrink-0 rounded-full ${
                            isNext
                              ? "bg-emerald-400 animate-pulse shadow-sm shadow-emerald-300"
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
                        <span dir="ltr" className="font-mono text-sm sm:text-base font-bold">
                          {timings?.[key] || "--:--"}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePrayerMute(key)}
                          title={isMuted ? "تفعيل تنبيه الصلاة" : "كتم تنبيه الصلاة"}
                          className={`px-2 py-1 rounded-lg border text-[11px] transition ${
                            isMuted
                              ? "bg-slate-900/60 border-white/10 text-slate-500"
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
        </div>
      </div>
    </div>
  );
}