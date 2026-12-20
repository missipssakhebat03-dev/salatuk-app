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
      className={`w-full max-w-full overflow-hidden rounded-2xl border border-dashed border-white/15 bg-white/[0.03] backdrop-blur-md text-center text-slate-400 shadow-inner flex items-center justify-center transition-all ${
        compact
          ? "my-1 py-1 px-2 text-[11px] min-h-[42px]"
          : "my-2 py-1.5 px-3 text-xs min-h-[52px]"
      }`}
    >
      {children ? (
        <div className="w-full max-w-full flex items-center justify-center overflow-hidden">
          {children}
        </div>
      ) : (
        <span className="truncate">{label}</span>
      )}
    </div>
  );
}