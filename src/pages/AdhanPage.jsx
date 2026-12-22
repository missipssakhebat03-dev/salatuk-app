import { useEffect, useRef, useState } from "react";

export default function AdhanPage({
  alert,
  isPlaying,
  onStopAdhan,
  onClose,
}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ y: 0, active: false });
  const rafRef = useRef(null);
  const latestYRef = useRef(0);

  // Hide native Unity banner while AdhanPage is active and restore on unmount
  useEffect(() => {
    const bridge = window?.SalatukNative;
    try {
      if (bridge && typeof bridge.setBannerVisible === "function") {
        bridge.setBannerVisible(false);
      } else if (bridge && typeof bridge.setBannerSlotBounds === "function") {
        bridge.setBannerSlotBounds(-9999, 0, 0);
      }
    } catch {
      // Ignore if native bridge method isn't present
    }

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
      const b = window?.SalatukNative;
      try {
        if (b && typeof b.setBannerVisible === "function") {
          b.setBannerVisible(true);
        }
      } catch {
        // Ignore if native bridge method isn't present
      }
    };
  }, []);

  if (!alert && !isPlaying) return null;

  const title = alert?.name ? `حان وقت ${alert.name}` : "الأذان";
  const timeLabel = alert?.time || "";
  const cityLabel = alert?.city || "";

  const commitDragOffset = () => {
    rafRef.current = null;
    setDragY(latestYRef.current);
  };

  const handlePointerDown = (e) => {
    startRef.current = {
      y: e.clientY,
      active: true,
    };
    latestYRef.current = 0;
    setDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!startRef.current.active) return;
    const dy = e.clientY - startRef.current.y;
    latestYRef.current = dy * 0.72;
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(commitDragOffset);
    }
  };

  const resetGesture = () => {
    startRef.current.active = false;
    latestYRef.current = 0;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setDragging(false);
    setDragY(0);
  };

  const handlePointerUp = (e) => {
    if (!startRef.current.active) return;
    const dy = e.clientY - startRef.current.y;
    resetGesture();

    // Swipe UP -> close page only
    if (dy < -95) {
      onClose?.();
      return;
    }

    // Swipe DOWN -> stop adhan and close page
    if (dy > 95) {
      onStopAdhan?.();
      onClose?.();
    }
  };

  const swipeUpActive = dragY < -36;
  const swipeDownActive = dragY > 36;

  return (
    <div
      dir="rtl"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={resetGesture}
      style={{
        transform: `translate3d(0, ${dragY}px, 0)`,
        transition: dragging
          ? "none"
          : "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b from-emerald-950 via-slate-950 to-black text-white px-6 py-9 select-none touch-none"
    >
      {/* مؤشر السحب للأعلى لإغلاق الصفحة */}
      <div
        className={`flex flex-col items-center gap-2 transition-opacity ${
          swipeUpActive ? "text-emerald-300 opacity-100" : "text-emerald-200/75 opacity-85"
        }`}
      >
        <div className="w-12 h-1.5 rounded-full bg-white/30" />
        <p className="text-xs font-semibold">
          ↑ اسحب للأعلى لإغلاق الصفحة
        </p>
      </div>

      {/* محتوى الأذان */}
      <div className="my-auto flex flex-col items-center text-center gap-4">
        <div className="relative flex items-center justify-center">
          {isPlaying && (
            <span className="absolute inset-0 rounded-full bg-emerald-400/20 animate-ping" />
          )}
          <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-500/25 to-teal-900/30 border border-emerald-400/45 flex items-center justify-center shadow-2xl shadow-emerald-950/80">
            <span className="text-4xl">🕌</span>
          </div>
        </div>

        <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-[11px] font-bold tracking-wide text-emerald-300">
          {isPlaying ? "جاري تشغيل الأذان • Salatuk" : "Salatuk • تنبيه الأذان"}
        </span>

        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
          {title}
        </h1>

        {timeLabel && (
          <div className="px-4 py-1.5 rounded-2xl bg-white/[0.06] border border-white/10">
            <p dir="ltr" className="font-mono text-2xl text-emerald-300 font-bold">
              {timeLabel}
            </p>
          </div>
        )}

        {cityLabel && (
          <p className="text-sm font-medium text-slate-300">
            {cityLabel}
          </p>
        )}

        <p className="max-w-xs text-xs text-slate-400 leading-relaxed mt-1">
          ﴿ إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا ﴾
        </p>
      </div>

      {/* مؤشر السحب للأسفل لإيقاف الأذان وإغلاق الصفحة */}
      <div
        className={`flex flex-col items-center gap-2 transition-opacity ${
          swipeDownActive ? "text-rose-300 opacity-100" : "text-rose-200/75 opacity-85"
        }`}
      >
        <p className="text-xs font-semibold">
          ↓ اسحب للأسفل لإيقاف الأذان وإغلاق الصفحة
        </p>
        <div className="w-12 h-1.5 rounded-full bg-white/30" />
      </div>
    </div>
  );
}