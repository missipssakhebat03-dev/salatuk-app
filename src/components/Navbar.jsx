function HomeIcon({ isActive }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="w-6 h-6 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="homeRoofGrad" x1="4" y1="4" x2="24" y2="15" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isActive ? "#6ee7b7" : "#cbd5e1"} />
          <stop offset="100%" stopColor={isActive ? "#059669" : "#64748b"} />
        </linearGradient>
        <linearGradient id="homeWallGrad" x1="7" y1="11" x2="21" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isActive ? "#d1fae5" : "#e2e8f0"} />
          <stop offset="100%" stopColor={isActive ? "#10b981" : "#475569"} />
        </linearGradient>
        <linearGradient id="homeDoorGrad" x1="12" y1="15" x2="16" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={isActive ? "#065f46" : "#334155"} />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>

      {/* Subtle shadow */}
      <ellipse cx="14" cy="24.5" rx="8.5" ry="1.5" fill="rgba(0,0,0,0.35)" />

      {/* House walls */}
      <path
        d="M7.2 12.2L14 6.5l6.8 5.7V22.2a1.6 1.6 0 0 1-1.6 1.6H8.8a1.6 1.6 0 0 1-1.6-1.6V12.2Z"
        fill="url(#homeWallGrad)"
      />

      {/* Pitched roof */}
      <path
        d="M4.2 13.1 14 4.8l9.8 8.3a1.1 1.1 0 0 1-1.4 1.7L14 7.7l-8.4 7.1a1.1 1.1 0 0 1-1.4-1.7Z"
        fill="url(#homeRoofGrad)"
      />

      {/* Door */}
      <path
        d="M11.6 23.8v-5.6a2.4 2.4 0 0 1 4.8 0v5.6h-4.8Z"
        fill="url(#homeDoorGrad)"
      />
      <circle cx="15.1" cy="21" r="0.65" fill={isActive ? "#a7f3d0" : "#cbd5e1"} />

      {/* Specular top highlight */}
      <path
        d="M6.2 12.5 14 5.9l7.8 6.6"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ClockIcon({ isActive }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="w-6 h-6 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="clockBezelGrad" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor={isActive ? "#a7f3d0" : "#f1f5f9"} />
          <stop offset="55%" stopColor={isActive ? "#10b981" : "#64748b"} />
          <stop offset="100%" stopColor={isActive ? "#064e3b" : "#1e293b"} />
        </radialGradient>
        <radialGradient id="clockFaceGrad" cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#090d16" />
        </radialGradient>
      </defs>

      {/* Subtle shadow */}
      <ellipse cx="14" cy="25" rx="8" ry="1.4" fill="rgba(0,0,0,0.38)" />

      {/* Crown / top button */}
      <rect
        x="12.5"
        y="3.2"
        width="3"
        height="2.2"
        rx="1"
        fill={isActive ? "#6ee7b7" : "#94a3b8"}
      />

      {/* Outer metallic/glossy bezel */}
      <circle cx="14" cy="14.5" r="9.6" fill="url(#clockBezelGrad)" />

      {/* Inner dark dial */}
      <circle cx="14" cy="14.5" r="7.5" fill="url(#clockFaceGrad)" />

      {/* Hour markers (12, 3, 6, 9) */}
      <circle cx="14" cy="8.5" r="0.85" fill={isActive ? "#6ee7b7" : "#cbd5e1"} />
      <circle cx="20" cy="14.5" r="0.85" fill={isActive ? "#6ee7b7" : "#cbd5e1"} />
      <circle cx="14" cy="20.5" r="0.85" fill={isActive ? "#6ee7b7" : "#cbd5e1"} />
      <circle cx="8" cy="14.5" r="0.85" fill={isActive ? "#6ee7b7" : "#cbd5e1"} />

      {/* Hands */}
      <path
        d="M14 14.5V10.1"
        stroke={isActive ? "#ecfdf5" : "#f8fafc"}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M14 14.5l3.3 2"
        stroke={isActive ? "#34d399" : "#94a3b8"}
        strokeWidth="1.7"
        strokeLinecap="round"
      />

      {/* Center pin */}
      <circle cx="14" cy="14.5" r="1.45" fill={isActive ? "#34d399" : "#e2e8f0"} />
      <circle cx="13.6" cy="14.1" r="0.45" fill="#ffffff" />

      {/* Glass reflection */}
      <path
        d="M8.4 10.6a7.2 7.2 0 0 1 8.8-3.2"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function TasbihBead({ cx, cy, r, isActive, isPrimary = false }) {
  const highlight = isPrimary ? "#fef3c7" : isActive ? "#a7f3d0" : "#f1f5f9";
  const mid = isPrimary ? "#f59e0b" : isActive ? "#10b981" : "#64748b";
  const dark = isPrimary ? "#78350f" : isActive ? "#064e3b" : "#1e293b";

  return (
    <g>
      <circle cx={cx + 0.5} cy={cy + 0.9} r={r} fill="rgba(0,0,0,0.35)" />
      <circle cx={cx} cy={cy} r={r} fill={mid} />
      <circle cx={cx} cy={cy} r={r} fill={dark} fillOpacity="0.35" />
      <circle
        cx={cx - r * 0.32}
        cy={cy - r * 0.32}
        r={r * 0.34}
        fill={highlight}
        fillOpacity="0.85"
      />
    </g>
  );
}

function TasbihIcon({ isActive }) {
  const beads = [
    { cx: 14, cy: 5.5, r: 2.35, isPrimary: true },
    { cx: 19.3, cy: 7.4, r: 2.05 },
    { cx: 22.1, cy: 12.4, r: 2.05 },
    { cx: 20.6, cy: 18.1, r: 2.05 },
    { cx: 16.3, cy: 21.8, r: 2.05 },
    { cx: 11.7, cy: 21.8, r: 2.05 },
    { cx: 7.4, cy: 18.1, r: 2.05 },
    { cx: 5.9, cy: 12.4, r: 2.05 },
    { cx: 8.7, cy: 7.4, r: 2.05 },
  ];

  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className="w-6 h-6 overflow-visible"
      aria-hidden="true"
    >
      {/* Connecting cord */}
      <circle
        cx="14"
        cy="14.2"
        r="8.3"
        stroke={isActive ? "rgba(167,243,208,0.45)" : "rgba(148,163,184,0.35)"}
        strokeWidth="1.2"
        strokeDasharray="1.8 1.4"
      />

      {/* Tassel / Imam tail at bottom */}
      <path
        d="M14 22.3v2.5M12.7 23.2v1.8M15.3 23.2v1.8"
        stroke={isActive ? "#fbbf24" : "#94a3b8"}
        strokeWidth="1.25"
        strokeLinecap="round"
      />

      {/* Beads with 3D specular highlights */}
      {beads.map((b, idx) => (
        <TasbihBead key={idx} {...b} isActive={isActive} />
      ))}
    </svg>
  );
}

const NAV_ITEMS = [
  { id: "home", label: "الرئيسية", Icon: HomeIcon },
  { id: "prayers", label: "المواقيت", Icon: ClockIcon },
  { id: "tasbih", label: "السبحة", Icon: TasbihIcon },
];

export default function Navbar({ activeTab, setActiveTab }) {
  return (
    <nav
      aria-label="التنقل الرئيسي"
      style={{
        marginBottom: "env(safe-area-inset-bottom, 0px)",
      }}
      className="fixed bottom-4 inset-x-0 px-4 z-20 pointer-events-none"
    >
      <div className="pointer-events-auto max-w-md mx-auto flex gap-1.5 p-1.5 rounded-full bg-slate-900/85 backdrop-blur-xl border border-white/15 shadow-2xl shadow-black/40">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
              title={label}
              className={`flex-1 py-2 px-3 rounded-full flex items-center justify-center transition duration-200 ${
                isActive
                  ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/40 shadow-md shadow-emerald-950/60 scale-[1.02]"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border border-transparent"
              }`}
            >
              <Icon isActive={isActive} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}