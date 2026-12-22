import { useEffect, useState, useCallback, useMemo, useRef } from "react";

export default function IntroPage({
  onFinish,
  city = "Makouda",
  loading = true,
  hasTimings = false,
  hasDates = false,
  error = "",
  nextPrayerName = "",
  nextPrayerCountdown = "",
  minDisplayMs = 900,
}) {
  const [fading, setFading] = useState(false);
  const [mountedAt] = useState(() => performance.now());

  const finishingRef = useRef(false);
  const finishTimerRef = useRef(null);

  const displayCity = (city || "").trim() || "Makouda";
  const isAppReady = Boolean(hasTimings && hasDates && !loading);

  const realProgress = useMemo(() => {
    let pct = 15;
    if (displayCity) pct += 15;
    if (hasDates) pct += 25;
    if (hasTimings) pct += 35;
    if (!loading && hasTimings) pct = 100;
    return Math.min(100, pct);
  }, [displayCity, hasDates, hasTimings, loading]);

  const finishLoading = useCallback(() => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setFading(true);
    finishTimerRef.current = setTimeout(() => {
      onFinish?.();
    }, 220);
  }, [onFinish]);

  useEffect(() => {
    return () => {
      if (finishTimerRef.current) {
        clearTimeout(finishTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAppReady || finishingRef.current) return;

    const elapsed = performance.now() - mountedAt;
    const remaining = Math.max(0, minDisplayMs - elapsed);

    const timer = setTimeout(() => {
      finishLoading();
    }, remaining);

    return () => clearTimeout(timer);
  }, [isAppReady, mountedAt, minDisplayMs, finishLoading]);

  return (
    <div
      dir="rtl"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-5 py-7 bg-slate-950 text-slate-100 select-none overflow-hidden transition-opacity duration-200 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* إضاءة خلفية زجاجية */}
      <div className="pointer-events-none fixed -top-24 -right-24 w-80 h-80 rounded-full bg-emerald-500/20 blur-3xl" />
      <div className="pointer-events-none fixed bottom-10 -left-24 w-80 h-80 rounded-full bg-teal-400/15 blur-3xl" />

      {/* شريط علوي يحتوي على زر الدخول فقط */}
      <div className="relative z-10 w-full max-w-md flex items-center justify-between gap-2 text-xs">
        <span className="px-3.5 py-1.5 rounded-full bg-white/[0.06] backdrop-blur-md border border-emerald-400/25 text-emerald-300 font-semibold truncate">
          {displayCity} • مواقيت الصلاة
        </span>

        <button
          type="button"
          onClick={finishLoading}
          className="px-4 py-1.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/35 active:scale-95 border border-emerald-400/45 text-emerald-100 font-bold shadow-lg shadow-emerald-950/40 transition shrink-0"
        >
          {isAppReady ? "فتح التطبيق ✓" : "دخول الآن"}
        </button>
      </div>

      {/* بطاقة المسجد الضخم المفصل الذي يفتح بابه */}
      <div className="relative z-10 w-full max-w-md bg-white/[0.04] backdrop-blur-xl border border-white/15 rounded-3xl p-4 sm:p-5 shadow-2xl shadow-black/40 overflow-hidden">
        <div className="relative z-10">
          <svg
            viewBox="0 0 360 215"
            className="w-full h-52 sm:h-56 overflow-visible"
            role="img"
            aria-label="مسجد ضخم مفصل يفتح أبوابه الرئيسية"
          >
            <defs>
              <linearGradient id="domeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#34d399" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#065f46" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient id="wallGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#090d16" />
              </linearGradient>
              <linearGradient id="doorPanelGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#047857" />
                <stop offset="100%" stopColor="#10b981" />
              </linearGradient>
              <radialGradient id="innerSanctuaryGlow" cx="50%" cy="60%" r="55%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#6ee7b7" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.1" />
              </radialGradient>
              <linearGradient id="lightBeam" x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* شعاع النور المنبعث من الباب المفتوح نحو الساحة */}
            <polygon
              points="154,142 206,142 246,192 114,192"
              fill="url(#lightBeam)"
              className="door-light-beam"
            />

            {/* ساحة وأرضية المسجد */}
            <rect
              x="24"
              y="182"
              width="312"
              height="4"
              rx="2"
              fill="rgba(255,255,255,0.16)"
            />
            <rect
              x="132"
              y="176"
              width="96"
              height="6"
              rx="2"
              fill="rgba(52,211,153,0.22)"
            />
            <rect
              x="140"
              y="170"
              width="80"
              height="6"
              rx="2"
              fill="rgba(52,211,153,0.3)"
            />

            {/* المئذنة اليسرى الضخمة */}
            <g>
              <rect
                x="44"
                y="44"
                width="20"
                height="138"
                rx="2"
                fill="url(#wallGrad)"
                stroke="rgba(167,243,208,0.45)"
                strokeWidth="1.5"
              />
              <rect
                x="40"
                y="88"
                width="28"
                height="4"
                rx="1.5"
                fill="#34d399"
                fillOpacity="0.6"
              />
              <rect
                x="41"
                y="64"
                width="26"
                height="3.5"
                rx="1.5"
                fill="#34d399"
                fillOpacity="0.5"
              />
              <path
                d="M44 44 Q54 20 64 44 Z"
                fill="url(#domeGrad)"
                stroke="#34d399"
                strokeWidth="1.5"
              />
              <line
                x1="54"
                y1="22"
                x2="54"
                y2="11"
                stroke="#a7f3d0"
                strokeWidth="1.6"
              />
              <circle cx="54" cy="10" r="2.6" fill="#6ee7b7" />
            </g>

            {/* المئذنة اليمنى الضخمة */}
            <g>
              <rect
                x="296"
                y="44"
                width="20"
                height="138"
                rx="2"
                fill="url(#wallGrad)"
                stroke="rgba(167,243,208,0.45)"
                strokeWidth="1.5"
              />
              <rect
                x="292"
                y="88"
                width="28"
                height="4"
                rx="1.5"
                fill="#34d399"
                fillOpacity="0.6"
              />
              <rect
                x="293"
                y="64"
                width="26"
                height="3.5"
                rx="1.5"
                fill="#34d399"
                fillOpacity="0.5"
              />
              <path
                d="M296 44 Q306 20 316 44 Z"
                fill="url(#domeGrad)"
                stroke="#34d399"
                strokeWidth="1.5"
              />
              <line
                x1="306"
                y1="22"
                x2="306"
                y2="11"
                stroke="#a7f3d0"
                strokeWidth="1.6"
              />
              <circle cx="306" cy="10" r="2.6" fill="#6ee7b7" />
            </g>

            {/* القبتان الجانبيتان */}
            <path
              d="M78 104 Q102 74 126 104 Z"
              fill="url(#domeGrad)"
              stroke="#34d399"
              strokeWidth="1.5"
            />
            <circle cx="102" cy="76" r="2.2" fill="#a7f3d0" />

            <path
              d="M234 104 Q258 74 282 104 Z"
              fill="url(#domeGrad)"
              stroke="#34d399"
              strokeWidth="1.5"
            />
            <circle cx="258" cy="76" r="2.2" fill="#a7f3d0" />

            {/* القبة المركزية الضخمة */}
            <path
              d="M122 92 Q180 24 238 92 Z"
              fill="url(#domeGrad)"
              stroke="#6ee7b7"
              strokeWidth="2"
            />
            <path
              d="M144 92 Q180 42 216 92"
              fill="none"
              stroke="rgba(167,243,208,0.45)"
              strokeWidth="1.2"
              strokeDasharray="4 4"
            />
            <line
              x1="180"
              y1="36"
              x2="180"
              y2="16"
              stroke="#a7f3d0"
              strokeWidth="2"
            />
            <circle
              cx="180"
              cy="15"
              r="3.4"
              fill="#6ee7b7"
              className="masjid-lamp"
            />

            {/* جسم المسجد الرئيسي */}
            <rect
              x="66"
              y="92"
              width="228"
              height="90"
              rx="4"
              fill="url(#wallGrad)"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.6"
            />

            {/* شريط زخرفي علوي للواجهة */}
            <rect
              x="72"
              y="98"
              width="216"
              height="7"
              rx="2"
              fill="rgba(52,211,153,0.14)"
              stroke="rgba(52,211,153,0.35)"
              strokeWidth="0.9"
            />

            {/* نوافذ مقوّسة مضيئة على اليسار واليمين */}
            <path
              d="M88 154 L88 126 A10 10 0 0 1 108 126 L108 154 Z"
              fill="rgba(52,211,153,0.18)"
              stroke="#34d399"
              strokeWidth="1.3"
              className="masjid-lamp"
            />
            <path
              d="M116 154 L116 126 A10 10 0 0 1 136 126 L136 154 Z"
              fill="rgba(52,211,153,0.18)"
              stroke="#34d399"
              strokeWidth="1.3"
              className="masjid-lamp"
            />
            <path
              d="M224 154 L224 126 A10 10 0 0 1 244 126 L244 154 Z"
              fill="rgba(52,211,153,0.18)"
              stroke="#34d399"
              strokeWidth="1.3"
              className="masjid-lamp"
            />
            <path
              d="M252 154 L252 126 A10 10 0 0 1 272 126 L272 154 Z"
              fill="rgba(52,211,153,0.18)"
              stroke="#34d399"
              strokeWidth="1.3"
              className="masjid-lamp"
            />

            {/* إطار البوابة الرئيسية الضخمة */}
            <path
              d="M146 182 L146 124 Q180 94 214 124 L214 182 Z"
              fill="#020617"
              stroke="#6ee7b7"
              strokeWidth="2"
            />

            {/* باطن الباب المضاء من الداخل عند الفتح */}
            <path
              d="M151 182 L151 127 Q180 101 209 127 L209 182 Z"
              fill="url(#innerSanctuaryGlow)"
            />

            {/* الضلفة اليسرى للباب تفتح نحو اليسار */}
            <g className="door-left" style={{ transformOrigin: "151px 182px" }}>
              <rect
                x="151"
                y="124"
                width="29"
                height="58"
                rx="1.5"
                fill="url(#doorPanelGrad)"
                stroke="#a7f3d0"
                strokeWidth="1.3"
              />
              <rect
                x="155"
                y="130"
                width="21"
                height="18"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.5)"
                strokeWidth="1"
              />
              <rect
                x="155"
                y="153"
                width="21"
                height="22"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.5)"
                strokeWidth="1"
              />
            </g>

            {/* الضلفة اليمنى للباب تفتح نحو اليمين */}
            <g className="door-right" style={{ transformOrigin: "209px 182px" }}>
              <rect
                x="180"
                y="124"
                width="29"
                height="58"
                rx="1.5"
                fill="url(#doorPanelGrad)"
                stroke="#a7f3d0"
                strokeWidth="1.3"
              />
              <rect
                x="184"
                y="130"
                width="21"
                height="18"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.5)"
                strokeWidth="1"
              />
              <rect
                x="184"
                y="153"
                width="21"
                height="22"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.5)"
                strokeWidth="1"
              />
            </g>
          </svg>

          <style>{`
            .door-left {
              animation: openLeftDoor 2.2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .door-right {
              animation: openRightDoor 2.2s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .door-light-beam {
              animation: beamFadeIn 2.2s ease-out forwards;
            }
            .masjid-lamp {
              animation: lampPulse 1.8s ease-in-out infinite alternate;
            }

            @keyframes openLeftDoor {
              0% {
                transform: perspective(260px) rotateY(0deg);
              }
              100% {
                transform: perspective(260px) rotateY(68deg);
              }
            }
            @keyframes openRightDoor {
              0% {
                transform: perspective(260px) rotateY(0deg);
              }
              100% {
                transform: perspective(260px) rotateY(-68deg);
              }
            }
            @keyframes beamFadeIn {
              0% {
                opacity: 0.1;
                transform: scaleY(0.7);
              }
              100% {
                opacity: 1;
                transform: scaleY(1);
              }
            }
            @keyframes lampPulse {
              0% {
                opacity: 0.45;
              }
              100% {
                opacity: 1;
              }
            }
          `}</style>

          {/* حالة التحميل الحقيقي */}
          <div className="mt-2.5 text-center space-y-1">
            {error ? (
              <p className="text-xs font-bold text-amber-300">{error}</p>
            ) : (
              <>
                <p className="text-sm font-bold text-emerald-300">
                  {loading
                    ? "تُفتح أبواب المسجد... جاري جلب المواقيت"
                    : isAppReady
                    ? "اكتمل تحميل البيانات"
                    : "جاري تهيئة الواجهة..."}
                </p>

                {nextPrayerName ? (
                  <p className="text-xs text-slate-300">
                    الصلاة القادمة:{" "}
                    <span className="font-bold text-emerald-200">
                      {nextPrayerName}
                    </span>{" "}
                    {nextPrayerCountdown && nextPrayerCountdown !== "--:--:--" ? (
                      <span dir="ltr" className="font-mono text-emerald-300">
                        ({nextPrayerCountdown})
                      </span>
                    ) : null}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    المرحلة الحالية:{" "}
                    {loading ? "الاتصال بمصدر المواقيت" : "مزامنة التاريخ"}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* شريط التقدم الحقيقي */}
      <div className="relative z-10 w-full max-w-md space-y-1.5">
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>
            {hasTimings ? "مواقيت المدينة جاهزة" : "بانتظار مواقيت المدينة"}
          </span>
          <span className="font-mono text-emerald-300">{realProgress}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-white/[0.06] overflow-hidden border border-white/10">
          <div
            style={{ width: `${realProgress}%` }}
            className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-300"
          />
        </div>
      </div>
    </div>
  );
}