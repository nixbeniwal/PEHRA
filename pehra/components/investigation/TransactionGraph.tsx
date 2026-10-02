"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  Wallet,
  CircleAlert,
} from "lucide-react";

const API = "http://127.0.0.1:8000";

type NodeType = "victim" | "l1" | "l2" | "l3";

type GraphNode = {
  id: string;
  type: NodeType;
  label: string;
  x: number;
  y: number;
  risk: number;
  balance: string;
};

type GraphEdge = {
  from: string;
  to: string;
  amount: string;
  time: string;
};

function roleType(role: string): NodeType {
  const r = String(role || "").toUpperCase();

  if (r === "L1" || r.includes("COLLECT")) return "l1";
  if (r === "L2" || r.includes("DISTRIBUT")) return "l2";
  if (r === "L3" || r.includes("TERMINAL")) return "l3";

  return "victim";
}

const colors: Record<NodeType, string> = {
  victim: "#0891b2",
  l1: "#f59e0b",
  l2: "#06b6d4",
  l3: "#ef4444",
};

const labels: Record<NodeType, string> = {
  victim: "VICTIM",
  l1: "L1 COLLECTOR",
  l2: "L2 DISTRIBUTOR",
  l3: "L3 TERMINAL",
};

function money(value: any) {
  const n = Number(value || 0);

  if (!n) return "₹0";

  if (n >= 100000) {
    return `₹${(n / 100000).toFixed(2)}L`;
  }

  if (n >= 1000) {
    return `₹${(n / 1000).toFixed(1)}K`;
  }

  return `₹${n.toFixed(0)}`;
}

function getAccount(obj: any) {
  return (
    obj.account ||
    obj.account_id ||
    obj.node_id ||
    obj.id ||
    obj.sender_account ||
    obj.receiver_account ||
    ""
  );
}

function getRole(obj: any) {
  return obj.role || obj.layer || obj.type || "victim";
}

export default function TransactionGraph({
  account = "SBIN10000294",
}: {
  account?: string;
}) {
  const [selected, setSelected] = useState(account);
  const [zoom, setZoom] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadTrace() {
      setLoading(true);
      setError("");

      try {
        const res = await fetch(
          `${API}/trace/${encodeURIComponent(account)}`
        );

        if (!res.ok) {
          throw new Error("Trace request failed");
        }

        const json = await res.json();

        if (!cancelled) {
          setData(json);
          setSelected(account);
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load live transaction graph.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadTrace();

    return () => {
      cancelled = true;
    };
  }, [account]);

  const rawNodes = useMemo(() => {
    const candidates =
      data?.nodes ||
      data?.accounts ||
      data?.account_nodes ||
      data?.trace?.nodes ||
      data?.trace?.accounts ||
      [];

    return Array.isArray(candidates) ? candidates : [];
  }, [data]);

  const rawEdges = useMemo(() => {
    const candidates =
      data?.edges ||
      data?.transactions ||
      data?.trace?.edges ||
      data?.trace?.transactions ||
      [];

    return Array.isArray(candidates) ? candidates : [];
  }, [data]);

  const nodes: GraphNode[] = useMemo(() => {
    const victim: GraphNode = {
      id: account,
      type: "victim",
      label: account,
      x: 10,
      y: 50,
      risk: 0,
      balance: money(data?.siphoned || data?.total_amount),
    };

    const parsed = rawNodes
      .map((item: any) => {
        const id = getAccount(item);

        if (!id || id === account) return null;

        return {
          id,
          type: roleType(getRole(item)),
          label: id,
          x: 0,
          y: 0,
          risk: Number(
            item.risk ||
              item.risk_score ||
              item.mule_risk ||
              item.mule_risk_index ||
              0
          ),
          balance: money(
            item.balance ||
              item.amount ||
              item.held ||
              item.total ||
              0
          ),
        } as GraphNode;
      })
      .filter(Boolean) as GraphNode[];

    const groups: Record<NodeType, GraphNode[]> = {
      victim: [],
      l1: [],
      l2: [],
      l3: [],
    };

    parsed.forEach((node) => {
      groups[node.type].push(node);
    });

    const positions: Record<NodeType, number> = {
      victim: 10,
      l1: 32,
      l2: 57,
      l3: 83,
    };

    (["l1", "l2", "l3"] as NodeType[]).forEach((type) => {
      const group = groups[type];

      group.forEach((node, index) => {
        const spacing = 72 / Math.max(group.length, 1);

        node.x = positions[type];
        node.y = 14 + spacing * (index + 0.5);
      });
    });

    return [victim, ...parsed];
  }, [rawNodes, account, data]);

  const edges: GraphEdge[] = useMemo(() => {
    return rawEdges
      .map((item: any) => {
        const from =
          item.from ||
          item.source ||
          item.sender ||
          item.sender_account;

        const to =
          item.to ||
          item.target ||
          item.receiver ||
          item.receiver_account;

        if (!from || !to) return null;

        return {
          from,
          to,
          amount: money(item.amount),
          time:
            item.timestamp ||
            item.time ||
            item.minutes ||
            "",
        };
      })
      .filter(Boolean) as GraphEdge[];
  }, [rawEdges]);

  const selectedNode =
    nodes.find((node) => node.id === selected) || nodes[0];

  const getNode = (id: string) =>
    nodes.find((node) => node.id === id);

  const reset = () => {
    setSelected(account);
    setZoom(1);
  };

  if (loading) {
    return (
      <div className="flex h-full min-h-[520px] items-center justify-center bg-[#f8fafc]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-cyan-500" />

          <p className="mt-4 text-sm font-bold text-slate-500">
            Building transaction graph...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full min-h-[520px] items-center justify-center bg-[#f8fafc]">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <CircleAlert className="mx-auto text-red-500" />

          <p className="mt-3 text-sm font-bold text-red-700">
            {error}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[520px] overflow-hidden bg-[#f8fafc]">

      {/* BACKGROUND GRID */}

      <div
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            "linear-gradient(#e2e8f0 1px, transparent 1px), linear-gradient(90deg, #e2e8f0 1px, transparent 1px)",
          backgroundSize: "38px 38px",
        }}
      />

      {/* HEADER */}

      <div className="absolute left-5 top-5 z-20 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">

        <div className="flex items-center gap-2">
          <Shield size={17} className="text-cyan-600" />

          <span className="text-xs font-black text-slate-800">
            LIVE MONEY TRAIL
          </span>

          <span className="h-2 w-2 rounded-full bg-emerald-500" />
        </div>

        <p className="mt-1 font-mono text-[11px] text-slate-400">
          {account}
        </p>
      </div>

      {/* GRAPH CONTROLS */}

      <div className="absolute right-5 top-5 z-20 flex gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">

        <button
          onClick={() =>
            setZoom((z) => Math.min(1.5, z + 0.1))
          }
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
        >
          <Plus size={17} />
        </button>

        <button
          onClick={() =>
            setZoom((z) => Math.max(0.7, z - 0.1))
          }
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
        >
          <Minus size={17} />
        </button>

        <button
          onClick={reset}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
        >
          <RotateCcw size={17} />
        </button>

        <button
          onClick={() => setZoom(1.2)}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
        >
          <Maximize2 size={17} />
        </button>

      </div>

      {/* GRAPH */}

      <div
        className="absolute inset-0 origin-center transition-transform duration-300"
        style={{
          transform: `scale(${zoom})`,
        }}
      >

        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >

          {edges.map((edge, index) => {
            const source = getNode(edge.from);
            const target = getNode(edge.to);

            if (!source || !target) return null;

            return (
              <g key={`${edge.from}-${edge.to}-${index}`}>

                <line
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={colors[target.type]}
                  strokeOpacity="0.18"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />

                <line
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={colors[target.type]}
                  strokeOpacity="0.65"
                  strokeWidth="0.7"
                  strokeDasharray="5 5"
                  vectorEffect="non-scaling-stroke"
                />

                <circle
                  r="0.8"
                  fill={colors[target.type]}
                >
                  <animateMotion
                    dur={`${2.2 + index * 0.2}s`}
                    repeatCount="indefinite"
                    path={`M ${source.x} ${source.y} L ${target.x} ${target.y}`}
                  />
                </circle>

                <text
                  x={(source.x + target.x) / 2}
                  y={(source.y + target.y) / 2 - 2}
                  fill="#475569"
                  fontSize="2"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {edge.amount}
                </text>

              </g>
            );
          })}

        </svg>

        {/* NODES */}

        {nodes.map((node) => {
          const active = selected === node.id;

          return (
            <button
              key={node.id}
              onClick={() => setSelected(node.id)}
              className="absolute -translate-x-1/2 -translate-y-1/2 text-left"
              style={{
                left: `${node.x}%`,
                top: `${node.y}%`,
              }}
            >

              <div
                className={`relative flex h-[64px] w-[64px] items-center justify-center rounded-full border-[3px] bg-white shadow-md transition ${
                  active
                    ? "scale-110 shadow-lg"
                    : "hover:scale-105"
                }`}
                style={{
                  borderColor: colors[node.type],
                }}
              >

                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full"
                  style={{
                    background: `${colors[node.type]}15`,
                    color: colors[node.type],
                  }}
                >
                  {node.type === "l3" ? (
                    <Wallet size={19} />
                  ) : (
                    <Shield size={19} />
                  )}
                </div>

              </div>

              {/* NODE LABEL */}

              <div
                className={`absolute left-1/2 top-[72px] -translate-x-1/2 whitespace-nowrap rounded-lg border bg-white px-3 py-2 shadow-sm ${
                  active
                    ? "border-cyan-300"
                    : "border-slate-200"
                }`}
              >

                <div
                  className="text-[9px] font-black tracking-wide"
                  style={{
                    color: colors[node.type],
                  }}
                >
                  {labels[node.type]}
                </div>

                <div className="mt-0.5 font-mono text-[11px] font-bold text-slate-800">
                  {node.label.length > 18
                    ? `${node.label.slice(0, 7)}...${node.label.slice(-5)}`
                    : node.label}
                </div>

                <div className="mt-1 text-[10px] font-bold text-slate-500">
                  {node.balance}

                  {node.risk > 0 && (
                    <span className="ml-2 text-red-500">
                      Risk {node.risk}
                    </span>
                  )}
                </div>

              </div>

            </button>
          );
        })}

      </div>

      {/* SELECTED ACCOUNT PANEL */}

      {selectedNode && (
        <div className="absolute bottom-5 left-5 z-20 w-[280px] rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">

          <div className="flex items-start justify-between">

            <div>
              <p
                className="text-[10px] font-black"
                style={{
                  color: colors[selectedNode.type],
                }}
              >
                {labels[selectedNode.type]}
              </p>

              <p className="mt-1 font-mono text-sm font-black text-slate-900">
                {selectedNode.label}
              </p>
            </div>

            {selectedNode.risk > 0 && (
              <div className="rounded-lg bg-red-50 px-2 py-1 text-[10px] font-black text-red-600">
                RISK {selectedNode.risk}
              </div>
            )}

          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-[9px] font-black uppercase text-slate-400">
                Balance
              </p>

              <p className="mt-1 text-sm font-black text-slate-800">
                {selectedNode.balance}
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-[9px] font-black uppercase text-slate-400">
                Layer
              </p>

              <p className="mt-1 text-sm font-black text-slate-800">
                {selectedNode.type === "victim"
                  ? "SOURCE"
                  : selectedNode.type.toUpperCase()}
              </p>
            </div>

          </div>

        </div>
      )}

      {/* LEGEND */}

      <div className="absolute bottom-5 right-5 z-20 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">

        <div className="flex gap-4">

          {(
            [
              ["victim", "Victim"],
              ["l1", "L1"],
              ["l2", "L2"],
              ["l3", "L3"],
            ] as [NodeType, string][]
          ).map(([type, label]) => (
            <div
              key={type}
              className="flex items-center gap-1.5"
            >

              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  background: colors[type],
                }}
              />

              <span className="text-[10px] font-bold text-slate-500">
                {label}
              </span>

            </div>
          ))}

        </div>

      </div>

    </div>
  );
}