import { useState, useRef } from "react";

export default function AdhanPage({
  alert,
  isPlaying,
  onStopAdhan,
  onClose,
}) {
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, y: 0, active: false });

  if (!alert && !isPlaying) return null;

  const title = alert?.name ? `حان وقت ${alert.name}` : "الأذان";
  const timeLabel = alert?.time || "";
  const cityLabel = alert?.city || "";

  const handlePointerDown = (e) => {
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
    };
    setDragging(true);
  };

  const handlePointerMove = (e) => {
    if (!startRef.current.active) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;
    setDragOffset({ x: dx * 0.7, y: dy * 0.7 });
  };

  const handlePointerUp = (e) => {
    if (!startRef.current.active) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;
    startRef.current.active = false;
    setDragging(false);

    const distance = Math.hypot(dx, dy);
    if (distance > 90) {
      setDragOffset({ x: 0, y: 0 });
      onClose?.();
      return;
    }

    setDragOffset({ x: 0, y: 0 });
  };

  const handleDismiss = () => {
    onStopAdhan?.();
    onClose?.();
  };

  return (
    <div
      dir="rtl"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        startRef.current.active = false;
        setDragging(false);
        setDragOffset({ x: 0, y: 0 });
      }}
      style={{
        transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
        transition: dragging ? "none" : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b from-emerald-950 via-slate-950 to-black text-white px-6 py-10 select-none touch-none"
    >
      {/* مؤشر السحب للإغلاق */}
      <div className="flex flex-col items-center gap-2 text-emerald-200/80">
        <div className="w-12 h-1.5 rounded-full bg-white/25" />
        <p className="text-xs font-semibold">اسحب في أي اتجاه لإغلاق الصفحة</p>
      </div>

      {/* محتوى الأذان */}
      <div className="my-auto flex flex-col items-center text-center gap-4">
        <div className="w-20 h-20 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shadow-2xl shadow-emerald-900/50">
          <span className="text-3xl">🕌</span>
        </div>

        <p className="text-xs uppercase tracking-wider text-emerald-300/90 font-bold">
          Salatuk • تنبيه الأذان
        </p>

        <h1 className="text-3xl sm:text-4xl font-black text-white">
          {title}
        </h1>

        {timeLabel && (
          <p dir="ltr" className="font-mono text-xl text-emerald-300 font-bold">
            {timeLabel}
          </p>
        )}

        {cityLabel && (
          <p className="text-sm text-slate-300">
            {cityLabel}
          </p>
        )}

        <p className="max-w-xs text-xs text-slate-400 leading-relaxed mt-1">
          ﴿ إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا ﴾
        </p>
      </div>

      {/* أزرار التحكم */}
      <div className="flex flex-col gap-2.5 max-w-sm w-full mx-auto">
        {isPlaying && (
          <button
            type="button"
            onClick={handleDismiss}
            className="w-full py-3 rounded-2xl bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/45 text-rose-200 font-bold text-sm transition"
          >
            إيقاف الأذان وإغلاق
          </button>
        )}

        <button
          type="button"
          onClick={() => onClose?.()}
          className="w-full py-3 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-slate-100 font-semibold text-sm transition"
        >
          إغلاق الصفحة
        </button>
      </div>
    </div>
  );
}