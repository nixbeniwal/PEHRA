"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE || "https://pehra.onrender.com";

type Syndicate = {
  syndicate_id: string;
  cases: number;
  accounts: number;
  siphoned: number;
  shared_accounts: number;
  shared_edges: number;
  top_banks?: string;
};

type CaseItem = {
  case_id: string;
  victim: string;
  siphoned: number;
};

type AccountItem = {
  account: string;
  bank?: string;
  layer?: string;
  cases_in_syndicate?: number;
  risk?: number;
};

type LinkItem = {
  case_a: string;
  case_b: string;
  score: number;
  shared_accounts: number;
  shared_edges: number;
};

type SyndicateDetail = {
  syndicate: Syndicate & {
    held: number;
    shared_ips: number;
    priority_accounts?: string;
    priority_covers?: number;
  };
  cases: CaseItem[];
  accounts: AccountItem[];
  links: LinkItem[];
};

function money(value: number | undefined | null) {
  const n = Number(value || 0);

  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;

  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function layerColor(layer?: string) {
  switch (String(layer || "").toUpperCase()) {
    case "L1":
      return "#eab308";
    case "L2":
      return "#f97316";
    case "L3":
      return "#ef4444";
    default:
      return "#64748b";
  }
}

export default function SyndicateDashboard() {
  const [syndicates, setSyndicates] = useState<Syndicate[]>([]);
  const [selected, setSelected] = useState<SyndicateDetail | null>(null);

  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadSyndicates();
  }, []);

  async function loadSyndicates() {
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API}/syndicates`);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();

      setSyndicates(data.rows || []);

      if (data.rows?.length) {
        loadSyndicate(data.rows[0].syndicate_id);
      }
    } catch (err) {
      console.error(err);
      setError("Could not load syndicates.");
    } finally {
      setLoading(false);
    }
  }

  async function loadSyndicate(id: string) {
    setDetailLoading(true);

    try {
      const res = await fetch(
        `${API}/syndicates/${encodeURIComponent(id)}`
      );

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      setSelected(data);
    } catch (err) {
      console.error(err);
      setError("Could not load syndicate details.");
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <section className="mt-10 space-y-5">

      {/* HEADER */}
      <div>
        <div className="text-[10px] font-black uppercase tracking-[0.25em] text-violet-400">
          Network Intelligence
        </div>

        <h2 className="mt-2 text-2xl font-black text-white">
          Syndicate Investigation
        </h2>

        <p className="mt-1 text-xs text-slate-500">
          Victim cases linked through shared mule accounts and identical
          transaction paths.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-4 text-xs text-red-400">
          {error}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(350px,0.8fr)_minmax(500px,1.7fr)]">

        {/* SYNDICATE LIST */}
        <div className="rounded-2xl border border-slate-800 bg-[#080c13]">

          <div className="border-b border-slate-800 p-5">

            <div className="flex items-center justify-between">

              <h3 className="text-sm font-black text-white">
                Syndicates
              </h3>

              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-600">
                {syndicates.length} networks
              </span>

            </div>

            <p className="mt-2 text-[10px] leading-5 text-slate-600">
              Sorted by total siphoned amount.
            </p>

          </div>

          <div className="max-h-[650px] overflow-auto">

            {loading ? (
              <div className="p-10 text-center text-xs font-bold uppercase tracking-widest text-slate-600">
                Loading syndicates...
              </div>
            ) : syndicates.length === 0 ? (
              <div className="p-10 text-center text-xs font-bold uppercase tracking-widest text-slate-600">
                No syndicates found.
              </div>
            ) : (
              syndicates.map((s) => {

                const active =
                  selected?.syndicate?.syndicate_id ===
                  s.syndicate_id;

                return (
                  <button
                    key={s.syndicate_id}
                    onClick={() => loadSyndicate(s.syndicate_id)}
                    className={`block w-full border-b border-slate-800/60 p-4 text-left transition ${
                      active
                        ? "bg-violet-500/10"
                        : "hover:bg-slate-900/50"
                    }`}
                  >

                    <div className="flex items-center justify-between">

                      <span className="font-mono text-xs font-black text-white">
                        {s.syndicate_id}
                      </span>

                      <span className="font-mono text-xs font-black text-violet-400">
                        {money(s.siphoned)}
                      </span>

                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">

                      <MiniStat
                        label="Cases"
                        value={String(s.cases)}
                      />

                      <MiniStat
                        label="Accounts"
                        value={String(s.accounts)}
                      />

                      <MiniStat
                        label="Shared accounts"
                        value={String(s.shared_accounts)}
                      />

                      <MiniStat
                        label="Same A→B"
                        value={String(s.shared_edges)}
                      />

                    </div>

                    <div className="mt-3 text-[9px] uppercase tracking-widest text-slate-600">
                      {s.top_banks || "Banks unavailable"}
                    </div>

                  </button>
                );
              })
            )}

          </div>

        </div>

        {/* DETAIL */}
        <div className="rounded-2xl border border-slate-800 bg-[#080c13]">

          {!selected ? (
            <div className="flex min-h-[400px] items-center justify-center p-10 text-center text-xs font-bold uppercase tracking-widest text-slate-600">
              Select a syndicate
            </div>
          ) : detailLoading ? (
            <div className="flex min-h-[400px] items-center justify-center p-10 text-center text-xs font-bold uppercase tracking-widest text-slate-600">
              Loading syndicate intelligence...
            </div>
          ) : (
            <SyndicateDetailView
              data={selected}
            />
          )}

        </div>

      </div>

    </section>
  );
}

function SyndicateDetailView({
  data,
}: {
  data: SyndicateDetail;
}) {
  const s = data.syndicate;

  const priority = String(
    s.priority_accounts || ""
  )
    .split(" ")
    .filter(Boolean)
    .map((item) => {
      const match = item.match(/^(.+)\((\d+)\)$/);

      return match
        ? {
            account: match[1],
            cases: match[2],
          }
        : {
            account: item,
            cases: "",
          };
    });

  return (
    <div>

      {/* DETAIL HEADER */}
      <div className="border-b border-slate-800 p-5">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>
            <div className="text-[9px] font-black uppercase tracking-widest text-violet-400">
              Selected Network
            </div>

            <h3 className="mt-1 font-mono text-xl font-black text-white">
              {s.syndicate_id}
            </h3>
          </div>

          <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 px-3 py-2 text-right">

            <div className="text-[9px] uppercase tracking-widest text-slate-600">
              Siphoned
            </div>

            <div className="font-mono text-lg font-black text-violet-400">
              {money(s.siphoned)}
            </div>

          </div>

        </div>

      </div>

      {/* STATS */}
      <div className="grid grid-cols-2 gap-3 p-5 lg:grid-cols-4">

        <Stat
          label="Siphoned"
          value={money(s.siphoned)}
        />

        <Stat
          label="Held"
          value={money(s.held)}
        />

        <Stat
          label="Victim cases"
          value={String(s.cases)}
        />

        <Stat
          label="Mule accounts"
          value={String(s.accounts)}
        />

      </div>

      {/* LINK EVIDENCE */}
      <div className="mx-5 rounded-xl border border-slate-800 bg-[#0b111b] p-4">

        <div className="text-[9px] font-black uppercase tracking-widest text-slate-600">
          Link Evidence
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">

          <Evidence
            label="Shared accounts"
            value={String(s.shared_accounts)}
          />

          <Evidence
            label="Identical A→B"
            value={String(s.shared_edges)}
          />

          <Evidence
            label="Shared IPs"
            value={String(s.shared_ips)}
          />

          <Evidence
            label="Priority coverage"
            value={String(s.priority_covers ?? "—")}
          />

        </div>

        <div className="mt-3 text-[10px] text-slate-600">
          Top banks:{" "}
          <span className="text-slate-400">
            {s.top_banks || "Unavailable"}
          </span>
        </div>

      </div>

      {/* CASE NETWORK */}
      <div className="p-5">

        <div className="mb-3">

          <h4 className="text-sm font-black text-white">
            Case Network
          </h4>

          <p className="mt-1 text-[10px] text-slate-600">
            Links represent shared-account or identical-transfer evidence
            between victim cases.
          </p>

        </div>

        <SyndicateGraph
          cases={data.cases}
          links={data.links}
        />

      </div>

      {/* PRIORITY ACCOUNTS */}
      <div className="border-t border-slate-800 p-5">

        <h4 className="text-sm font-black text-white">
          Priority Accounts
        </h4>

        <p className="mt-1 text-[10px] text-slate-600">
          Accounts appearing across multiple cases.
        </p>

        <div className="mt-4 overflow-auto">

          <table className="w-full min-w-[500px] text-left">

            <thead>
              <tr className="border-b border-slate-800 text-[9px] uppercase tracking-widest text-slate-600">

                <th className="px-3 py-3">
                  Account
                </th>

                <th className="px-3 py-3">
                  Bank
                </th>

                <th className="px-3 py-3">
                  Layer
                </th>

                <th className="px-3 py-3">
                  Additional Cases
                </th>

              </tr>
            </thead>

            <tbody>

              {priority.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-8 text-center text-xs text-slate-600"
                  >
                    No priority accounts recorded.
                  </td>
                </tr>
              ) : (
                priority.map((item) => {

                  const account = data.accounts.find(
                    (a) => a.account === item.account
                  );

                  return (
                    <tr
                      key={item.account}
                      className="border-b border-slate-800/60"
                    >

                      <td className="px-3 py-3 font-mono text-xs font-bold text-slate-300">
                        {item.account}
                      </td>

                      <td className="px-3 py-3 text-xs text-slate-500">
                        {account?.bank || "—"}
                      </td>

                      <td className="px-3 py-3">

                        <span
                          className="rounded-full px-2 py-1 text-[9px] font-black"
                          style={{
                            color: layerColor(account?.layer),
                            backgroundColor: `${layerColor(
                              account?.layer
                            )}18`,
                          }}
                        >
                          {account?.layer || "—"}
                        </span>

                      </td>

                      <td className="px-3 py-3 font-mono text-xs text-slate-400">
                        +{item.cases || "0"}
                      </td>

                    </tr>
                  );
                })
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* CASES */}
      <div className="border-t border-slate-800 p-5">

        <h4 className="text-sm font-black text-white">
          Cases in this Syndicate
        </h4>

        <div className="mt-4 max-h-[240px] overflow-auto">

          <table className="w-full text-left">

            <thead className="sticky top-0 bg-[#080c13]">

              <tr className="border-b border-slate-800 text-[9px] uppercase tracking-widest text-slate-600">

                <th className="px-3 py-3">
                  Case
                </th>

                <th className="px-3 py-3">
                  Victim
                </th>

                <th className="px-3 py-3 text-right">
                  Siphoned
                </th>

              </tr>

            </thead>

            <tbody>

              {data.cases.map((item) => (
                <tr
                  key={item.case_id}
                  className="border-b border-slate-800/60"
                >

                  <td className="px-3 py-3 font-mono text-xs font-bold text-slate-300">
                    {item.case_id}
                  </td>

                  <td className="px-3 py-3 font-mono text-xs text-slate-500">
                    {item.victim}
                  </td>

                  <td className="px-3 py-3 text-right font-mono text-xs font-bold text-white">
                    {money(item.siphoned)}
                  </td>

                </tr>
              ))}

            </tbody>

          </table>

        </div>

      </div>

      {/* ALL ACCOUNTS */}
      <div className="border-t border-slate-800 p-5">

        <h4 className="text-sm font-black text-white">
          All Accounts
          <span className="ml-2 text-xs text-slate-600">
            ({data.accounts.length})
          </span>
        </h4>

        <div className="mt-4 max-h-[280px] overflow-auto">

          <table className="w-full min-w-[550px] text-left">

            <thead className="sticky top-0 bg-[#080c13]">

              <tr className="border-b border-slate-800 text-[9px] uppercase tracking-widest text-slate-600">

                <th className="px-3 py-3">
                  Account
                </th>

                <th className="px-3 py-3">
                  Bank
                </th>

                <th className="px-3 py-3">
                  Layer
                </th>

                <th className="px-3 py-3">
                  Cases
                </th>

                <th className="px-3 py-3">
                  Risk
                </th>

              </tr>

            </thead>

            <tbody>

              {data.accounts.slice(0, 200).map((account) => {

                const risk = Number(account.risk || 0);

                return (
                  <tr
                    key={account.account}
                    className="border-b border-slate-800/60"
                  >

                    <td className="px-3 py-3 font-mono text-xs font-bold text-slate-300">
                      {account.account}
                    </td>

                    <td className="px-3 py-3 text-xs text-slate-500">
                      {account.bank || "—"}
                    </td>

                    <td className="px-3 py-3">

                      <span
                        className="rounded-full px-2 py-1 text-[9px] font-black"
                        style={{
                          color: layerColor(account.layer),
                          backgroundColor: `${layerColor(
                            account.layer
                          )}18`,
                        }}
                      >
                        {account.layer || "—"}
                      </span>

                    </td>

                    <td className="px-3 py-3 font-mono text-xs text-slate-400">
                      {account.cases_in_syndicate ?? 0}
                    </td>

                    <td className="px-3 py-3">

                      <span
                        className="font-mono text-xs font-black"
                        style={{
                          color:
                            risk >= 70
                              ? "#ef4444"
                              : risk >= 40
                              ? "#f59e0b"
                              : "#22c55e",
                        }}
                      >
                        {risk}
                      </span>

                    </td>

                  </tr>
                );
              })}

            </tbody>

          </table>

        </div>

      </div>

    </div>
  );
}

function SyndicateGraph({
  cases,
  links,
}: {
  cases: CaseItem[];
  links: LinkItem[];
}) {
  const W = 620;
  const H = 440;
  const cx = W / 2;
  const cy = H / 2;
  const R = 165;

  if (!cases.length) {
    return (
      <div className="flex h-[440px] items-center justify-center text-sm text-slate-500">
        No cases in this syndicate.
      </div>
    );
  }

  const maxAmount = Math.max(
    ...cases.map((c) => Number(c.siphoned) || 0),
    1
  );

  const positions: Record<
    string,
    { x: number; y: number; r: number; caseItem: CaseItem }
  > = {};

  cases.forEach((c, i) => {
    const angle =
      (2 * Math.PI * i) / cases.length - Math.PI / 2;

    const amount = Number(c.siphoned) || 0;

    const r =
      7 + 12 * Math.sqrt(amount / maxAmount);

    positions[c.case_id] = {
      x: cx + R * Math.cos(angle),
      y: cy + R * Math.sin(angle),
      r,
      caseItem: c,
    };
  });

  const maxScore = Math.max(
    ...links.map((l) => Number(l.score) || 0),
    1
  );

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[620px]"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* subtle center area */}
        <circle
          cx={cx}
          cy={cy}
          r={45}
          fill="none"
          stroke="#1e293b"
          strokeWidth="1"
          opacity="0.35"
        />

        {/* relationship lines */}
        {links.map((link, i) => {
          const a = positions[link.case_a];
          const b = positions[link.case_b];

          if (!a || !b) return null;

          const width =
            0.8 +
            3.2 *
              ((Number(link.score) || 0) / maxScore);

          return (
            <line
              key={`${link.case_a}-${link.case_b}-${i}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="#8b5cf6"
              strokeOpacity={0.55}
              strokeWidth={width}
            >
              <title>
                {link.case_a} ↔ {link.case_b}
                {" | "}
                Score: {link.score}
                {" | "}
                Shared accounts: {link.shared_accounts}
                {" | "}
                Identical transfers: {link.shared_edges}
              </title>
            </line>
          );
        })}

        {/* case nodes */}
        {cases.map((c) => {
          const p = positions[c.case_id];

          if (!p) return null;

          const shortId = c.case_id.replace("CASE-", "#");

          return (
            <g
              key={c.case_id}
              className="cursor-pointer"
              onClick={() => {
                const event = new CustomEvent(
                  "pehra-open-case",
                  {
                    detail: c.victim,
                  }
                );
                window.dispatchEvent(event);
              }}
            >
              {/* blue case circle */}
              <circle
                cx={p.x}
                cy={p.y}
                r={p.r}
                fill="#3b82f6"
                fillOpacity={0.9}
                stroke="#ffffff"
                strokeWidth={1.5}
              />

              {/* case ID */}
              <text
                x={p.x}
                y={p.y + p.r + 12}
                textAnchor="middle"
                fontSize="9.5"
                fill="#94a3b8"
              >
                {shortId}
              </text>

              <title>
                {c.case_id} | Victim: {c.victim} | ₹
                {Number(c.siphoned || 0).toLocaleString("en-IN")}
              </title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function MiniStat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-slate-800 bg-[#0b111b] px-3 py-2">
      <div className="text-[8px] uppercase tracking-widest text-slate-600">
        {label}
      </div>
      <div className="mt-1 font-mono text-xs font-black text-slate-300">
        {value}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#0b111b] p-3">
      <div className="text-[8px] uppercase tracking-widest text-slate-600">
        {label}
      </div>
      <div className="mt-2 font-mono text-sm font-black text-white">
        {value}
      </div>
    </div>
  );
}

function Evidence({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-slate-800 bg-[#080c13] px-3 py-3">
      <div className="text-[8px] uppercase tracking-widest text-slate-600">
        {label}
      </div>
      <div className="mt-1 font-mono text-sm font-black text-violet-400">
        {value}
      </div>
    </div>
  );
}

