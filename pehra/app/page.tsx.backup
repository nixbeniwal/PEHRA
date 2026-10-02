"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Download,
  Fingerprint,
  Search,
  ShieldAlert,
  Target,
  Zap,
  Database,
  Network,
  FileWarning,
  Lock,
  Activity,
  ExternalLink,
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

type TraceNode = {
  account: string;
  bank: string;
  ifsc: string;
  hop: number;
  layer: string;
  layer_by_hop: string;
  risk: number;
  role: string;
  received: number;
  forwarded: number;
  held: number;
  first_seen: string | null;
  reasons: string;
};

type TraceEdge = {
  row: number;
  txn_id: string;
  source: string;
  target: string;
  amount: number;
  traced_amount: number;
  timestamp: string;
  mode: string;
  narration: string;
  source_ifsc: string;
  target_ifsc: string;
  ip: string;
  device: string;
  hop: number;
};

type TraceResponse = {
  ok: boolean;
  victim: string;
  max_hops: number;
  summary: {
    total_siphoned: number;
    first_transfer: string;
    last_transfer: string;
    accounts_in_trail: number;
    transactions: number;
    total_to_freeze: number;
    layer_mismatch: number;
  };
  layers: Record<
    string,
    {
      accounts: number;
      received: number;
    }
  >;
  nodes: TraceNode[];
  edges: TraceEdge[];
  freeze_list: TraceNode[];
};

function money(value: number) {
  return `₹${value.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function shortMoney(value: number) {
  if (value >= 10000000) {
    return `₹${(value / 10000000).toFixed(1)}Cr`;
  }

  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1)}L`;
  }

  if (value >= 1000) {
    return `₹${(value / 1000).toFixed(1)}K`;
  }

  return money(value);
}

function riskColor(risk: number) {
  if (risk >= 90) return "text-red-400";
  if (risk >= 70) return "text-amber-400";
  return "text-emerald-400";
}

function layerStyle(layer: string) {
  if (layer === "L3") {
    return "border-red-400/20 bg-red-400/5 text-red-300";
  }

  if (layer === "L2") {
    return "border-amber-400/20 bg-amber-400/5 text-amber-300";
  }

  if (layer === "L1") {
    return "border-cyan-400/20 bg-cyan-400/5 text-cyan-300";
  }

  return "border-white/10 bg-white/5 text-white/50";
}

function Graph({
  data,
  selected,
  onSelect,
}: {
  data: TraceResponse;
  selected: TraceNode | null;
  onSelect: (node: TraceNode) => void;
}) {
  const nodes = data.nodes;
  const edges = data.edges;

  const victim = nodes.find((n) => n.hop === 0);

  const layer1 = nodes.filter((n) => n.hop === 1);
  const layer2 = nodes.filter((n) => n.hop === 2);
  const layer3 = nodes.filter((n) => n.hop === 3);

  const width = 1000;
  const height = 470;

  const positions = new Map<string, { x: number; y: number }>();

  if (victim) {
    positions.set(victim.account, { x: 90, y: height / 2 });
  }

  layer1.forEach((node, i) => {
    positions.set(node.account, {
      x: 290,
      y: height / 2,
    });
  });

  layer2.forEach((node, i) => {
    const spacing = height / (layer2.length + 1);

    positions.set(node.account, {
      x: 530,
      y: spacing * (i + 1),
    });
  });

  layer3.forEach((node, i) => {
    const spacing = height / (layer3.length + 1);

    positions.set(node.account, {
      x: 790,
      y: spacing * (i + 1),
    });
  });

  return (
    <div className="relative h-full overflow-hidden bg-[#070c14]">
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      <div className="absolute left-5 top-5 z-10 rounded-lg border border-white/10 bg-black/40 px-3 py-2 backdrop-blur">
        <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-white/35">
          Live transaction topology
        </div>

        <div className="mt-1 flex items-center gap-2">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
          <span className="font-mono text-[10px] text-cyan-300">
            {nodes.length} NODES / {edges.length} EDGES
          </span>
        </div>
      </div>

      <div className="absolute right-5 top-5 z-10 flex gap-2">
        <span className="rounded-md border border-cyan-400/20 bg-cyan-400/5 px-2 py-1 font-mono text-[9px] text-cyan-300">
          VICTIM
        </span>

        <span className="rounded-md border border-cyan-400/20 bg-cyan-400/5 px-2 py-1 font-mono text-[9px] text-cyan-300">
          L1
        </span>

        <span className="rounded-md border border-amber-400/20 bg-amber-400/5 px-2 py-1 font-mono text-[9px] text-amber-300">
          L2
        </span>

        <span className="rounded-md border border-red-400/20 bg-red-400/5 px-2 py-1 font-mono text-[9px] text-red-300">
          L3
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {edges.map((edge) => {
          const source = positions.get(edge.source);
          const target = positions.get(edge.target);

          if (!source || !target) return null;

          const isSelected =
            selected?.account === edge.source ||
            selected?.account === edge.target;

          return (
            <g key={`${edge.txn_id}-${edge.row}`}>
              <line
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
                stroke={
                  edge.hop === 1
                    ? "#22d3ee"
                    : edge.hop === 2
                      ? "#f59e0b"
                      : "#ef4444"
                }
                strokeOpacity={isSelected ? 0.9 : 0.35}
                strokeWidth={isSelected ? 2.5 : 1.3}
              />

              {isSelected && (
                <circle
                  cx={(source.x + target.x) / 2}
                  cy={(source.y + target.y) / 2}
                  r="4"
                  fill="#22d3ee"
                  filter="url(#glow)"
                />
              )}
            </g>
          );
        })}

        {nodes.map((node) => {
          const p = positions.get(node.account);

          if (!p) return null;

          const active = selected?.account === node.account;

          const fill =
            node.hop === 0
              ? "#22d3ee"
              : node.hop === 1
                ? "#22d3ee"
                : node.hop === 2
                  ? "#f59e0b"
                  : "#ef4444";

          return (
            <g
              key={node.account}
              onClick={() => onSelect(node)}
              className="cursor-pointer"
            >
              {active && (
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={25}
                  fill="none"
                  stroke={fill}
                  strokeOpacity="0.5"
                  strokeWidth="2"
                />
              )}

              <circle
                cx={p.x}
                cy={p.y}
                r={node.hop === 0 ? 15 : 11}
                fill="#080d15"
                stroke={fill}
                strokeWidth={active ? 3 : 2}
                filter={node.hop === 3 ? "url(#glow)" : undefined}
              />

              <circle
                cx={p.x}
                cy={p.y}
                r={node.hop === 0 ? 6 : 4}
                fill={fill}
              />

              <text
                x={p.x}
                y={p.y + 32}
                textAnchor="middle"
                fill="white"
                fillOpacity="0.75"
                fontSize="10"
                fontFamily="monospace"
              >
                {node.account}
              </text>

              <text
                x={p.x}
                y={p.y + 46}
                textAnchor="middle"
                fill={fill}
                fillOpacity="0.8"
                fontSize="8"
                fontFamily="monospace"
              >
                {node.layer}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="absolute bottom-4 left-5 rounded-lg border border-white/10 bg-black/40 px-3 py-2 backdrop-blur">
        <div className="flex items-center gap-4 font-mono text-[9px] text-white/35">
          <span>
            <b className="text-cyan-400">●</b> SOURCE / L1
          </span>

          <span>
            <b className="text-amber-400">●</b> L2
          </span>

          <span>
            <b className="text-red-400">●</b> TERMINAL / L3
          </span>
        </div>
      </div>
    </div>
  );
}

export default function InvestigatePage() {
  const [account, setAccount] = useState("SBIN10000294");
  const [data, setData] = useState<TraceResponse | null>(null);
  const [selected, setSelected] = useState<TraceNode | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleTrace() {
    const value = account.trim();

    if (!value) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE}/trace/${encodeURIComponent(value)}`,
        {
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.detail || "Trace failed");
      }

      setData(result);
      setSelected(result.nodes?.[0] ?? null);
    } catch (err) {
      console.error(err);

      setData(null);
      setSelected(null);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to PEHRA local engine."
      );
    } finally {
      setLoading(false);
    }
  }

  function exportTrace() {
    if (!data) return;

    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = `pehra-trace-${data.victim}.json`;
    a.click();

    URL.revokeObjectURL(url);
  }

  const selectedNode =
    selected ??
    (data?.nodes?.length ? data.nodes[0] : null);

  return (
    <main className="min-h-screen bg-[#06090f] text-white">
      {/* TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#080c13]/90 backdrop-blur-xl">
        <div className="flex h-16 items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-lg border border-white/10 p-2 text-white/60 transition hover:bg-white/5 hover:text-white"
            >
              <ArrowLeft size={17} />
            </Link>

            <div>
              <div className="flex items-center gap-2">
                <ShieldAlert size={17} className="text-cyan-400" />

                <span className="font-mono text-xs tracking-[0.25em] text-cyan-400">
                  PEHRA
                </span>
              </div>

              <p className="text-[10px] uppercase tracking-[0.2em] text-white/35">
                Investigation Console
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-3 py-1.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />

              <span className="font-mono text-[10px] tracking-wider text-emerald-300">
                LOCAL ENGINE ONLINE
              </span>
            </div>

            <div className="font-mono text-[10px] text-white/30">
              CASE / PH-0241
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1600px] px-6 py-7">
        {/* HEADER */}
        <section className="mb-7">
          <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em] text-cyan-400/70">
            <Target size={13} />
            Digital Forensics / Trace Engine
          </div>

          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight">
                Investigation Console
              </h1>

              <p className="mt-2 max-w-2xl text-sm text-white/40">
                Trace suspicious fund movement across mule layers and terminal
                accounts.
              </p>
            </div>

            <div className="font-mono text-[10px] text-white/25">
              4-HOP TRACE ENGINE // TARGET &lt; 2 SEC
            </div>
          </div>
        </section>

        {/* SEARCH */}
        <section className="mb-6 rounded-2xl border border-white/10 bg-white/[0.025] p-4 shadow-2xl">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search
                size={17}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-white/25"
              />

              <input
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleTrace();
                }}
                placeholder="Enter victim account..."
                className="h-12 w-full rounded-xl border border-white/10 bg-black/30 pl-11 pr-4 font-mono text-sm text-white outline-none transition placeholder:text-white/20 focus:border-cyan-400/40"
              />
            </div>

            <button
              onClick={handleTrace}
              disabled={loading}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-7 text-sm font-semibold text-black transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Zap size={16} />

              {loading ? "TRACING..." : "TRACE NETWORK"}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-wider text-white/25">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />

            Try:
            <button
              onClick={() => setAccount("SBIN10000294")}
              className="text-cyan-400/70 hover:text-cyan-300"
            >
              SBIN10000294
            </button>

            <span className="mx-1 text-white/10">•</span>

            LOCAL DATASTORE
            <span className="text-emerald-400">● READY</span>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-400/20 bg-red-400/5 p-4">
              <CircleAlert
                size={17}
                className="mt-0.5 shrink-0 text-red-400"
              />

              <div>
                <p className="text-sm font-medium text-red-300">
                  Trace failed
                </p>

                <p className="mt-1 font-mono text-[10px] text-red-300/60">
                  {error}
                </p>

                <p className="mt-2 font-mono text-[9px] text-white/25">
                  Ensure PEHRA FastAPI is running on 127.0.0.1:8000.
                </p>
              </div>
            </div>
          )}
        </section>

        {!data && !loading && !error && (
          <section className="flex min-h-[500px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02]">
            <div className="text-center">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-400/5">
                <Fingerprint
                  size={28}
                  className="text-cyan-400"
                />
              </div>

              <h2 className="text-lg font-medium">
                Ready for investigation
              </h2>

              <p className="mx-auto mt-2 max-w-md text-sm text-white/35">
                Enter a victim account and launch the local 4-hop trace engine
                to reconstruct the suspected laundering network.
              </p>
            </div>
          </section>
        )}

        {loading && (
          <section className="flex min-h-[500px] items-center justify-center rounded-2xl border border-white/10 bg-white/[0.02]">
            <div className="text-center">
              <div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-2 border-white/10 border-t-cyan-400" />

              <p className="font-mono text-xs tracking-[0.2em] text-cyan-300">
                RUNNING 4-HOP TRACE
              </p>

              <p className="mt-2 text-xs text-white/30">
                Traversing local transaction graph...
              </p>
            </div>
          </section>
        )}

        {data && !loading && (
          <>
            {/* SUMMARY STRIP */}
            <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-white/30">
                    Victim
                  </span>

                  <Target size={14} className="text-cyan-400/60" />
                </div>

                <p className="mt-3 truncate font-mono text-sm">
                  {data.victim}
                </p>
              </div>

              <div className="rounded-xl border border-red-400/15 bg-red-400/[0.03] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-white/30">
                    Siphoned
                  </span>

                  <Activity size={14} className="text-red-400/60" />
                </div>

                <p className="mt-3 font-mono text-lg text-red-300">
                  {shortMoney(data.summary.total_siphoned)}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-white/30">
                    Accounts
                  </span>

                  <Network size={14} className="text-cyan-400/60" />
                </div>

                <p className="mt-3 font-mono text-lg">
                  {data.summary.accounts_in_trail}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-white/30">
                    Transactions
                  </span>

                  <Database size={14} className="text-cyan-400/60" />
                </div>

                <p className="mt-3 font-mono text-lg">
                  {data.summary.transactions}
                </p>
              </div>

              <div className="rounded-xl border border-red-400/15 bg-red-400/[0.03] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-white/30">
                    Freeze
                  </span>

                  <Lock size={14} className="text-red-400/60" />
                </div>

                <p className="mt-3 font-mono text-lg text-red-300">
                  {shortMoney(data.summary.total_to_freeze)}
                </p>
              </div>
            </section>

            {/* TRACE PATH */}
            <section className="mb-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/35">
                    Fund Flow
                  </p>

                  <h2 className="mt-1 text-sm font-medium">
                    Suspected laundering path
                  </h2>
                </div>

                <div className="flex items-center gap-2 rounded-lg border border-red-400/20 bg-red-400/5 px-3 py-2">
                  <CircleAlert
                    size={14}
                    className="text-red-400"
                  />

                  <span className="font-mono text-[10px] text-red-300">
                    HIGH RISK NETWORK
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-4">
                {data.nodes
                  .filter((node) => node.hop <= 3)
                  .slice(0, 4)
                  .map((node, index, arr) => (
                    <button
                      key={node.account}
                      onClick={() => setSelected(node)}
                      className={`relative border-b border-white/10 p-5 text-left transition lg:border-b-0 lg:border-r ${
                        selectedNode?.account === node.account
                          ? "bg-cyan-400/[0.06]"
                          : "hover:bg-white/[0.03]"
                      }`}
                    >
                      {index < arr.length - 1 && (
                        <ChevronRight
                          className="absolute -right-2.5 top-1/2 z-10 hidden rounded-full border border-white/10 bg-[#0b1018] text-white/30 lg:block"
                          size={20}
                        />
                      )}

                      <div className="mb-5 flex items-center justify-between">
                        <span
                          className={`rounded-md border px-2 py-1 font-mono text-[9px] ${layerStyle(
                            node.layer
                          )}`}
                        >
                          {node.layer}
                        </span>

                        <span className="font-mono text-[9px] text-white/25">
                          HOP {node.hop}
                        </span>
                      </div>

                      <div className="mb-1 truncate font-mono text-sm text-white">
                        {node.account}
                      </div>

                      <div className="truncate text-xs text-white/35">
                        {node.role || "Victim Account"}
                      </div>

                      <div className="mt-5 flex items-end justify-between">
                        <div>
                          <p className="font-mono text-[9px] uppercase text-white/25">
                            Flow
                          </p>

                          <p className="mt-1 text-sm font-medium">
                            {shortMoney(
                              node.received || node.forwarded
                            )}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="font-mono text-[9px] uppercase text-white/25">
                            Risk
                          </p>

                          <p
                            className={`mt-1 font-mono text-sm ${riskColor(
                              node.risk
                            )}`}
                          >
                            {node.risk.toFixed(1)}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
              </div>
            </section>

            {/* MAIN GRID */}
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
              {/* GRAPH */}
              <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#080d15]">
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-cyan-400/60">
                      Network Topology
                    </p>

                    <h2 className="mt-1 text-sm font-medium">
                      Live transaction relationship graph
                    </h2>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={exportTrace}
                      className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 font-mono text-[9px] text-white/45 transition hover:bg-white/5 hover:text-white"
                    >
                      <Download size={13} />
                      EXPORT
                    </button>
                  </div>
                </div>

                <div className="h-[520px]">
                  <Graph
                    data={data}
                    selected={selectedNode}
                    onSelect={setSelected}
                  />
                </div>
              </section>

              {/* INTELLIGENCE PANEL */}
              <aside className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
                <div className="border-b border-white/10 px-5 py-4">
                  <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-cyan-400/60">
                    Account Intelligence
                  </p>

                  <h2 className="mt-1 text-sm font-medium">
                    Selected entity
                  </h2>
                </div>

                {selectedNode ? (
                  <div className="p-5">
                    <div className="mb-5 rounded-xl border border-white/10 bg-black/20 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span
                            className={`rounded-md border px-2 py-1 font-mono text-[9px] ${layerStyle(
                              selectedNode.layer
                            )}`}
                          >
                            {selectedNode.layer}
                          </span>

                          <p className="mt-3 break-all font-mono text-sm">
                            {selectedNode.account}
                          </p>

                          <p className="mt-1 text-xs text-white/35">
                            {selectedNode.bank}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="font-mono text-[9px] uppercase text-white/25">
                            Risk
                          </p>

                          <p
                            className={`mt-1 font-mono text-xl ${riskColor(
                              selectedNode.risk
                            )}`}
                          >
                            {selectedNode.risk.toFixed(1)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                        <p className="font-mono text-[8px] uppercase text-white/25">
                          IFSC
                        </p>

                        <p className="mt-1 truncate font-mono text-[10px] text-white/65">
                          {selectedNode.ifsc}
                        </p>
                      </div>

                      <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                        <p className="font-mono text-[8px] uppercase text-white/25">
                          ROLE
                        </p>

                        <p className="mt-1 truncate text-[10px] text-white/65">
                          {selectedNode.role || "VICTIM"}
                        </p>
                      </div>

                      <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                        <p className="font-mono text-[8px] uppercase text-white/25">
                          RECEIVED
                        </p>

                        <p className="mt-1 font-mono text-[10px] text-white/65">
                          {shortMoney(selectedNode.received)}
                        </p>
                      </div>

                      <div className="rounded-lg border border-white/10 bg-black/20 p-3">
                        <p className="font-mono text-[8px] uppercase text-white/25">
                          HELD
                        </p>

                        <p className="mt-1 font-mono text-[10px] text-red-300">
                          {shortMoney(selectedNode.held)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="mb-2 flex items-center gap-2">
                        <FileWarning
                          size={13}
                          className="text-amber-400"
                        />

                        <span className="font-mono text-[9px] uppercase tracking-wider text-white/35">
                          Detection signals
                        </span>
                      </div>

                      <div className="rounded-xl border border-amber-400/10 bg-amber-400/[0.03] p-3">
                        <p className="text-[11px] leading-5 text-white/55">
                          {selectedNode.reasons ||
                            "No additional detection signals recorded."}
                        </p>
                      </div>
                    </div>

                    {selectedNode.first_seen && (
                      <div className="mt-5 flex items-center gap-2 border-t border-white/10 pt-4">
                        <Clock3
                          size={13}
                          className="text-white/30"
                        />

                        <span className="font-mono text-[9px] text-white/35">
                          FIRST SEEN
                        </span>

                        <span className="ml-auto font-mono text-[9px] text-white/55">
                          {selectedNode.first_seen}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-5 text-sm text-white/30">
                    Select a node from the graph.
                  </div>
                )}
              </aside>
            </div>

            {/* TRANSACTION LEDGER */}
            <section className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/35">
                    Transaction Ledger
                  </p>

                  <h2 className="mt-1 text-sm font-medium">
                    Traced movement
                  </h2>
                </div>

                <span className="font-mono text-[9px] text-white/25">
                  {data.edges.length} RECORDS
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <thead>
                    <tr className="border-b border-white/10 font-mono text-[9px] uppercase tracking-wider text-white/25">
                      <th className="px-5 py-3">Time</th>
                      <th className="px-5 py-3">Transaction</th>
                      <th className="px-5 py-3">Flow</th>
                      <th className="px-5 py-3">Amount</th>
                      <th className="px-5 py-3">Mode</th>
                      <th className="px-5 py-3">Hop</th>
                      <th className="px-5 py-3">Device</th>
                    </tr>
                  </thead>

                  <tbody>
                    {data.edges.map((edge) => (
                      <tr
                        key={`${edge.txn_id}-${edge.row}`}
                        className="border-b border-white/5 transition hover:bg-white/[0.025]"
                      >
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-[10px] text-white/45">
                          {edge.timestamp}
                        </td>

                        <td className="px-5 py-3">
                          <div className="font-mono text-[10px] text-white/70">
                            {edge.txn_id}
                          </div>

                          <div className="mt-1 max-w-[300px] truncate text-[9px] text-white/25">
                            {edge.narration}
                          </div>
                        </td>

                        <td className="px-5 py-3 font-mono text-[9px] text-white/45">
                          <span>{edge.source}</span>
                          <span className="mx-2 text-cyan-400/50">
                            →
                          </span>
                          <span>{edge.target}</span>
                        </td>

                        <td className="px-5 py-3 font-mono text-xs text-white">
                          {money(edge.amount)}
                        </td>

                        <td className="px-5 py-3">
                          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 font-mono text-[9px] text-white/45">
                            {edge.mode}
                          </span>
                        </td>

                        <td className="px-5 py-3">
                          <span
                            className={`rounded-md border px-2 py-1 font-mono text-[9px] ${layerStyle(
                              `L${edge.hop}`
                            )}`}
                          >
                            H{edge.hop}
                          </span>
                        </td>

                        <td className="px-5 py-3 font-mono text-[9px] text-white/35">
                          {edge.device}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* TIMELINE */}
            <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.025] p-5">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-cyan-400/60">
                    Temporal Reconstruction
                  </p>

                  <h2 className="mt-1 text-sm font-medium">
                    Investigation timeline
                  </h2>
                </div>

                <div className="font-mono text-[9px] text-white/30">
                  {data.summary.first_transfer} →{" "}
                  {data.summary.last_transfer}
                </div>
              </div>

              <div className="mt-6">
                <div className="relative h-2 rounded-full bg-white/10">
                  <div className="absolute left-0 top-0 h-2 w-full rounded-full bg-cyan-400/30" />

                  {data.edges.map((edge, index) => (
                    <div
                      key={edge.txn_id}
                      className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#080d15] bg-cyan-400"
                      style={{
                        left: `${
                          data.edges.length === 1
                            ? 0
                            : (index / (data.edges.length - 1)) * 100
                        }%`,
                      }}
                      title={`${edge.timestamp} — ${money(edge.amount)}`}
                    />
                  ))}
                </div>

                <div className="mt-4 flex justify-between font-mono text-[8px] text-white/25">
                  <span>{data.summary.first_transfer}</span>
                  <span>{data.summary.last_transfer}</span>
                </div>
              </div>
            </section>

            {/* FREEZE ACTION */}
            <section className="mt-6 overflow-hidden rounded-2xl border border-red-400/15 bg-red-400/[0.025]">
              <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-400/20 bg-red-400/5">
                    <Lock
                      size={17}
                      className="text-red-400"
                    />
                  </div>

                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-red-300/70">
                      Enforcement Action
                    </p>

                    <h3 className="mt-1 text-sm font-medium">
                      Bank freeze requisition candidates
                    </h3>

                    <p className="mt-1 text-xs text-white/35">
                      {data.freeze_list.length} accounts identified with{" "}
                      {money(data.summary.total_to_freeze)} currently held.
                    </p>
                  </div>
                </div>

                <button
                  onClick={exportTrace}
                  className="flex items-center justify-center gap-2 rounded-xl border border-red-400/20 bg-red-400/5 px-5 py-3 font-mono text-[10px] text-red-300 transition hover:bg-red-400/10"
                >
                  <Download size={14} />
                  EXPORT EVIDENCE
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}