import { useState, useEffect, useCallback, useRef } from "react";

const STORAGE_KEY = "salatuk_tasbih_state_v1";

const PHRASES = [
  { label: "سبحان الله", target: 33 },
  { label: "الحمد لله", target: 33 },
  { label: "الله أكبر", target: 33 },
  { label: "أستغفر الله", target: 100 },
  { label: "لا إله إلا الله", target: 100 },
];

const TARGET_OPTIONS = [33, 100, 1000, 0]; // 0 = مفتوح
const BEAD_SPACING = 62;
const SWIPE_THRESHOLD = 36;

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

export default function TasbihPage() {
  const saved = loadSavedState();

  const [phrase, setPhrase] = useState(saved?.phrase ?? PHRASES[0].label);
  const [target, setTarget] = useState(saved?.target ?? 33);
  const [count, setCount] = useState(saved?.count ?? 0);
  const [totalCount, setTotalCount] = useState(saved?.totalCount ?? 0);
  const [vibrateEnabled, setVibrateEnabled] = useState(
    saved?.vibrateEnabled ?? true
  );

  const [trackX, setTrackX] = useState(() => -(saved?.count ?? 0) * BEAD_SPACING);
  const [isDragging, setIsDragging] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const dragStartClientXRef = useRef(null);
  const dragStartTrackXRef = useRef(0);
  const isDraggingRef = useRef(false);
  const swipedOneThisGestureRef = useRef(false);
  const movedDuringDragRef = useRef(false);
  const countRef = useRef(count);
  const trackXRef = useRef(trackX);

  useEffect(() => {
    countRef.current = count;
  }, [count]);

  useEffect(() => {
    trackXRef.current = trackX;
  }, [trackX]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          phrase,
          target,
          count,
          totalCount,
          vibrateEnabled,
        })
      );
    } catch {
      // تجاهل أخطاء التخزين إن وُجدت
    }
  }, [phrase, target, count, totalCount, vibrateEnabled]);

  const triggerHaptic = useCallback(
    (isGoalReached) => {
      if (!vibrateEnabled) return;

      const durationMs = isGoalReached ? 65 : 24;

      try {
        const nativeVibrate = window?.SalatukNative?.vibrate;
        if (typeof nativeVibrate === "function") {
          nativeVibrate(durationMs);
          return;
        }
      } catch {
        // الانتقال لاهتزاز المتصفح عند عدم توفر الجسر الأصلي
      }

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        try {
          navigator.vibrate(0);
          navigator.vibrate(isGoalReached ? [50, 60, 50] : durationMs);
        } catch {
          // تجاهل إذا منع النظام الاهتزاز
        }
      }
    },
    [vibrateEnabled]
  );

  const handleStepOnce = useCallback(() => {
    setConfirmReset(false);
    setTotalCount((prev) => prev + 1);

    setCount((prev) => {
      const next = prev + 1;
      const reachedGoal = target > 0 && next % target === 0;
      triggerHaptic(reachedGoal);
      const nextTrack = -next * BEAD_SPACING;
      setTrackX(nextTrack);
      dragStartTrackXRef.current = nextTrack;
      return next;
    });
  }, [target, triggerHaptic]);

  const handleSelectPhrase = (item) => {
    setConfirmReset(false);
    setPhrase(item.label);
    setTarget(item.target);
    setCount(0);
    setTrackX(0);
    dragStartTrackXRef.current = 0;
  };

  const handleSelectTarget = (newTarget) => {
    setConfirmReset(false);
    setTarget(newTarget);
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setCount(0);
    setTrackX(0);
    dragStartTrackXRef.current = 0;
    setConfirmReset(false);
  };

  const handlePointerDown = (e) => {
    dragStartClientXRef.current = e.clientX;
    dragStartTrackXRef.current = trackXRef.current;
    swipedOneThisGestureRef.current = false;
    movedDuringDragRef.current = false;
    isDraggingRef.current = true;
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!isDraggingRef.current || dragStartClientXRef.current === null) return;
    const deltaX = e.clientX - dragStartClientXRef.current;

    if (Math.abs(deltaX) > 6) {
      movedDuringDragRef.current = true;
    }

    if (!swipedOneThisGestureRef.current && Math.abs(deltaX) >= SWIPE_THRESHOLD) {
      swipedOneThisGestureRef.current = true;
      dragStartClientXRef.current = e.clientX;
      handleStepOnce();
      return;
    }

    const limitedDelta = Math.max(
      -BEAD_SPACING * 0.7,
      Math.min(BEAD_SPACING * 0.7, deltaX)
    );
    setTrackX(dragStartTrackXRef.current + limitedDelta * 0.65);
  };

  const finishDrag = () => {
    if (!isDraggingRef.current) return;
    dragStartClientXRef.current = null;
    isDraggingRef.current = false;
    setIsDragging(false);
    setTrackX(-countRef.current * BEAD_SPACING);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.code === "Space" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "BUTTON"
      ) {
        e.preventDefault();
        handleStepOnce();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleStepOnce]);

  const hasTarget = target > 0;
  const currentInCycle = hasTarget ? count % target : count;
  const completedCycles = hasTarget ? Math.floor(count / target) : 0;
  const progressPercent = hasTarget
    ? Math.min(100, Math.round((currentInCycle / target) * 100))
    : 0;

  const centerIndex = Math.round(-trackX / BEAD_SPACING);
  const beadIndices = [];
  for (let i = centerIndex - 3; i <= centerIndex + 3; i++) {
    beadIndices.push(i);
  }

  return (
    <div className="space-y-3">
      {/* شريط اختيار الذكر والهدف */}
      <div className="bg-slate-900/90 border border-white/15 rounded-3xl p-4 sm:p-5 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-400">اختر الذكر</span>
          <button
            type="button"
            onClick={() => setVibrateEnabled((v) => !v)}
            className={`px-3 py-1 rounded-full text-[11px] font-medium border transition ${
              vibrateEnabled
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/35"
                : "bg-white/[0.04] text-slate-400 border-white/10"
            }`}
          >
            {vibrateEnabled ? "الاهتزاز: مفعّل" : "الاهتزاز: متوقف"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {PHRASES.map((item) => {
            const isSelected = phrase === item.label;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleSelectPhrase(item)}
                className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition ${
                  isSelected
                    ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/40"
                    : "bg-white/[0.04] text-slate-300 border-white/10 hover:bg-white/[0.08]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-400">هدف الدورة:</span>
          <div className="flex items-center gap-1.5">
            {TARGET_OPTIONS.map((opt) => {
              const active = target === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleSelectTarget(opt)}
                  className={`px-3 py-1 rounded-full text-xs font-mono border transition ${
                    active
                      ? "bg-emerald-500/25 text-emerald-200 border-emerald-400/40"
                      : "bg-white/[0.03] text-slate-400 border-white/10 hover:text-slate-200"
                  }`}
                >
                  {opt === 0 ? "∞" : opt}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* بطاقة السبحة */}
      <div className="bg-slate-900/90 border border-white/15 rounded-3xl p-5 sm:p-6 text-center shadow-xl space-y-4">
        <div className="space-y-1">
          <p className="text-xl sm:text-2xl font-bold text-emerald-300">
            {phrase}
          </p>

          <div className="text-xs text-slate-400">
            {hasTarget ? (
              <span className="inline-flex items-center gap-1.5 flex-wrap justify-center">
                <span>الدورة الحالية:</span>
                <span className="font-mono text-slate-200">
                  {currentInCycle}
                </span>
                <span>/</span>
                <span className="font-mono text-slate-200">{target}</span>
                {completedCycles > 0 && (
                  <span className="text-emerald-400 font-semibold">
                    ({completedCycles} مكتملة)
                  </span>
                )}
              </span>
            ) : (
              <span>عداد مفتوح بلا حد</span>
            )}
          </div>
        </div>

        {hasTarget && (
          <div className="max-w-sm mx-auto w-full h-2 rounded-full bg-white/[0.07] overflow-hidden border border-white/10">
            <div
              style={{ width: `${progressPercent}%` }}
              className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-300 ease-out"
            />
          </div>
        )}

        <div className="inline-block bg-black/35 border border-white/10 px-7 py-2.5 rounded-2xl">
          <span className="text-4xl font-mono font-black text-white tracking-wider">
            {count}
          </span>
        </div>

        {/* مسار السحب لحبة واحدة في كل سحبة */}
        <div className="space-y-2">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            style={{ touchAction: "none" }}
            className="relative h-24 sm:h-28 cursor-grab active:cursor-grabbing select-none overflow-hidden rounded-2xl bg-black/25 border border-white/[0.08]"
          >
            <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" />
            <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-emerald-400" />

            <div
              style={{
                transform: `translate3d(${trackX}px, 0, 0)`,
                transition: isDragging
                  ? "none"
                  : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              className="absolute inset-0 flex items-center justify-center"
            >
              {beadIndices.map((beadIndex) => {
                const beadPosX = beadIndex * BEAD_SPACING;
                const currentVisualOffset = beadPosX + trackX;
                const distanceFromCenter = Math.abs(currentVisualOffset);

                const proximity = Math.max(
                  0,
                  1 - distanceFromCenter / (BEAD_SPACING * 2)
                );
                const scale = 0.75 + proximity * 0.38;
                const opacity = 0.42 + proximity * 0.58;
                const isFocused = distanceFromCenter < BEAD_SPACING * 0.45;
                const isMilestone =
                  hasTarget && beadIndex > 0 && beadIndex % target === 0;

                return (
                  <button
                    key={beadIndex}
                    type="button"
                    onClick={() => {
                      if (!movedDuringDragRef.current) {
                        handleStepOnce();
                      }
                    }}
                    aria-label="تسبيح"
                    style={{
                      transform: `translate3d(${beadPosX}px, 0, 0) scale(${scale.toFixed(
                        3
                      )})`,
                      opacity: opacity.toFixed(2),
                    }}
                    className={`absolute w-14 h-14 rounded-full flex items-center justify-center transition-opacity duration-150 ${
                      isFocused
                        ? "bg-gradient-to-br from-emerald-400/75 via-emerald-600/65 to-teal-950/90 border-2 border-emerald-200/80 z-10"
                        : isMilestone
                        ? "bg-gradient-to-br from-amber-400/50 to-emerald-800/60 border border-amber-200/50"
                        : "bg-gradient-to-br from-slate-700/80 to-slate-900/90 border border-white/15"
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-white/40 -translate-x-1.5 -translate-y-1.5" />
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs text-slate-400">
            اسحب حبة واحدة في كل مرة أو انقر • إجمالي التسبيحات:{" "}
            <span className="font-mono text-emerald-300">{totalCount}</span>
          </p>
        </div>

        <div className="flex gap-3 justify-center pt-1">
          <button
            type="button"
            onClick={handleStepOnce}
            className="flex-1 max-w-[220px] bg-emerald-500/85 hover:bg-emerald-500 text-white py-3.5 rounded-full font-bold text-base border border-emerald-300/25 shadow-md transition active:scale-95"
          >
            تسبيح
          </button>

          <button
            type="button"
            onClick={handleReset}
            className={`px-5 py-3.5 rounded-full text-sm border transition ${
              confirmReset
                ? "bg-red-500/25 text-red-200 border-red-400/40 font-semibold"
                : "bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border-white/10"
            }`}
          >
            {confirmReset ? "تأكيد التصفير" : "تصفير"}
          </button>
        </div>
      </div>
    </div>
  );
}