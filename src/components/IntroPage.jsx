import { useEffect, useState, useCallback, useMemo, useRef } from "react";

const LIGHT_MOTES = [
  { cx: 164, cy: 152, r: 1.5, delay: "0s", dur: "2.6s" },
  { cx: 180, cy: 144, r: 2.1, delay: "0.45s", dur: "2.9s" },
  { cx: 196, cy: 154, r: 1.6, delay: "0.9s", dur: "2.5s" },
  { cx: 172, cy: 132, r: 1.3, delay: "1.2s", dur: "3.1s" },
  { cx: 188, cy: 130, r: 1.4, delay: "0.7s", dur: "2.8s" },
];

function setNativeBannerHidden(hidden) {
  const bridge = window?.SalatukNative;
  try {
    if (bridge && typeof bridge.setBannerVisible === "function") {
      bridge.setBannerVisible(!hidden);
    } else if (hidden && bridge && typeof bridge.setBannerSlotBounds === "function") {
      bridge.setBannerSlotBounds(-9999, 0, 0);
    }
  } catch {
    // تجاهل في حال عدم توفر الجسر الأصلي
  }
}

export default function IntroPage({
  onFinish,
  city = "Makouda",
  loading = true,
  hasTimings = false,
  hasDates = false,
  error = "",
  nextPrayerName = "",
  nextPrayerCountdown = "",
  minDisplayMs = 1100,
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
    }, 260);
  }, [onFinish]);

  // إخفاء إعلان البنر أثناء عرض شاشة المقدمة وإعادته عند الإغلاق
  useEffect(() => {
    setNativeBannerHidden(true);

    return () => {
      setNativeBannerHidden(false);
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
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-5 py-7 bg-slate-950 text-slate-100 select-none overflow-hidden transition-all duration-300 ${
        fading
          ? "opacity-0 scale-[1.02] pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      {/* إضاءة خلفية زجاجية متحركة */}
      <div className="pointer-events-none fixed -top-24 -right-24 w-80 h-80 rounded-full bg-emerald-500/20 blur-3xl ambient-orb-a" />
      <div className="pointer-events-none fixed bottom-10 -left-24 w-80 h-80 rounded-full bg-teal-400/15 blur-3xl ambient-orb-b" />

      {/* شريط علوي يحتوي على اسم المدينة وزر الدخول */}
      <div className="relative z-10 w-full max-w-md flex items-center justify-between gap-2 text-xs">
        <span className="px-3.5 py-1.5 rounded-full bg-white/[0.06] backdrop-blur-md border border-emerald-400/25 text-emerald-300 font-semibold truncate flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span className="truncate">{displayCity} • مواقيت الصلاة</span>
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
      <div className="relative z-10 w-full max-w-md bg-white/[0.04] backdrop-blur-xl border border-white/15 rounded-3xl p-4 sm:p-5 shadow-2xl shadow-black/45 overflow-hidden">
        <div className="relative z-10">
          <svg
            viewBox="0 0 360 220"
            className="w-full h-52 sm:h-60 overflow-visible"
            role="img"
            aria-label="مسجد ضخم مفصل يفتح أبوابه الرئيسية"
          >
            <defs>
              <linearGradient id="domeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.55" />
                <stop offset="55%" stopColor="#10b981" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#064e3b" stopOpacity="0.92" />
              </linearGradient>
              <linearGradient id="wallGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#090d16" />
              </linearGradient>
              <linearGradient id="doorPanelGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#047857" />
                <stop offset="55%" stopColor="#059669" />
                <stop offset="100%" stopColor="#34d399" />
              </linearGradient>
              <radialGradient id="innerSanctuaryGlow" cx="50%" cy="58%" r="58%">
                <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.98" />
                <stop offset="45%" stopColor="#6ee7b7" stopOpacity="0.78" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.08" />
              </radialGradient>
              <linearGradient id="lightBeam" x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.52" />
                <stop offset="65%" stopColor="#34d399" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* شعاع النور المنبعث من الباب المفتوح نحو الساحة */}
            <polygon
              points="152,140 208,140 254,196 106,196"
              fill="url(#lightBeam)"
              className="door-light-beam"
            />

            {/* جزيئات النور المتصاعدة من البوابة */}
            {LIGHT_MOTES.map((mote, i) => (
              <circle
                key={i}
                cx={mote.cx}
                cy={mote.cy}
                r={mote.r}
                fill="#fef08a"
                className="sanctuary-mote"
                style={{
                  animationDelay: mote.delay,
                  animationDuration: mote.dur,
                }}
              />
            ))}

            {/* ساحة ودرجات المسجد */}
            <rect
              x="20"
              y="186"
              width="320"
              height="4.5"
              rx="2.2"
              fill="rgba(255,255,255,0.16)"
            />
            <rect
              x="126"
              y="180"
              width="108"
              height="6"
              rx="2"
              fill="rgba(52,211,153,0.22)"
            />
            <rect
              x="135"
              y="174"
              width="90"
              height="6"
              rx="2"
              fill="rgba(52,211,153,0.32)"
            />

            {/* المئذنة اليسرى الضخمة */}
            <g className="minaret-left">
              <rect
                x="44"
                y="44"
                width="20"
                height="142"
                rx="2"
                fill="url(#wallGrad)"
                stroke="rgba(167,243,208,0.45)"
                strokeWidth="1.5"
              />
              {/* شرفات المئذنة */}
              <rect
                x="39"
                y="88"
                width="30"
                height="4.5"
                rx="1.5"
                fill="#34d399"
                fillOpacity="0.65"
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
              {/* فتحة مئذنة صغيرة */}
              <path
                d="M50 124 L50 112 A4 4 0 0 1 58 112 L58 124 Z"
                fill="rgba(110,231,183,0.22)"
                stroke="#34d399"
                strokeWidth="1"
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
                y2="10"
                stroke="#a7f3d0"
                strokeWidth="1.6"
              />
              <circle cx="54" cy="9.5" r="2.6" fill="#fef08a" className="masjid-lamp" />
            </g>

            {/* المئذنة اليمنى الضخمة */}
            <g className="minaret-right">
              <rect
                x="296"
                y="44"
                width="20"
                height="142"
                rx="2"
                fill="url(#wallGrad)"
                stroke="rgba(167,243,208,0.45)"
                strokeWidth="1.5"
              />
              <rect
                x="291"
                y="88"
                width="30"
                height="4.5"
                rx="1.5"
                fill="#34d399"
                fillOpacity="0.65"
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
                d="M302 124 L302 112 A4 4 0 0 1 310 112 L310 124 Z"
                fill="rgba(110,231,183,0.22)"
                stroke="#34d399"
                strokeWidth="1"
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
                y2="10"
                stroke="#a7f3d0"
                strokeWidth="1.6"
              />
              <circle cx="306" cy="9.5" r="2.6" fill="#fef08a" className="masjid-lamp" />
            </g>

            {/* القبتان الجانبيتان */}
            <g>
              <path
                d="M78 104 Q102 74 126 104 Z"
                fill="url(#domeGrad)"
                stroke="#34d399"
                strokeWidth="1.5"
              />
              <line x1="102" y1="78" x2="102" y2="71" stroke="#a7f3d0" strokeWidth="1.3" />
              <circle cx="102" cy="70" r="2.1" fill="#a7f3d0" />
            </g>

            <g>
              <path
                d="M234 104 Q258 74 282 104 Z"
                fill="url(#domeGrad)"
                stroke="#34d399"
                strokeWidth="1.5"
              />
              <line x1="258" y1="78" x2="258" y2="71" stroke="#a7f3d0" strokeWidth="1.3" />
              <circle cx="258" cy="70" r="2.1" fill="#a7f3d0" />
            </g>

            {/* القبة المركزية الضخمة */}
            <g className="main-dome">
              <path
                d="M122 92 Q180 22 238 92 Z"
                fill="url(#domeGrad)"
                stroke="#6ee7b7"
                strokeWidth="2"
              />
              {/* أضلاع زخرفية للقبة */}
              <path
                d="M144 92 Q180 40 216 92"
                fill="none"
                stroke="rgba(167,243,208,0.45)"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <path
                d="M162 92 Q180 48 198 92"
                fill="none"
                stroke="rgba(254,240,138,0.35)"
                strokeWidth="1"
              />
              {/* هلال وقمة القبة */}
              <line
                x1="180"
                y1="34"
                x2="180"
                y2="14"
                stroke="#a7f3d0"
                strokeWidth="2"
              />
              <path
                d="M177.5 11.5 A3.5 3.5 0 1 0 182.5 11.5 A2.6 2.6 0 1 1 177.5 11.5 Z"
                fill="#fef08a"
                className="masjid-lamp"
              />
            </g>

            {/* جسم المسجد الرئيسي */}
            <rect
              x="66"
              y="92"
              width="228"
              height="94"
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

            {/* نوافذ مقوّسة مضيئة مع قوس داخلي */}
            {[88, 116, 224, 252].map((x) => (
              <g key={x} className="masjid-lamp">
                <path
                  d={`M${x} 156 L${x} 126 A10 10 0 0 1 ${x + 20} 126 L${x + 20} 156 Z`}
                  fill="rgba(52,211,153,0.18)"
                  stroke="#34d399"
                  strokeWidth="1.3"
                />
                <line
                  x1={x + 10}
                  y1="117"
                  x2={x + 10}
                  y2="155"
                  stroke="rgba(167,243,208,0.38)"
                  strokeWidth="0.9"
                />
                <line
                  x1={x + 2}
                  y1="138"
                  x2={x + 18}
                  y2="138"
                  stroke="rgba(167,243,208,0.38)"
                  strokeWidth="0.9"
                />
              </g>
            ))}

            {/* إطار البوابة الرئيسية الضخمة */}
            <path
              d="M144 186 L144 123 Q180 92 216 123 L216 186 Z"
              fill="#020617"
              stroke="#6ee7b7"
              strokeWidth="2.1"
            />

            {/* باطن الباب المضاء من الداخل عند الفتح */}
            <path
              d="M150 186 L150 126 Q180 99 210 126 L210 186 Z"
              fill="url(#innerSanctuaryGlow)"
            />

            {/* الضلفة اليسرى للباب تفتح نحو اليسار */}
            <g className="door-left" style={{ transformOrigin: "150px 186px" }}>
              <rect
                x="150"
                y="124"
                width="30"
                height="62"
                rx="1.5"
                fill="url(#doorPanelGrad)"
                stroke="#a7f3d0"
                strokeWidth="1.3"
              />
              <rect
                x="154.5"
                y="130"
                width="21"
                height="19"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.55)"
                strokeWidth="1"
              />
              <rect
                x="154.5"
                y="154"
                width="21"
                height="24"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.55)"
                strokeWidth="1"
              />
              <circle cx="176" cy="156" r="1.4" fill="#fef08a" />
            </g>

            {/* الضلفة اليمنى للباب تفتح نحو اليمين */}
            <g className="door-right" style={{ transformOrigin: "210px 186px" }}>
              <rect
                x="180"
                y="124"
                width="30"
                height="62"
                rx="1.5"
                fill="url(#doorPanelGrad)"
                stroke="#a7f3d0"
                strokeWidth="1.3"
              />
              <rect
                x="184.5"
                y="130"
                width="21"
                height="19"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.55)"
                strokeWidth="1"
              />
              <rect
                x="184.5"
                y="154"
                width="21"
                height="24"
                rx="1.5"
                fill="none"
                stroke="rgba(236,253,245,0.55)"
                strokeWidth="1"
              />
              <circle cx="184" cy="156" r="1.4" fill="#fef08a" />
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
              transform-origin: 180px 140px;
              animation: beamFadeIn 2.2s ease-out forwards;
            }
            .masjid-lamp {
              animation: lampPulse 2s ease-in-out infinite alternate;
            }
            .sanctuary-mote {
              animation: moteRise ease-in-out infinite;
            }
            .ambient-orb-a {
              animation: orbDriftA 7s ease-in-out infinite alternate;
            }
            .ambient-orb-b {
              animation: orbDriftB 8.5s ease-in-out infinite alternate;
            }

            @keyframes openLeftDoor {
              0% {
                transform: perspective(280px) rotateY(0deg);
              }
              100% {
                transform: perspective(280px) rotateY(70deg);
              }
            }
            @keyframes openRightDoor {
              0% {
                transform: perspective(280px) rotateY(0deg);
              }
              100% {
                transform: perspective(280px) rotateY(-70deg);
              }
            }
            @keyframes beamFadeIn {
              0% {
                opacity: 0.08;
                transform: scaleY(0.65);
              }
              100% {
                opacity: 1;
                transform: scaleY(1);
              }
            }
            @keyframes lampPulse {
              0% {
                opacity: 0.5;
              }
              100% {
                opacity: 1;
              }
            }
            @keyframes moteRise {
              0% {
                opacity: 0;
                transform: translateY(8px) scale(0.7);
              }
              45% {
                opacity: 0.9;
              }
              100% {
                opacity: 0;
                transform: translateY(-26px) scale(1.1);
              }
            }
            @keyframes orbDriftA {
              0% {
                transform: translate(0, 0) scale(1);
              }
              100% {
                transform: translate(-18px, 16px) scale(1.08);
              }
            }
            @keyframes orbDriftB {
              0% {
                transform: translate(0, 0) scale(1);
              }
              100% {
                transform: translate(20px, -14px) scale(1.06);
              }
            }

            @media (prefers-reduced-motion: reduce) {
              .door-left,
              .door-right,
              .door-light-beam,
              .masjid-lamp,
              .sanctuary-mote,
              .ambient-orb-a,
              .ambient-orb-b {
                animation: none !important;
              }
              .door-left {
                transform: perspective(280px) rotateY(70deg);
              }
              .door-right {
                transform: perspective(280px) rotateY(-70deg);
              }
            }
          `}</style>

          {/* حالة التحميل الحقيقي وتفاصيل المراحل */}
          <div className="mt-2.5 text-center space-y-1.5">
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

                <div className="pt-1 flex items-center justify-center gap-2 text-[10px] flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded-full border ${
                      displayCity
                        ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                        : "bg-white/[0.03] border-white/10 text-slate-400"
                    }`}
                  >
                    {displayCity ? "المدينة ✓" : "المدينة"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border ${
                      hasDates
                        ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                        : "bg-white/[0.03] border-white/10 text-slate-400"
                    }`}
                  >
                    {hasDates ? "التاريخ ✓" : "التاريخ"}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full border ${
                      hasTimings
                        ? "bg-emerald-500/15 border-emerald-400/30 text-emerald-200"
                        : "bg-white/[0.03] border-white/10 text-slate-400"
                    }`}
                  >
                    {hasTimings ? "المواقيت ✓" : "المواقيت"}
                  </span>
                </div>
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