import { useEffect, useRef } from "react";

export default function AdBanner({
  label = "مساحة إعلانية",
  slotId = "",
  isCompact = false,
  visible = true,
  screen,
  children,
}) {
  const slotRef = useRef(null);

  const compact = Boolean(
    isCompact || screen?.isCompact || (screen?.height && screen.height < 680)
  );

  useEffect(() => {
    const el = slotRef.current;
    const bridge =
      typeof window !== "undefined" ? window.SalatukNative : null;

    if (!bridge) return;

    if (typeof bridge.setBannerVisible === "function") {
      bridge.setBannerVisible(Boolean(visible));
    }

    if (!visible || !el || typeof bridge.setBannerSlotBounds !== "function") {
      return;
    }

    const reportBounds = () => {
      if (!slotRef.current) return;
      const rect = slotRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        bridge.setBannerSlotBounds(rect.top, rect.height, rect.width);
      }
    };

    reportBounds();

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(reportBounds)
        : null;
    if (observer) {
      observer.observe(el);
    }

    window.addEventListener("resize", reportBounds);
    window.addEventListener("scroll", reportBounds, true);

    return () => {
      if (observer) {
        observer.disconnect();
      }
      window.removeEventListener("resize", reportBounds);
      window.removeEventListener("scroll", reportBounds, true);
    };
  }, [visible, compact, slotId]);

  if (!visible) {
    return null;
  }

  return (
    <div
      ref={slotRef}
      role="region"
      aria-label={label}
      data-ad-slot={slotId || "default"}
      data-compact={compact ? "true" : "false"}
      style={{
        marginBottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)",
      }}
      className={`relative z-10 w-full max-w-full overflow-hidden rounded-2xl text-center text-slate-400 flex items-center justify-center shrink-0 ${
        compact
          ? "mt-0.5 py-1 px-2 text-[11px] min-h-[50px]"
          : "mt-1 py-1.5 px-3 text-xs min-h-[56px]"
      }`}
    >
      {children ? (
        <div className="relative w-full h-full max-w-full flex items-center justify-center overflow-hidden">
          {children}
        </div>
      ) : null}
    </div>
  );
}