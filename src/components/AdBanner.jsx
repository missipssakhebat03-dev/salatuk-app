export default function AdBanner({ label = "مساحة إعلانية" }) {
  return (
    <div className="my-4 bg-white/[0.03] backdrop-blur-md border border-dashed border-white/15 rounded-2xl py-3 px-4 text-center text-xs text-slate-400 shadow-inner">
      {label}
    </div>
  );
}