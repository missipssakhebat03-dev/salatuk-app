export default function AdBanner({
  label = "مساحة إعلانية",
  slotId = "",
  isCompact = false,
  screen,
  children,
}) {
  const compact = Boolean(
    isCompact || screen?.isCompact || (screen?.height && screen.height < 680)
  );

  return (
    <div
      role="region"
      aria-label={label}
      data-ad-slot={slotId || "default"}
      data-compact={compact ? "true" : "false"}
      style={{
        marginBottom: "calc(env(safe-area-inset-bottom, 0px) + 10px)",
      }}
      className={`relative z-10 w-full max-w-full overflow-hidden rounded-2xl border border-dashed border-white/15 bg-slate-900/90 text-center text-slate-400 flex items-center justify-center shrink-0 ${
        compact
          ? "mt-0.5 py-1 px-2 text-[11px] min-h-[44px]"
          : "mt-1 py-1.5 px-3 text-xs min-h-[54px]"
      }`}
    >
      {children ? (
        <div className="relative w-full h-full max-w-full flex items-center justify-center overflow-hidden">
          {children}
        </div>
      ) : (
        <span className="truncate">{label}</span>
      )}
    </div>
  );
}