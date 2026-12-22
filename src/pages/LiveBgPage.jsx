import { useState, useEffect, useMemo, memo } from "react";

export const LIVE_BG_STORAGE_KEY = "salatuk_live_bg";
export const LIVE_BG_SPEED_KEY = "salatuk_live_bg_speed";
export const LIVE_BG_MOTION_KEY = "salatuk_live_bg_motion";

export const LIVE_BACKGROUNDS = [
  {
    id: "emerald-corner-drops",
    title: "ظل زمردي مائي (علوي وسفلي)",
    subtitle: "كتلتا ظل زمردي ناعمتان تلتقيان وتنفصلان فوق زيت داكن",
    accent: "text-emerald-300",
  },
  {
    id: "emerald-soft-shadow",
    title: "انسياب زمردي عميق",
    subtitle: "تمدد زمردي هادئ وواسع ببطء شديد عبر الخلفية الداكنة",
    accent: "text-teal-300",
  },
];

const SPEEDS = {
  slow: { label: "هادئ", factor: 1.45 },
  normal: { label: "متوازن", factor: 1 },
  fast: { label: "أسرع", factor: 0.72 },
};

// عدد متوازن من النجوم للحفاظ على السلاسة على الهواتف
const SCREEN_STARS = [
  { top: "7%", left: "15%", size: 2.6, delay: "0s", dur: "3.8s", sparkle: true },
  { top: "12%", left: "56%", size: 2.0, delay: "1.4s", dur: "4.5s", sparkle: false },
  { top: "16%", left: "80%", size: 2.3, delay: "0.9s", dur: "4.4s", sparkle: false },
  { top: "21%", left: "28%", size: 2.0, delay: "2.2s", dur: "4.0s", sparkle: false },
  { top: "25%", left: "88%", size: 3.0, delay: "0.4s", dur: "4.8s", sparkle: true },
  { top: "31%", left: "12%", size: 2.2, delay: "1.8s", dur: "4.2s", sparkle: false },
  { top: "38%", left: "64%", size: 2.1, delay: "1.2s", dur: "3.8s", sparkle: false },
  { top: "41%", left: "48%", size: 2.7, delay: "0.5s", dur: "4.6s", sparkle: true },
  { top: "49%", left: "83%", size: 2.1, delay: "0.7s", dur: "4.1s", sparkle: false },
  { top: "55%", left: "34%", size: 2.8, delay: "1.9s", dur: "4.5s", sparkle: true },
  { top: "62%", left: "70%", size: 2.1, delay: "2.3s", dur: "3.9s", sparkle: false },
  { top: "68%", left: "18%", size: 2.3, delay: "1.1s", dur: "4.3s", sparkle: false },
  { top: "74%", left: "86%", size: 2.8, delay: "0.3s", dur: "3.8s", sparkle: true },
  { top: "81%", left: "52%", size: 2.1, delay: "2.0s", dur: "4.5s", sparkle: false },
  { top: "86%", left: "26%", size: 2.7, delay: "1.5s", dur: "4.0s", sparkle: true },
  { top: "92%", left: "74%", size: 2.1, delay: "0.6s", dur: "4.2s", sparkle: false },
];

const BOX_STARS = [
  { top: "18%", left: "14%", size: 2.3, delay: "0.2s", dur: "3.5s", sparkle: true },
  { top: "30%", left: "82%", size: 1.9, delay: "1.1s", dur: "4.1s", sparkle: false },
  { top: "66%", left: "76%", size: 2.4, delay: "0.6s", dur: "4.3s", sparkle: true },
  { top: "76%", left: "32%", size: 1.8, delay: "2.2s", dur: "3.9s", sparkle: false },
];

const PREVIEW_STARS = [
  { top: "18%", left: "16%", size: 2.4, delay: "0s", dur: "3.4s", sparkle: true },
  { top: "26%", left: "48%", size: 1.9, delay: "1.0s", dur: "3.9s", sparkle: false },
  { top: "22%", left: "82%", size: 2.6, delay: "1.4s", dur: "3.6s", sparkle: true },
  { top: "66%", left: "22%", size: 2.0, delay: "0.7s", dur: "4.0s", sparkle: false },
  { top: "62%", left: "68%", size: 2.4, delay: "1.5s", dur: "3.8s", sparkle: true },
];

function normalizeBgId(rawId) {
  const validIds = LIVE_BACKGROUNDS.map((b) => b.id);
  if (validIds.includes(rawId)) return rawId;
  return "emerald-corner-drops";
}

function normalizeSpeed(rawSpeed) {
  if (rawSpeed && SPEEDS[rawSpeed]) return rawSpeed;
  return "normal";
}

function readStoredSpeed() {
  try {
    return normalizeSpeed(localStorage.getItem(LIVE_BG_SPEED_KEY));
  } catch {
    return "normal";
  }
}

function readStoredMotion() {
  try {
    const saved = localStorage.getItem(LIVE_BG_MOTION_KEY);
    return saved === null ? true : saved === "1";
  } catch {
    return true;
  }
}

const StarGlyph = memo(function StarGlyph({ star, durScaled, motionEnabled }) {
  const animStyle = {
    top: star.top,
    left: star.left,
    opacity: motionEnabled ? undefined : 0.9,
    animation: motionEnabled
      ? `${star.sparkle ? "sparkleStarGlow" : "whiteStarGlow"} ${durScaled}s ease-in-out ${star.delay} infinite`
      : "none",
  };

  if (star.sparkle) {
    const px = Math.round(star.size * 4.2);
    return (
      <span
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
        style={{
          ...animStyle,
          width: `${px}px`,
          height: `${px}px`,
        }}
      >
        <svg viewBox="0 0 24 24" className="w-full h-full fill-white opacity-95">
          <path d="M12 0L14.3 9.7L24 12L14.3 14.3L12 24L9.7 14.3L0 12L9.7 9.7L12 0Z" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
      style={{
        ...animStyle,
        width: `${star.size}px`,
        height: `${star.size}px`,
      }}
    />
  );
});

export const StarFieldOverlay = memo(function StarFieldOverlay({
  variant = "screen",
  speed,
  motionEnabled,
  className = "",
}) {
  const effectiveSpeed = normalizeSpeed(speed ?? readStoredSpeed());
  const effectiveMotion =
    typeof motionEnabled === "boolean" ? motionEnabled : readStoredMotion();

  const factor = SPEEDS[effectiveSpeed].factor;
  const sourceStars =
    variant === "preview"
      ? PREVIEW_STARS
      : variant === "box"
      ? BOX_STARS
      : SCREEN_STARS;

  const stars = useMemo(
    () =>
      sourceStars.map((star, idx) => ({
        ...star,
        key: idx,
        durScaled: (parseFloat(star.dur) * factor).toFixed(2),
      })),
    [sourceStars, factor]
  );

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {stars.map((star) => (
        <StarGlyph
          key={star.key}
          star={star}
          durScaled={star.durScaled}
          motionEnabled={effectiveMotion}
        />
      ))}
    </div>
  );
});

export const LiveBackgroundCanvas = memo(function LiveBackgroundCanvas({
  bgId = "emerald-corner-drops",
  speed = "normal",
  motionEnabled = true,
}) {
  const activeId = normalizeBgId(bgId);
  const activeSpeed = normalizeSpeed(speed);
  const isSoft = activeId === "emerald-soft-shadow";

  const factor = SPEEDS[activeSpeed].factor;
  const topDur = ((isSoft ? 16 : 12) * factor).toFixed(2);
  const bottomDur = ((isSoft ? 19 : 14) * factor).toFixed(2);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#020617]"
    >
      {/* طبقة الزيت الداكن العميق */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 15% 15%, #071324 0%, #020617 55%), radial-gradient(circle at 85% 85%, #04121c 0%, #020617 60%)",
        }}
      />

      {/* كتلة الظل الزمردي العلوية: تدرج ناعم بدون فلتر ضبابي ثقيل على كامل الشاشة */}
      <div
        className="absolute -top-24 -right-24 rounded-full"
        style={{
          width: isSoft ? "25rem" : "20rem",
          height: isSoft ? "21rem" : "16rem",
          background:
            "radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, rgba(6, 95, 70, 0.11) 48%, rgba(2, 6, 23, 0) 74%)",
          animation: motionEnabled
            ? `smoothEmeraldTop ${topDur}s cubic-bezier(0.4, 0, 0.2, 1) infinite`
            : "none",
        }}
      />

      {/* كتلة الظل الزمردي السفلية */}
      <div
        className="absolute -bottom-24 -left-24 rounded-full"
        style={{
          width: isSoft ? "25rem" : "20rem",
          height: isSoft ? "21rem" : "16rem",
          background:
            "radial-gradient(circle, rgba(20, 184, 166, 0.20) 0%, rgba(4, 120, 87, 0.10) 48%, rgba(2, 6, 23, 0) 74%)",
          animation: motionEnabled
            ? `smoothEmeraldBottom ${bottomDur}s cubic-bezier(0.4, 0, 0.2, 1) infinite`
            : "none",
        }}
      />

      <StarFieldOverlay
        variant="screen"
        speed={activeSpeed}
        motionEnabled={motionEnabled}
        className="z-[1]"
      />

      <style>{`
        @keyframes whiteStarGlow {
          0%, 100% {
            opacity: 0.35;
            transform: translate(-50%, -50%) scale(0.88);
          }
          50% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.22);
          }
        }

        @keyframes sparkleStarGlow {
          0%, 100% {
            opacity: 0.4;
            transform: translate(-50%, -50%) scale(0.8) rotate(0deg);
          }
          50% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.25) rotate(15deg);
          }
        }

        @keyframes smoothEmeraldTop {
          0%, 100% {
            transform: translate3d(0px, 0px, 0) scale(0.96);
            opacity: 0.75;
          }
          50% {
            transform: translate3d(-110px, 250px, 0) scale(1.18);
            opacity: 1;
          }
        }

        @keyframes smoothEmeraldBottom {
          0%, 100% {
            transform: translate3d(0px, 0px, 0) scale(0.96);
            opacity: 0.75;
          }
          50% {
            transform: translate3d(110px, -250px, 0) scale(1.18);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
});

export default function LiveBgPage({
  selectedBg,
  onSelectBg,
  speed: controlledSpeed,
  onChangeSpeed,
  motionEnabled: controlledMotion,
  onToggleMotion,
}) {
  const [localMotion, setLocalMotion] = useState(readStoredMotion);
  const [localSpeed, setLocalSpeed] = useState(readStoredSpeed);

  const motionEnabled =
    typeof controlledMotion === "boolean" ? controlledMotion : localMotion;
  const speed = normalizeSpeed(controlledSpeed ?? localSpeed);
  const activeBg = normalizeBgId(selectedBg);

  useEffect(() => {
    try {
      localStorage.setItem(LIVE_BG_STORAGE_KEY, activeBg);
    } catch {
      // تجاهل أخطاء التخزين المحلي
    }
  }, [activeBg]);

  useEffect(() => {
    try {
      localStorage.setItem(LIVE_BG_SPEED_KEY, speed);
    } catch {
      // تجاهل أخطاء التخزين المحلي
    }
  }, [speed]);

  useEffect(() => {
    try {
      localStorage.setItem(LIVE_BG_MOTION_KEY, motionEnabled ? "1" : "0");
    } catch {
      // تجاهل أخطاء التخزين المحلي
    }
  }, [motionEnabled]);

  const handleSpeedChange = (nextSpeed) => {
    const normalized = normalizeSpeed(nextSpeed);
    setLocalSpeed(normalized);
    onChangeSpeed?.(normalized);
  };

  const handleToggleMotion = () => {
    const nextVal = !motionEnabled;
    setLocalMotion(nextVal);
    onToggleMotion?.(nextVal);
  };

  const currentItem =
    LIVE_BACKGROUNDS.find((item) => item.id === activeBg) ||
    LIVE_BACKGROUNDS[0];

  const factor = SPEEDS[speed].factor;
  const previewDur = (7.5 * factor).toFixed(2);

  return (
    <div className="h-full flex flex-col gap-2 overflow-hidden">
      {/* بطاقة معاينة حية وتحكم بالسرعة والحركة */}
      <div className="shrink-0 bg-slate-900/85 border border-white/15 rounded-2xl p-3 shadow-xl shadow-black/25">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <h2 className="text-xs font-extrabold text-emerald-300">
              ظل الزمرد والنجوم البيضاء • Emerald & Stars
            </h2>
            <p className="text-[10px] text-slate-400">
              النمط الحالي:{" "}
              <span className={`font-bold ${currentItem.accent}`}>
                {currentItem.title}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleMotion}
            className="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-bold text-slate-200 transition shrink-0"
          >
            {motionEnabled ? "الحركة: نشطة" : "الحركة: متوقفة"}
          </button>
        </div>

        {/* أزرار السرعة */}
        <div className="grid grid-cols-3 gap-1.5 mb-2">
          {Object.entries(SPEEDS).map(([key, cfg]) => {
            const isSelected = speed === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSpeedChange(key)}
                className={`py-1 rounded-xl text-[10px] font-bold border transition ${
                  isSelected
                    ? "bg-emerald-500/25 border-emerald-400/50 text-emerald-200"
                    : "bg-white/[0.03] border-white/10 text-slate-400 hover:bg-white/[0.07]"
                }`}
              >
                {cfg.label}
              </button>
            );
          })}
        </div>

        {/* معاينة ناعمة للظل الزمردي والنجوم البيضاء المتوهجة */}
        <div className="relative h-24 rounded-xl overflow-hidden border border-emerald-400/20 bg-[#020617] flex items-center justify-center">
          <div
            className="absolute -top-8 -right-8 w-36 h-36 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(16,185,129,0.42) 0%, rgba(2,6,23,0) 75%)",
              animation: motionEnabled
                ? `previewSmoothTop ${previewDur}s ease-in-out infinite`
                : "none",
            }}
          />
          <div
            className="absolute -bottom-8 -left-8 w-36 h-36 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(20,184,166,0.38) 0%, rgba(2,6,23,0) 75%)",
              animation: motionEnabled
                ? `previewSmoothBottom ${previewDur}s ease-in-out infinite`
                : "none",
            }}
          />

          <StarFieldOverlay
            variant="preview"
            speed={speed}
            motionEnabled={motionEnabled}
            className="z-[1]"
          />

          <style>{`
            @keyframes previewSmoothTop {
              0%, 100% { transform: translate3d(0px, 0px, 0) scale(0.95); }
              50% { transform: translate3d(-85px, 28px, 0) scale(1.2); }
            }
            @keyframes previewSmoothBottom {
              0%, 100% { transform: translate3d(0px, 0px, 0) scale(0.95); }
              50% { transform: translate3d(85px, -28px, 0) scale(1.2); }
            }
          `}</style>

          <span className="relative z-10 px-3 py-1 rounded-full bg-slate-950/80 border border-emerald-400/20 text-[10px] font-bold text-emerald-200">
            {currentItem.subtitle}
          </span>
        </div>
      </div>

      {/* قائمة اختيار النمط */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
        {LIVE_BACKGROUNDS.map((bg) => {
          const active = bg.id === currentItem.id;
          return (
            <button
              key={bg.id}
              type="button"
              onClick={() => onSelectBg(bg.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-right transition ${
                active
                  ? "bg-emerald-500/20 border-emerald-400/50 text-white shadow-lg shadow-emerald-950/30"
                  : "bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]"
              }`}
            >
              <div>
                <p className="text-xs font-extrabold">{bg.title}</p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {bg.subtitle}
                </p>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${
                  active
                    ? "bg-emerald-400/25 text-emerald-200 border-emerald-300/40"
                    : "bg-white/[0.04] text-slate-400 border-white/10"
                }`}
              >
                {active ? "مفعّلة ✓" : "اختيار"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}