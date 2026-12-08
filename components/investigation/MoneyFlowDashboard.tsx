"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE || "https://pehra.onrender.com";

type Victim = {
  acc: string;
  total_amount: number;
};

type NodeData = {
  account: string;
  bank?: string;
  hop: number;
  layer: string;
  risk?: number;
  received?: number;
  held?: number;
};

type EdgeData = {
  source: string;
  target: string;
  traced_amount?: number;
};

type TraceResponse = {
  victim: string;
  summary: {
    total_siphoned: number;
    first_transfer: string;
    last_transfer: string;
    accounts_in_trail: number;
    transactions: number;
    total_to_freeze: number;
  };
  layers: Record<
    string,
    {
      accounts: number;
      received: number;
    }
  >;
  nodes: NodeData[];
  edges: EdgeData[];
  freeze_list?: NodeData[];
};

function money(value: number | undefined | null) {
  const n = Number(value || 0);

  if (n >= 10000000) {
    return `₹${(n / 10000000).toFixed(2)} Cr`;
  }

  if (n >= 100000) {
    return `₹${(n / 100000).toFixed(2)} L`;
  }

  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function layerColor(layer: string) {
  switch (layer.toUpperCase()) {
    case "VICTIM":
      return "#2563eb";
    case "L1":
      return "#eab308";
    case "L2":
      return "#f97316";
    case "L3":
      return "#dc2626";
    default:
      return "#64748b";
  }
}

export default function MoneyFlowDashboard() {
  const [victims, setVictims] = useState<Victim[]>([]);
  const [victim, setVictim] = useState("");
  const [trace, setTrace] = useState<TraceResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadVictims();
  }, []);

  async function loadVictims() {
    try {
      const res = await fetch(`${API}/victims?limit=500`);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();

      setVictims(data.rows || []);

      if (data.rows?.length) {
        setVictim(data.rows[0].acc);
        loadTrace(data.rows[0].acc);
      }
    } catch (err) {
      console.error(err);
      setError("Could not load victim accounts.");
    }
  }

  async function loadTrace(account: string) {
    if (!account) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch(
        `${API}/trace/${encodeURIComponent(account)}?hops=4`
      );

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      setTrace(data);
    } catch (err) {
      console.error(err);
      setTrace(null);
      setError("Trace failed. Check backend/tunnel.");
    } finally {
      setLoading(false);
    }
  }

  function handleVictimChange(value: string) {
    setVictim(value);
    loadTrace(value);
  }

  return (
    <section className="mt-10 space-y-5">

      {/* HEADER */}
      <div>
        <div className="text-[10px] font-black uppercase tracking-[0.25em] text-cyan-400">
          Investigation Module
        </div>

        <h2 className="mt-2 text-2xl font-black text-slate-900">
          Money Flow Investigation
        </h2>

        <p className="mt-1 text-xs text-slate-500">
          Trace victim funds across L1, L2 and L3 accounts.
        </p>
      </div>

      {/* VICTIM SELECTOR */}
      <div className="rounded-2xl border border-slate-800 bg-[#080c13] p-5">

        <div className="flex flex-wrap items-center gap-4">

          <div>
            <div className="text-[9px] font-black uppercase tracking-widest text-slate-600">
              Victim Account
            </div>

            <select
              value={victim}
              onChange={(e) => handleVictimChange(e.target.value)}
              className="mt-2 min-w-[320px] rounded-lg border border-slate-700 bg-[#0b111b] px-3 py-2 text-sm font-mono text-white outline-none"
            >
              {victims.map((v) => (
                <option key={v.acc} value={v.acc}>
                  {v.acc} — {money(v.total_amount)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-4 text-[10px] font-bold uppercase tracking-wider text-slate-500">

            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-blue-500" />
              Victim
            </span>

            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-yellow-500" />
              L1
            </span>

            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-orange-500" />
              L2
            </span>

            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-red-500" />
              L3 / Cash-out
            </span>

          </div>

        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-900/50 bg-red-950/20 p-3 text-xs text-red-400">
            {error}
          </div>
        )}

      </div>

      {/* LOADING */}
      {loading && (
        <div className="rounded-2xl border border-slate-800 bg-[#080c13] p-10 text-center text-xs font-bold uppercase tracking-widest text-slate-500">
          Tracing financial network...
        </div>
      )}

      {trace && !loading && (
        <>
          {/* GRAPH */}
          <div className="rounded-2xl border border-slate-800 bg-[#080c13] p-5">

            <div className="mb-4 flex items-center justify-between">

              <div>
                <div className="text-[9px] font-black uppercase tracking-widest text-slate-600">
                  Transaction Network
                </div>

                <div className="mt-1 font-mono text-sm font-black text-white">
                  {trace.victim}
                </div>
              </div>

              <div className="text-right">
                <div className="text-[9px] font-bold uppercase tracking-widest text-slate-600">
                  Max hops
                </div>

                <div className="font-mono text-lg font-black text-cyan-400">
                  4
                </div>
              </div>

            </div>

            <FlowGraph
              nodes={trace.nodes}
              edges={trace.edges}
            />

            <div className="mt-3 text-[10px] text-slate-600">
              Clickable investigation graph • Arrow thickness represents
              traced transaction value.
            </div>

          </div>

          {/* SUMMARY + FREEZE */}
          <div className="grid gap-5 lg:grid-cols-2">

            <div className="rounded-2xl border border-slate-800 bg-[#080c13] p-5">

              <h3 className="text-sm font-black text-white">
                Case Summary
              </h3>

              <div className="mt-4 grid grid-cols-2 gap-3">

                <Stat
                  label="Siphoned"
                  value={money(trace.summary.total_siphoned)}
                />

                <Stat
                  label="Accounts"
                  value={String(trace.summary.accounts_in_trail)}
                />

                <Stat
                  label="Transactions"
                  value={String(trace.summary.transactions)}
                />

                <Stat
                  label="Freeze"
                  value={money(trace.summary.total_to_freeze)}
                />

                <Stat
                  label="First Transfer"
                  value={trace.summary.first_transfer}
                />

                <Stat
                  label="Last Transfer"
                  value={trace.summary.last_transfer}
                />

              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">

                {["L1", "L2", "L3"].map((layer) => (
                  <div
                    key={layer}
                    className="rounded-xl border border-slate-800 bg-[#0b111b] p-3"
                  >
                    <div
                      className="text-xs font-black"
                      style={{
                        color: layerColor(layer),
                      }}
                    >
                      {layer}
                    </div>

                    <div className="mt-1 font-mono text-lg font-black text-white">
                      {trace.layers?.[layer]?.accounts || 0}
                    </div>

                    <div className="text-[9px] uppercase tracking-widest text-slate-600">
                      Accounts
                    </div>
                  </div>
                ))}

              </div>

            </div>

            {/* FREEZE */}
            <div className="rounded-2xl border border-slate-800 bg-[#080c13] p-5">

              <div className="flex items-center justify-between">

                <h3 className="text-sm font-black text-white">
                  Freeze List
                </h3>

                <span className="text-[9px] font-bold uppercase tracking-widest text-red-400">
                  Most money first
                </span>

              </div>

              <div className="mt-4 max-h-[360px] overflow-auto">

                <table className="w-full text-left text-xs">

                  <thead className="sticky top-0 bg-[#080c13]">
                    <tr className="border-b border-slate-800 text-[9px] uppercase tracking-widest text-slate-600">
                      <th className="px-2 py-3">Account</th>
                      <th className="px-2 py-3">Layer</th>
                      <th className="px-2 py-3 text-right">Held</th>
                    </tr>
                  </thead>

                  <tbody>

                    {(trace.freeze_list || []).map((node) => (
                      <tr
                        key={node.account}
                        className="border-b border-slate-800/60"
                      >

                        <td className="px-2 py-3 font-mono font-bold text-slate-300">
                          {node.account}
                        </td>

                        <td className="px-2 py-3">
                          <span
                            className="rounded-full px-2 py-1 text-[9px] font-black"
                            style={{
                              color: layerColor(node.layer),
                              backgroundColor: `${layerColor(node.layer)}15`,
                            }}
                          >
                            {node.layer}
                          </span>
                        </td>

                        <td className="px-2 py-3 text-right font-mono font-bold text-white">
                          {money(node.held)}
                        </td>

                      </tr>
                    ))}

                  </tbody>

                </table>

              </div>

            </div>

          </div>
        </>
      )}

    </section>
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
    <div className="rounded-xl bg-[#0b111b] p-3">
      <div className="text-[9px] font-bold uppercase tracking-widest text-slate-600">
        {label}
      </div>

      <div className="mt-1 break-words font-mono text-sm font-black text-slate-200">
        {value}
      </div>
    </div>
  );
}

function FlowGraph({
  nodes,
  edges,
}: {
  nodes: NodeData[];
  edges: EdgeData[];
}) {
  const NW = 170;
  const NH = 62;
  const COLW = 250;
  const GAP = 18;
  const PAD = 35;

  const columns: Record<number, NodeData[]> = {};

  nodes.forEach((node) => {
    if (!columns[node.hop]) {
      columns[node.hop] = [];
    }

    columns[node.hop].push(node);
  });

  const hops = Object.keys(columns)
    .map(Number)
    .sort((a, b) => a - b);

  const maxRows = Math.max(
    ...hops.map((hop) => columns[hop].length),
    1
  );

  const width = PAD * 2 + (Math.max(...hops, 0) + 1) * COLW;
  const height = Math.max(400, PAD * 2 + maxRows * (NH + GAP));

  const positions: Record<
    string,
    {
      x: number;
      y: number;
    }
  > = {};

  hops.forEach((hop) => {

    const list = columns[hop];

    const total =
      list.length * (NH + GAP) - GAP;

    const startY =
      Math.max(40, (height - total) / 2);

    list.forEach((node, index) => {

      positions[node.account] = {
        x: PAD + hop * COLW,
        y: startY + index * (NH + GAP),
      };

    });

  });

  const maxAmount = Math.max(
    ...edges.map((edge) => Number(edge.traced_amount || 0)),
    1
  );

  return (
    <div className="overflow-auto rounded-xl border border-slate-900 bg-[#05080d]">

      <svg
        width={width}
        height={height}
        className="min-w-full"
      >

        <defs>

          <marker
            id="pehra-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path
              d="M0,0 L10,5 L0,10 Z"
              fill="#64748b"
            />
          </marker>

        </defs>

        {hops.map((hop) => (
          <text
            key={hop}
            x={PAD + hop * COLW + NW / 2}
            y={22}
            textAnchor="middle"
            fill="#475569"
            fontSize="11"
            fontWeight="700"
          >
            {hop === 0 ? "VICTIM" : `HOP ${hop}`}
          </text>
        ))}

        {edges.map((edge, index) => {

          const source = positions[edge.source];
          const target = positions[edge.target];

          if (!source || !target) return null;

          const x1 = source.x + NW;
          const y1 = source.y + NH / 2;

          const x2 = target.x;
          const y2 = target.y + NH / 2;

          const dx = Math.max(
            40,
            Math.abs(x2 - x1) / 2
          );

          const amount = Number(
            edge.traced_amount || 0
          );

          const widthValue =
            1 + 6 * Math.sqrt(amount / maxAmount);

          return (
            <path
              key={`${edge.source}-${edge.target}-${index}`}
              d={`M${x1},${y1}
                  C${x1 + dx},${y1}
                  ${x2 - dx},${y2}
                  ${x2},${y2}`}
              fill="none"
              stroke="#64748b"
              strokeOpacity="0.65"
              strokeWidth={widthValue}
              markerEnd="url(#pehra-arrow)"
            >
              <title>
                {edge.source} → {edge.target} :{" "}
                {money(amount)}
              </title>
            </path>
          );
        })}

        {nodes.map((node) => {

          const position = positions[node.account];

          if (!position) return null;

          const color = layerColor(node.layer);

          return (
            <g key={node.account}>

              <rect
                x={position.x}
                y={position.y}
                width={NW}
                height={NH}
                rx="10"
                fill="#0b111b"
                stroke={color}
                strokeWidth={node.held ? 3 : 1.5}
              />

              <rect
                x={position.x}
                y={position.y}
                width="6"
                height={NH}
                rx="3"
                fill={color}
              />

              <text
                x={position.x + 14}
                y={position.y + 19}
                fill="#f8fafc"
                fontSize="11"
                fontWeight="700"
              >
                {node.account}
              </text>

              <text
                x={position.x + 14}
                y={position.y + 36}
                fill="#64748b"
                fontSize="10"
              >
                {(node.bank || "").slice(0, 22)}
              </text>

              <text
                x={position.x + 14}
                y={position.y + 52}
                fill="#94a3b8"
                fontSize="9"
              >
                Held {money(node.held)}
              </text>

              <title>
                {node.account} | Risk {node.risk ?? 0}
              </title>

            </g>
          );
        })}

      </svg>

    </div>
  );
}
