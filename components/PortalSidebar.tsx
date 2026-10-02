"use client";

const items = [
  { id: "top", label: "Dashboard", hindi: "डैशबोर्ड", icon: "⌂" },
  { id: "investigation", label: "Investigation", hindi: "जांच", icon: "⌕" },
  { id: "money-flow", label: "Money Flow", hindi: "धन प्रवाह", icon: "↗" },
  { id: "flagged", label: "Flagged Accounts", hindi: "चिन्हित खाते", icon: "!" },
  { id: "syndicates", label: "Syndicates", hindi: "संदिग्ध नेटवर्क", icon: "◎" },
  { id: "network", label: "Network Analysis", hindi: "नेटवर्क विश्लेषण", icon: "◇" },
  { id: "timeline", label: "Timeline", hindi: "समयरेखा", icon: "◷" },
  { id: "accounts", label: "Accounts", hindi: "खाते", icon: "▤" },
  { id: "evidence", label: "Case Evidence", hindi: "प्रकरण साक्ष्य", icon: "□" },
];

export default function PortalSidebar() {
  function goTo(id: string) {
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <aside className="fixed left-0 top-[73px] z-40 hidden h-[calc(100vh-73px)] w-[255px] border-r border-slate-800 bg-[#07101a] lg:block">
      <div className="flex h-full flex-col">

        <div className="border-b border-slate-800 px-5 py-5">
          <div className="text-sm font-bold tracking-[0.12em] text-white">
            पहरा <span className="text-slate-500">· PEHRA</span>
          </div>

          <div className="mt-2 text-lg font-bold text-white">
            जांच नियंत्रण कक्ष
          </div>

          <div className="mt-1 text-sm text-slate-500">
            Financial Crime Intelligence
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="mb-3 px-3 text-xs font-bold uppercase tracking-[0.18em] text-slate-500">
            मुख्य मेनू
          </div>

          <div className="space-y-1">
            {items.map((item, index) => (
              <button
                key={item.id}
                onClick={() => goTo(item.id)}
                className={`group flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition ${
                  index === 1
                    ? "border border-cyan-400/20 bg-cyan-400/10 text-cyan-300"
                    : "text-slate-400 hover:bg-slate-900 hover:text-white"
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-base font-bold">
                  {item.icon}
                </span>

                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold">
                    {item.label}
                  </span>

                  <span className="mt-1 block text-xs text-slate-500">
                    {item.hindi}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-sm font-bold text-emerald-300">
                SYSTEM ONLINE
              </span>
            </div>

            <div className="mt-2 text-xs leading-5 text-slate-500">
              Local intelligence engine
              <br />
              Offline-first investigation
            </div>
          </div>
        </div>

      </div>
    </aside>
  );
}
