export default function Navbar({ activeTab, setActiveTab }) {
  const navItems = [
    { id: "home", label: "الرئيسية" },
    { id: "prayers", label: "المواقيت" },
    { id: "tasbih", label: "السبحة" },
  ];

  return (
    <nav className="fixed bottom-4 inset-x-0 px-4 z-20">
      <div className="max-w-md mx-auto flex gap-1.5 p-1.5 rounded-full bg-slate-900/80 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/40">
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 py-2.5 px-3 rounded-full text-sm font-semibold transition ${
                isActive
                  ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/35 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}