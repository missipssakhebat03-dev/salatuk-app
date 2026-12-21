import { useState, useEffect, useMemo } from "react";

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

const SCREEN_STARS = [
  { top: "6%", left: "14%", size: 2.8, delay: "0s", dur: "3.6s", opacity: 0.95, sparkle: true },
  { top: "10%", left: "53%", size: 2, delay: "1.4s", dur: "4.5s", opacity: 0.85, sparkle: false },
  { top: "13%", left: "78%", size: 2.4, delay: "0.9s", dur: "4.4s", opacity: 0.9, sparkle: false },
  { top: "16%", left: "29%", size: 2, delay: "2.3s", dur: "3.9s", opacity: 0.85, sparkle: false },
  { top: "19%", left: "42%", size: 2.2, delay: "1.6s", dur: "3.9s", opacity: 0.85, sparkle: false },
  { top: "22%", left: "6%", size: 2.4, delay: "1.8s", dur: "4.1s", opacity: 0.9, sparkle: false },
  { top: "24%", left: "88%", size: 3.2, delay: "0.4s", dur: "4.8s", opacity: 1, sparkle: true },
  { top: "29%", left: "22%", size: 2.4, delay: "2.1s", dur: "4.2s", opacity: 0.9, sparkle: false },
  { top: "32%", left: "93%", size: 2, delay: "2.6s", dur: "3.7s", opacity: 0.85, sparkle: false },
  { top: "36%", left: "63%", size: 2.2, delay: "1.2s", dur: "3.5s", opacity: 0.85, sparkle: false },
  { top: "39%", left: "49%", size: 2.8, delay: "0.5s", dur: "4.6s", opacity: 0.95, sparkle: true },
  { top: "42%", left: "10%", size: 2.6, delay: "2.7s", dur: "4.6s", opacity: 0.9, sparkle: false },
  { top: "48%", left: "82%", size: 2.2, delay: "0.7s", dur: "4.1s", opacity: 0.85, sparkle: false },
  { top: "51%", left: "57%", size: 2, delay: "1.9s", dur: "3.8s", opacity: 0.85, sparkle: false },
  { top: "54%", left: "34%", size: 3, delay: "1.9s", dur: "4.5s", opacity: 1, sparkle: true },
  { top: "58%", left: "91%", size: 2.4, delay: "1.3s", dur: "4.3s", opacity: 0.9, sparkle: false },
  { top: "61%", left: "69%", size: 2.2, delay: "2.4s", dur: "3.8s", opacity: 0.85, sparkle: false },
  { top: "64%", left: "44%", size: 2, delay: "0.8s", dur: "4.4s", opacity: 0.85, sparkle: false },
  { top: "67%", left: "18%", size: 2.5, delay: "1.1s", dur: "4.3s", opacity: 0.9, sparkle: false },
  { top: "73%", left: "86%", size: 2.9, delay: "0.3s", dur: "3.7s", opacity: 0.95, sparkle: true },
  { top: "76%", left: "7%", size: 2.1, delay: "2.5s", dur: "4.1s", opacity: 0.85, sparkle: false },
  { top: "79%", left: 48, size: 2.2, delay: "2.2s", dur: "4.7s", opacity: 0.85, sparkle: false },
  { top: "82%", left: "64%", size: 2.5, delay: "1.0s", dur: "3.9s", opacity: 0.9, sparkle: false },
  { top: "85%", left: "26%", size: 2.8, delay: "1.5s", dur: "4s", opacity: 0.95, sparkle: true },
  { top: "90%", left: "74%", size: 2.1, delay: "0.6s", dur: "4.2s", opacity: 0.85, sparkle: false },
  { top: "93%", left: "13%", size: 2.4, delay: "1.7s", dur: "4.5s", opacity: 0.9, sparkle: false },
].map((s) => ({
  ...s,
  left: typeof s.left === "number" ? `${s.left}%` : s.left,
}));

const BOX_STARS = [
  { top: "18%", left: "12%", size: 2.4, delay: "0.2s", dur: "3.4s", opacity: 0.9, sparkle: true },
  { top: "24%", left: "84%", size: 2, delay: "1.1s", dur: "4.1s", opacity: 0.8, sparkle: false },
  { top: "52%", left: "22%", size: 1.9, delay: "1.9s", dur: "3.8s", opacity: 0.75, sparkle: false },
  { top: "68%", left: "76%", size: 2.5, delay: "0.6s", dur: "4.3s", opacity: 0.9, sparkle: true },
  { top: "78%", left: "44%", size: 1.8, delay: "2.4s", dur: "3.9s", opacity: 0.75, sparkle: false },
  { top: "34%", left: "62%", size: 1.9, delay: "1.5s", dur: "4.0s", opacity: 0.8, sparkle: false },
];

const PREVIEW_STARS = [
  { top: "16%", left: "14%", size: 2.5, delay: "0s", dur: "3.2s", opacity: 0.95, sparkle: true },
  { top: "24%", left: "36%", size: 1.8, delay: "1.1s", dur: "3.9s", opacity: 0.85, sparkle: false },
  { top: "28%", left: "54%", size: 2.1, delay: "0.8s", dur: "3.8s", opacity: 0.85, sparkle: false },
  { top: "19%", left: "70%", size: 1.9, delay: "1.7s", dur: "3.6s", opacity: 0.85, sparkle: false },
  { top: "22%", left: "84%", size: 2.8, delay: "1.4s", dur: "3.5s", opacity: 0.95, sparkle: true },
  { top: "64%", left: "12%", size: 1.9, delay: "2.1s", dur: "4.1s", opacity: 0.85, sparkle: false },
  { top: "68%", left: "28%", size: 2.2, delay: "0.5s", dur: "4s", opacity: 0.85, sparkle: false },
  { top: "58%", left: "52%", size: 2.6, delay: "1.2s", dur: "3.7s", opacity: 0.95, sparkle: true },
  { top: "74%", left: "72%", size: 2.3, delay: "1.9s", dur: "3.4s", opacity: 0.9, sparkle: false },
  { top: "66%", left: "88%", size: 2, delay: "0.4s", dur: "3.8s", opacity: 0.85, sparkle: false },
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

function StarGlyph({ star, durScaled, motionEnabled }) {
  const baseStyle = {
    top: star.top,
    left: star.left,
    opacity: motionEnabled ? undefined : (star.opacity ?? 0.9),
    animation: motionEnabled
      ? `${star.sparkle ? "sparkleStarGlow" : "whiteStarGlow"} ${durScaled}s ease-in-out ${star.delay} infinite`
      : "none",
  };

  if (star.sparkle) {
    const px = Math.round(star.size * 4.4);
    return (
      <span
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 will-change-transform flex items-center justify-center"
        style={{
          ...baseStyle,
          width: `${px}px`,
          height: `${px}px`,
          filter: "drop-shadow(0 0 7px rgba(255, 255, 255, 0.95))",
        }}
      >
        <svg viewBox="0 0 24 24" className="w-full h-full fill-white">
          <path d="M12 0L14.3 9.7L24 12L14.3 14.3L12 24L9.7 14.3L0 12L9.7 9.7L12 0Z" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white will-change-transform"
      style={{
        ...baseStyle,
        width: `${star.size}px`,
        height: `${star.size}px`,
        boxShadow:
          "0 0 8px rgba(255, 255, 255, 0.95), 0 0 16px rgba(255, 255, 255, 0.6)",
      }}
    />
  );
}

/**
 * ضع هذا المكوّن داخل أي صندوق زجاجي لتظهر النجوم ونجوم (*) بوضوح داخله
 * مثال:
 * <div className="relative overflow-hidden bg-white/[0.04] backdrop-blur-xl ...">
 *   <StarFieldOverlay variant="box" />
 *   <div className="relative z-10">...محتوى الصندوق...</div>
 * </div>
 */
export function StarFieldOverlay({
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

      <style>{`
        @keyframes whiteStarGlow {
          0%, 100% {
            opacity: 0.35;
            transform: translate(-50%, -50%) scale(0.85);
          }
          50% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.28);
          }
        }

        @keyframes sparkleStarGlow {
          0%, 100% {
            opacity: 0.4;
            transform: translate(-50%, -50%) scale(0.75) rotate(0deg);
          }
          50% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.32) rotate(18deg);
          }
        }
      `}</style>
    </div>
  );
}

export function LiveBackgroundCanvas({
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

      {/* كتلة الظل الزمردي العلوية: تنساب نحو المنتصف وتلتقي وتنفصل */}
      <div
        className="absolute -top-28 -right-24 rounded-full blur-[95px] will-change-transform"
        style={{
          width: isSoft ? "26rem" : "21rem",
          height: isSoft ? "22rem" : "17rem",
          background:
            "radial-gradient(circle, rgba(16, 185, 129, 0.24) 0%, rgba(6, 95, 70, 0.16) 55%, rgba(2, 6, 23, 0) 78%)",
          animation: motionEnabled
            ? `smoothEmeraldTop ${topDur}s cubic-bezier(0.4, 0, 0.2, 1) infinite`
            : "none",
        }}
      />

      {/* كتلة الظل الزمردي السفلية: تتحرك من الأسفل لتندمج وتنفصل بهدوء */}
      <div
        className="absolute -bottom-28 -left-24 rounded-full blur-[95px] will-change-transform"
        style={{
          width: isSoft ? "26rem" : "21rem",
          height: isSoft ? "22rem" : "17rem",
          background:
            "radial-gradient(circle, rgba(20, 184, 166, 0.22) 0%, rgba(4, 120, 87, 0.15) 55%, rgba(2, 6, 23, 0) 78%)",
          animation: motionEnabled
            ? `smoothEmeraldBottom ${bottomDur}s cubic-bezier(0.4, 0, 0.2, 1) infinite`
            : "none",
        }}
      />

      {/* طبقة زيتية علوية خفيفة تحافظ على صفاء النص والزجاج */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(2, 6, 23, 0.32) 0%, rgba(2, 6, 23, 0.1) 50%, rgba(2, 6, 23, 0.36) 100%)",
        }}
      />

      <StarFieldOverlay
        variant="screen"
        speed={activeSpeed}
        motionEnabled={motionEnabled}
        className="z-[1]"
      />

      <style>{`
        @keyframes smoothEmeraldTop {
          0%, 100% {
            transform: translate3d(0px, 0px, 0) scale(0.95);
            opacity: 0.72;
          }
          50% {
            transform: translate3d(-120px, 270px, 0) scale(1.22);
            opacity: 1;
          }
        }

        @keyframes smoothEmeraldBottom {
          0%, 100% {
            transform: translate3d(0px, 0px, 0) scale(0.95);
            opacity: 0.72;
          }
          50% {
            transform: translate3d(120px, -270px, 0) scale(1.22);
            opacity: 1;
          }
        }
      `}</style>
    </div>
  );
}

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
      <div className="shrink-0 bg-white/[0.04] backdrop-blur-xl border border-white/15 rounded-2xl p-3 shadow-xl shadow-black/25">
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
            className="absolute -top-8 -right-8 w-36 h-36 rounded-full blur-2xl will-change-transform"
            style={{
              background:
                "radial-gradient(circle, rgba(16,185,129,0.42) 0%, rgba(2,6,23,0) 75%)",
              animation: motionEnabled
                ? `previewSmoothTop ${previewDur}s ease-in-out infinite`
                : "none",
            }}
          />
          <div
            className="absolute -bottom-8 -left-8 w-36 h-36 rounded-full blur-2xl will-change-transform"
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

          <span className="relative z-10 px-3 py-1 rounded-full bg-slate-950/65 backdrop-blur-md border border-emerald-400/20 text-[10px] font-bold text-emerald-200">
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