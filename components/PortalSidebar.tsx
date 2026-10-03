"use client";

const primaryItems = [
  { id: "top", label: "Dashboard", hindi: "डैशबोर्ड", icon: "⌂" },
  { id: "investigation", label: "Investigation", hindi: "जांच", icon: "⌕" },
];

const intelligenceItems = [
  { id: "money-flow", label: "Money Flow", hindi: "धन प्रवाह", icon: "↗" },
  { id: "flagged", label: "Flagged Accounts", hindi: "चिन्हित खाते", icon: "!" },
  { id: "syndicates", label: "Syndicates", hindi: "संदिग्ध नेटवर्क", icon: "◎" },
  { id: "network", label: "Network Analysis", hindi: "नेटवर्क विश्लेषण", icon: "◇" },
];

const evidenceItems = [
  { id: "timeline", label: "Timeline", hindi: "समयरेखा", icon: "◷" },
  { id: "accounts", label: "Accounts", hindi: "खाते", icon: "▤" },
  { id: "evidence", label: "Case Evidence", hindi: "प्रकरण साक्ष्य", icon: "□" },
];

function NavItem({
  item,
  active,
}: {
  item: { id: string; label: string; hindi: string; icon: string };
  active?: boolean;
}) {
  return (
    <button
      onClick={() => {
        window.dispatchEvent(
          new CustomEvent("pehra:navigate", {
            detail: item.id,
          })
        );
      }}
      className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition ${
        active
          ? "border border-cyan-400/20 bg-cyan-400/10 text-cyan-300"
          : "text-slate-400 hover:bg-slate-900 hover:text-white"
      }`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border text-base font-bold ${
          active
            ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-300"
            : "border-slate-700 bg-slate-900 text-slate-400"
        }`}
      >
        {item.icon}
      </span>

      <span className="min-w-0">
        <span className="block text-[14px] font-semibold">
          {item.label}
        </span>
        <span className="mt-0.5 block text-xs text-slate-500">
          {item.hindi}
        </span>
      </span>
    </button>
  );
}

export default function PortalSidebar() {
  return (
    <aside className="fixed left-0 top-[73px] z-40 hidden h-[calc(100vh-73px)] w-[255px] border-r border-slate-800 bg-[#07101a] lg:block">
      <div className="flex h-full flex-col">

        <div className="border-b border-slate-800 px-5 py-5">
          <div className="text-sm font-black tracking-[0.12em] text-white">
            पहरा <span className="text-slate-500">· PEHRA</span>
          </div>

          <div className="mt-2 text-lg font-bold text-white">
            जांच नियंत्रण कक्ष
          </div>

          <div className="mt-1 text-xs leading-5 text-slate-500">
            Digital Financial Crime
            <br />
            Intelligence System
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5">

          <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">
            मुख्य मेनू
          </div>

          <div className="space-y-1">
            {primaryItems.map((item, i) => (
              <NavItem key={item.id} item={item} active={i === 1} />
            ))}
          </div>

          <div className="my-5 border-t border-slate-800" />

          <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">
            Intelligence
          </div>

          <div className="space-y-1">
            {intelligenceItems.map((item) => (
              <NavItem key={item.id} item={item} />
            ))}
          </div>

          <div className="my-5 border-t border-slate-800" />

          <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">
            Evidence & Records
          </div>

          <div className="space-y-1">
            {evidenceItems.map((item) => (
              <NavItem key={item.id} item={item} />
            ))}
          </div>

        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-xs font-bold text-emerald-300">
                SYSTEM ONLINE
              </span>
            </div>

            <div className="mt-2 text-[11px] leading-5 text-slate-500">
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
