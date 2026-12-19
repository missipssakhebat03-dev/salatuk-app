export default function Header({ city, hijriDate, gregorianDate }) {
  return (
    <header className="fixed top-3 inset-x-0 px-4 z-20">
      <div className="max-w-md mx-auto flex items-center justify-between px-5 py-3 rounded-full bg-slate-900/75 backdrop-blur-xl border border-white/15 shadow-lg shadow-black/25">
        <div>
          <h1 className="text-xl font-bold text-emerald-400 leading-tight">صلاتي</h1>
          <p className="text-[11px] text-slate-400">{hijriDate || "..."}</p>
        </div>

        {/* مسجد في المنتصف مع إضاءة صفراء ناعمة تتصاعد وتعود ببطء */}
        <div
          aria-label="مسجد بإضاءة صفراء ناعمة"
          className="relative flex items-center justify-center w-11 h-9 shrink-0"
        >
          <svg
            viewBox="0 0 64 48"
            className="w-10 h-8 overflow-visible"
            role="img"
            aria-label="مسجد في منتصف الهيدر"
          >
            <defs>
              <radialGradient id="headerYellowGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fde047" stopOpacity="0.9" />
                <stop offset="55%" stopColor="#facc15" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#eab308" stopOpacity="0" />
              </radialGradient>
            </defs>

            <circle
              cx="32"
              cy="25"
              r="22"
              fill="url(#headerYellowGlow)"
              className="header-yellow-breath"
            />

            <line
              x1="12"
              y1="40"
              x2="52"
              y2="40"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            <rect
              x="45"
              y="14"
              width="4.5"
              height="26"
              rx="1"
              fill="rgba(15,23,42,0.85)"
              stroke="#6ee7b7"
              strokeWidth="1"
            />
            <path d="M45 14 Q47.25 8 49.5 14 Z" fill="#fde047" />

            <path
              d="M19 25 Q32 10 45 25 Z"
              fill="rgba(52,211,153,0.22)"
              stroke="#34d399"
              strokeWidth="1.3"
            />
            <circle
              cx="32"
              cy="11"
              r="1.8"
              fill="#fde047"
              className="header-yellow-lamp"
            />

            <rect
              x="16"
              y="25"
              width="32"
              height="15"
              rx="2"
              fill="rgba(15,23,42,0.88)"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth="1.2"
            />

            <path
              d="M29.5 40 L29.5 31 A2.5 2.5 0 0 1 34.5 31 L34.5 40 Z"
              fill="#fde047"
              className="header-yellow-lamp"
            />
            <circle
              cx="22"
              cy="32"
              r="1.8"
              fill="#fde047"
              className="header-yellow-lamp"
            />
            <circle
              cx="42"
              cy="32"
              r="1.8"
              fill="#fde047"
              className="header-yellow-lamp"
            />
          </svg>

          <style>{`
            .header-yellow-breath {
              animation: slowYellowComeAndBack 4.4s ease-in-out infinite;
            }
            .header-yellow-lamp {
              animation: slowYellowLamp 4.4s ease-in-out infinite;
            }
            @keyframes slowYellowComeAndBack {
              0%, 100% {
                opacity: 0.25;
                transform: scale(0.85);
                transform-origin: 32px 25px;
              }
              50% {
                opacity: 0.95;
                transform: scale(1.14);
                transform-origin: 32px 25px;
              }
            }
            @keyframes slowYellowLamp {
              0%, 100% {
                opacity: 0.45;
              }
              50% {
                opacity: 1;
              }
            }
          `}</style>
        </div>

        <div className="text-left text-[11px] text-slate-400">
          <p className="font-semibold text-slate-100">{city}</p>
          <p>{gregorianDate}</p>
        </div>
      </div>
    </header>
  );
}