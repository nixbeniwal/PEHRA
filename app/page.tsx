"use client";

import { useEffect, useMemo, useState } from "react";

const API = "http://127.0.0.1:8000";

type NodeData = {
  account: string;
  bank?: string;
  ifsc?: string;
  hop: number;
  layer: string;
  layer_by_hop?: string;
  risk?: number;
  role?: string;
  received?: number;
  forwarded?: number;
  held?: number;
  first_seen?: string | null;
  reasons?: string;
};

type EdgeData = {
  txn_id?: string;
  source: string;
  target: string;
  amount: number;
  traced_amount?: number;
  timestamp: string;
  mode?: string;
  narration?: string;
  source_ifsc?: string;
  target_ifsc?: string;
  ip?: string;
  device?: string;
  hop?: number;
};

type TraceData = {
  ok?: boolean;
  victim: string;
  max_hops?: number;
  summary: {
    total_siphoned: number;
    first_transfer: string;
    last_transfer: string;
    accounts_in_trail: number;
    transactions: number;
    total_to_freeze: number;
    layer_mismatch?: number;
  };
  layers: {
    L1?: { accounts: number; received: number };
    L2?: { accounts: number; received: number };
    L3?: { accounts: number; received: number };
  };
  nodes: NodeData[];
  edges: EdgeData[];
  freeze_list?: NodeData[];
};

const money = (n = 0) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(n));

const num = (n = 0) =>
  new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(Number(n));

const shortMoney = (n = 0) => {
  if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
};

function layerColor(layer: string) {
  if (layer === "VICTIM") return "#2563eb";
  if (layer === "L1") return "#d97706";
  if (layer === "L2") return "#dc2626";
  if (layer === "L3") return "#7c3aed";
  return "#64748b";
}

function riskColor(risk = 0) {
  if (risk >= 80) return "#dc2626";
  if (risk >= 60) return "#ea580c";
  if (risk >= 40) return "#d97706";
  return "#16a34a";
}

function formatTime(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function Home() {
  const [account, setAccount] = useState("SBIN10000294");
  const [query, setQuery] = useState("SBIN10000294");
  const [data, setData] = useState<TraceData | null>(null);
  const [selected, setSelected] = useState<NodeData | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<EdgeData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeLayer, setActiveLayer] = useState("ALL");
  const [timelineIndex, setTimelineIndex] = useState(9999);

  async function loadTrace(acc = account) {
    const clean = acc.trim();

    if (!clean) return;

    setLoading(true);
    setError("");
    setSelected(null);
    setSelectedEdge(null);

    try {
      const res = await fetch(
        `${API}/trace/${encodeURIComponent(clean)}?hops=4`
      );

      if (!res.ok) {
        throw new Error(`Backend returned ${res.status}`);
      }

      const json = await res.json();

      if (!json || !json.nodes) {
        throw new Error("Invalid trace response");
      }

      setData(json);
      setAccount(clean);
      setQuery(clean);
    } catch (err) {
      console.error(err);
      setData(null);
      setError(
        "Unable to load investigation. Make sure the PEHRA backend is running on port 8000."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTrace("SBIN10000294");
  }, []);

  const visibleNodes = useMemo(() => {
    if (!data) return [];
    if (activeLayer === "ALL") return data.nodes;
    return data.nodes.filter((n) => n.layer === activeLayer);
  }, [data, activeLayer]);

  const visibleAccounts = useMemo(
    () => new Set(visibleNodes.map((n) => n.account)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(() => {
    if (!data) return [];
    return data.edges.filter(
      (e) =>
        visibleAccounts.has(e.source) &&
        visibleAccounts.has(e.target)
    );
  }, [data, visibleAccounts]);

  const maxTimeline = data?.edges?.length ?? 0;

  const timelineEdges = useMemo(() => {
    if (!data) return [];
    if (timelineIndex >= data.edges.length) return data.edges;
    return data.edges.slice(0, timelineIndex + 1);
  }, [data, timelineIndex]);

  const graph = useMemo(() => {
    if (!data) return null;

    const columns: Record<string, NodeData[]> = {
      VICTIM: data.nodes.filter((n) => n.layer === "VICTIM"),
      L1: data.nodes.filter((n) => n.layer === "L1"),
      L2: data.nodes.filter((n) => n.layer === "L2"),
      L3: data.nodes.filter((n) => n.layer === "L3"),
    };

    const positions = new Map<
      string,
      { x: number; y: number }
    >();

    const xs: Record<string, number> = {
      VICTIM: 100,
      L1: 330,
      L2: 600,
      L3: 880,
    };

    Object.entries(columns).forEach(([layer, nodes]) => {
      const spacing =
        nodes.length <= 1
          ? 0
          : Math.min(100, 420 / Math.max(nodes.length - 1, 1));

      const center = 300;

      nodes.forEach((node, index) => {
        const totalHeight = spacing * (nodes.length - 1);
        const y = center - totalHeight / 2 + index * spacing;

        positions.set(node.account, {
          x: xs[layer],
          y,
        });
      });
    });

    return positions;
  }, [data]);

  const activeTimelineEdge =
    timelineEdges.length > 0
      ? timelineEdges[timelineEdges.length - 1]
      : null;

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f3f6f9",
        color: "#14202b",
        fontFamily:
          "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* TOP BAR */}
      <header
        style={{
          height: 72,
          background: "#ffffff",
          borderBottom: "1px solid #dce3e8",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 28px",
          position: "sticky",
          top: 0,
          zIndex: 20,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 11,
              background: "#0f766e",
              color: "white",
              display: "grid",
              placeItems: "center",
              fontWeight: 900,
              fontSize: 17,
              boxShadow: "0 6px 18px rgba(15,118,110,.18)",
            }}
          >
            P
          </div>

          <div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 850,
                letterSpacing: "-.02em",
              }}
            >
              PEHRA
            </div>

            <div
              style={{
                fontSize: 10,
                color: "#718096",
                letterSpacing: ".16em",
                fontWeight: 700,
              }}
            >
              DIGITAL FORENSICS COMMAND CENTER
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            fontSize: 12,
            fontWeight: 700,
            color: "#475569",
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              background: "#16a34a",
              borderRadius: "50%",
              boxShadow: "0 0 0 4px #dcfce7",
            }}
          />
          LOCAL ANALYSIS ENGINE ONLINE
        </div>
      </header>

      <div
        style={{
          maxWidth: 1500,
          margin: "0 auto",
          padding: "24px 28px 60px",
        }}
      >
        {/* SEARCH */}
        <section
          style={{
            background: "#ffffff",
            border: "1px solid #dce3e8",
            borderRadius: 18,
            padding: 18,
            display: "flex",
            alignItems: "center",
            gap: 14,
            boxShadow: "0 5px 20px rgba(15,23,42,.04)",
            marginBottom: 20,
          }}
        >
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 800,
                color: "#0f766e",
                letterSpacing: ".12em",
                marginBottom: 7,
              }}
            >
              VICTIM / ACCOUNT TRACE
            </div>

            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") loadTrace(query);
              }}
              placeholder="Enter victim account number..."
              style={{
                width: "100%",
                border: "none",
                outline: "none",
                fontSize: 19,
                fontWeight: 750,
                color: "#17212b",
                background: "transparent",
              }}
            />
          </div>

          <button
            onClick={() => loadTrace(query)}
            disabled={loading}
            style={{
              border: "none",
              background: "#0f766e",
              color: "#fff",
              borderRadius: 11,
              padding: "13px 22px",
              fontWeight: 800,
              cursor: "pointer",
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? "TRACING..." : "TRACE MONEY →"}
          </button>
        </section>

        {error && (
          <div
            style={{
              background: "#fff1f2",
              border: "1px solid #fecdd3",
              color: "#be123c",
              borderRadius: 12,
              padding: 14,
              marginBottom: 20,
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            ⚠ {error}
          </div>
        )}

        {data && (
          <>
            {/* CASE HEADER */}
            <section
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                marginBottom: 20,
              }}
            >
              <div>
                <div
                  style={{
                    color: "#64748b",
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: ".12em",
                  }}
                >
                  ACTIVE INVESTIGATION
                </div>

                <h1
                  style={{
                    margin: "5px 0 4px",
                    fontSize: 28,
                    letterSpacing: "-.03em",
                  }}
                >
                  {data.victim}
                </h1>

                <div
                  style={{
                    fontSize: 12,
                    color: "#64748b",
                  }}
                >
                  {data.summary.first_transfer} →{" "}
                  {data.summary.last_transfer}
                </div>
              </div>

              <div
                style={{
                  background: "#ecfdf5",
                  color: "#047857",
                  border: "1px solid #a7f3d0",
                  borderRadius: 999,
                  padding: "8px 13px",
                  fontSize: 11,
                  fontWeight: 900,
                }}
              >
                ● CASE TRACE VERIFIED
              </div>
            </section>

            {/* KPI ROW */}
            <section
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(5, minmax(0, 1fr))",
                gap: 12,
                marginBottom: 20,
              }}
            >
              <KPI
                label="TOTAL SIPHONED"
                value={money(data.summary.total_siphoned)}
                accent="#dc2626"
              />

              <KPI
                label="ACCOUNTS IN TRAIL"
                value={String(data.summary.accounts_in_trail)}
                accent="#2563eb"
              />

              <KPI
                label="TRANSACTIONS"
                value={String(data.summary.transactions)}
                accent="#7c3aed"
              />

              <KPI
                label="L1 / L2 / L3"
                value={`${data.layers.L1?.accounts ?? 0} / ${
                  data.layers.L2?.accounts ?? 0
                } / ${data.layers.L3?.accounts ?? 0}`}
                accent="#d97706"
              />

              <KPI
                label="TOTAL TO FREEZE"
                value={money(data.summary.total_to_freeze)}
                accent="#0f766e"
              />
            </section>

            {/* GRAPH + SELECTED NODE */}
            <section
              style={{
                background: "#ffffff",
                border: "1px solid #dce3e8",
                borderRadius: 18,
                overflow: "hidden",
                boxShadow: "0 5px 20px rgba(15,23,42,.04)",
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  padding: "17px 20px",
                  borderBottom: "1px solid #e6ebef",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 900,
                      color: "#0f766e",
                      letterSpacing: ".13em",
                    }}
                  >
                    MONEY TRAIL INTELLIGENCE
                  </div>
                  <div
                    style={{
                      marginTop: 4,
                      fontSize: 16,
                      fontWeight: 800,
                    }}
                  >
                    4-Hop Transaction Graph
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 7,
                    flexWrap: "wrap",
                  }}
                >
                  {["ALL", "L1", "L2", "L3"].map((layer) => (
                    <button
                      key={layer}
                      onClick={() => setActiveLayer(layer)}
                      style={{
                        border:
                          activeLayer === layer
                            ? "1px solid #0f766e"
                            : "1px solid #d7dfe5",
                        background:
                          activeLayer === layer
                            ? "#ecfdf5"
                            : "#fff",
                        color:
                          activeLayer === layer
                            ? "#0f766e"
                            : "#64748b",
                        borderRadius: 8,
                        padding: "6px 10px",
                        fontSize: 10,
                        fontWeight: 850,
                        cursor: "pointer",
                      }}
                    >
                      {layer}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    selected || selectedEdge
                      ? "minmax(0, 1fr) 310px"
                      : "1fr",
                  minHeight: 650,
                }}
              >
                {/* SVG GRAPH */}
                <div
                  style={{
                    position: "relative",
                    background:
                      "radial-gradient(circle at 50% 50%, #ffffff 0%, #f7fafc 70%)",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      top: 18,
                      left: 20,
                      zIndex: 2,
                      fontSize: 10,
                      color: "#64748b",
                      fontWeight: 800,
                    }}
                  >
                    LIVE NETWORK TOPOLOGY · {visibleNodes.length} NODES ·{" "}
                    {visibleEdges.length} EDGES
                  </div>

                  <svg
                    viewBox="0 0 980 600"
                    width="100%"
                    height="650"
                    style={{ display: "block" }}
                  >
                    <defs>
                      <pattern
                        id="grid"
                        width="28"
                        height="28"
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d="M 28 0 L 0 0 0 28"
                          fill="none"
                          stroke="#e8edf1"
                          strokeWidth="1"
                        />
                      </pattern>

                      <filter id="shadow">
                        <feDropShadow
                          dx="0"
                          dy="3"
                          stdDeviation="4"
                          floodOpacity=".12"
                        />
                      </filter>

                      <marker
                        id="arrow"
                        markerWidth="7"
                        markerHeight="7"
                        refX="6"
                        refY="3.5"
                        orient="auto"
                      >
                        <path
                          d="M0,0 L7,3.5 L0,7 z"
                          fill="#94a3b8"
                        />
                      </marker>
                    </defs>

                    <rect
                      x="0"
                      y="0"
                      width="980"
                      height="600"
                      fill="url(#grid)"
                    />

                    {/* layer labels */}
                    {[
                      ["VICTIM", 100],
                      ["L1 COLLECTOR", 330],
                      ["L2 DISTRIBUTOR", 600],
                      ["L3 TERMINAL", 880],
                    ].map(([label, x]) => (
                      <text
                        key={String(label)}
                        x={Number(x)}
                        y="52"
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="800"
                        fill="#64748b"
                        letterSpacing="1.4"
                      >
                        {label}
                      </text>
                    ))}

                    {/* EDGES */}
                    {visibleEdges.map((edge, index) => {
                      const a = graph?.get(edge.source);
                      const b = graph?.get(edge.target);

                      if (!a || !b) return null;

                      return (
                        <g
                          key={`${edge.txn_id}-${index}`}
                          onClick={() => setSelectedEdge(edge)}
                          style={{ cursor: "pointer" }}
                        >
                          <line
                            x1={a.x}
                            y1={a.y}
                            x2={b.x}
                            y2={b.y}
                            stroke="#a8b4bf"
                            strokeWidth={
                              selectedEdge?.txn_id === edge.txn_id
                                ? 4
                                : 2
                            }
                            opacity={
                              selectedEdge?.txn_id === edge.txn_id
                                ? 1
                                : 0.65
                            }
                            markerEnd="url(#arrow)"
                          />

                          <text
                            x={(a.x + b.x) / 2}
                            y={(a.y + b.y) / 2 - 7}
                            textAnchor="middle"
                            fontSize="8"
                            fontWeight="700"
                            fill="#64748b"
                          >
                            {shortMoney(edge.amount)}
                          </text>
                        </g>
                      );
                    })}

                    {/* NODES */}
                    {visibleNodes.map((node) => {
                      const p = graph?.get(node.account);
                      if (!p) return null;

                      const selectedNode =
                        selected?.account === node.account;

                      return (
                        <g
                          key={node.account}
                          onClick={() => {
                            setSelected(node);
                            setSelectedEdge(null);
                          }}
                          style={{ cursor: "pointer" }}
                        >
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r={selectedNode ? 28 : 23}
                            fill="#ffffff"
                            stroke={layerColor(node.layer)}
                            strokeWidth={
                              selectedNode ? 5 : 3
                            }
                            filter="url(#shadow)"
                          />

                          <circle
                            cx={p.x}
                            cy={p.y}
                            r="8"
                            fill={layerColor(node.layer)}
                          />

                          <text
                            x={p.x}
                            y={p.y + 43}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="800"
                            fill="#17212b"
                          >
                            {node.account}
                          </text>

                          <text
                            x={p.x}
                            y={p.y + 57}
                            textAnchor="middle"
                            fontSize="8"
                            fontWeight="700"
                            fill={riskColor(node.risk)}
                          >
                            {node.layer} · RISK{" "}
                            {num(node.risk ?? 0)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* DETAILS */}
                {(selected || selectedEdge) && (
                  <aside
                    style={{
                      borderLeft: "1px solid #e1e7eb",
                      background: "#fbfcfd",
                      padding: 20,
                    }}
                  >
                    <button
                      onClick={() => {
                        setSelected(null);
                        setSelectedEdge(null);
                      }}
                      style={{
                        float: "right",
                        border: "none",
                        background: "transparent",
                        color: "#94a3b8",
                        cursor: "pointer",
                        fontSize: 18,
                      }}
                    >
                      ×
                    </button>

                    {selected && (
                      <>
                        <div
                          style={{
                            fontSize: 10,
                            color: layerColor(selected.layer),
                            fontWeight: 900,
                            letterSpacing: ".12em",
                          }}
                        >
                          {selected.layer} NODE
                        </div>

                        <h3
                          style={{
                            fontSize: 19,
                            margin: "8px 0",
                            wordBreak: "break-all",
                          }}
                        >
                          {selected.account}
                        </h3>

                        <div
                          style={{
                            background: "#fff",
                            border: "1px solid #e0e7ec",
                            borderRadius: 12,
                            padding: 13,
                            marginBottom: 12,
                          }}
                        >
                          <Detail
                            label="Bank"
                            value={selected.bank || "—"}
                          />
                          <Detail
                            label="IFSC"
                            value={selected.ifsc || "—"}
                          />
                          <Detail
                            label="Risk"
                            value={`${num(
                              selected.risk ?? 0
                            )}/100`}
                            valueColor={riskColor(
                              selected.risk
                            )}
                          />
                          <Detail
                            label="Received"
                            value={money(
                              selected.received ?? 0
                            )}
                          />
                          <Detail
                            label="Forwarded"
                            value={money(
                              selected.forwarded ?? 0
                            )}
                          />
                          <Detail
                            label="Held"
                            value={money(
                              selected.held ?? 0
                            )}
                          />
                          <Detail
                            label="First seen"
                            value={formatTime(
                              selected.first_seen
                            )}
                          />
                        </div>

                        <div
                          style={{
                            fontSize: 10,
                            fontWeight: 900,
                            color: "#64748b",
                            letterSpacing: ".1em",
                            marginBottom: 7,
                          }}
                        >
                          DETECTION REASONS
                        </div>

                        <div
                          style={{
                            fontSize: 12,
                            lineHeight: 1.65,
                            color: "#475569",
                          }}
                        >
                          {selected.reasons ||
                            "No additional reasons available."}
                        </div>
                      </>
                    )}

                    {selectedEdge && (
                      <>
                        <div
                          style={{
                            fontSize: 10,
                            color: "#0f766e",
                            fontWeight: 900,
                            letterSpacing: ".12em",
                          }}
                        >
                          TRANSACTION
                        </div>

                        <h3
                          style={{
                            fontSize: 16,
                            margin: "8px 0 15px",
                            wordBreak: "break-all",
                          }}
                        >
                          {selectedEdge.txn_id}
                        </h3>

                        <Detail
                          label="Amount"
                          value={money(
                            selectedEdge.amount
                          )}
                          valueColor="#dc2626"
                        />

                        <Detail
                          label="Timestamp"
                          value={selectedEdge.timestamp}
                        />

                        <Detail
                          label="Payment mode"
                          value={
                            selectedEdge.mode || "—"
                          }
                        />

                        <Detail
                          label="Source"
                          value={selectedEdge.source}
                        />

                        <Detail
                          label="Target"
                          value={selectedEdge.target}
                        />

                        <Detail
                          label="IP"
                          value={selectedEdge.ip || "—"}
                        />

                        <Detail
                          label="Device"
                          value={
                            selectedEdge.device || "—"
                          }
                        />

                        <div
                          style={{
                            marginTop: 15,
                            padding: 12,
                            background: "#f8fafc",
                            borderRadius: 10,
                            fontSize: 11,
                            color: "#475569",
                            lineHeight: 1.5,
                          }}
                        >
                          <b>Narration</b>
                          <br />
                          {selectedEdge.narration || "—"}
                        </div>
                      </>
                    )}
                  </aside>
                )}
              </div>

              {/* LEGEND */}
              <div
                style={{
                  borderTop: "1px solid #e5eaee",
                  padding: "12px 20px",
                  display: "flex",
                  gap: 20,
                  fontSize: 10,
                  fontWeight: 800,
                  color: "#64748b",
                }}
              >
                {[
                  ["VICTIM", "#2563eb"],
                  ["L1 COLLECTOR", "#d97706"],
                  ["L2 DISTRIBUTOR", "#dc2626"],
                  ["L3 TERMINAL", "#7c3aed"],
                ].map(([label, color]) => (
                  <div
                    key={label}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: "50%",
                        background: color,
                      }}
                    />
                    {label}
                  </div>
                ))}
              </div>
            </section>

            {/* TIMELINE */}
            <section
              style={{
                background: "#fff",
                border: "1px solid #dce3e8",
                borderRadius: 18,
                padding: 20,
                marginBottom: 20,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 15,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      fontWeight: 900,
                      color: "#0f766e",
                      letterSpacing: ".12em",
                    }}
                  >
                    TRANSACTION PROPAGATION
                  </div>

                  <div
                    style={{
                      fontSize: 16,
                      fontWeight: 800,
                      marginTop: 4,
                    }}
                  >
                    Temporal Investigation
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: "#475569",
                  }}
                >
                  {timelineEdges.length} /{" "}
                  {data.edges.length} transactions
                </div>
              </div>

              <input
                type="range"
                min="0"
                max={Math.max(maxTimeline - 1, 0)}
                value={
                  Math.min(
                    timelineIndex,
                    Math.max(maxTimeline - 1, 0)
                  )
                }
                onChange={(e) =>
                  setTimelineIndex(Number(e.target.value))
                }
                style={{
                  width: "100%",
                  accentColor: "#0f766e",
                }}
              />

              {activeTimelineEdge && (
                <div
                  style={{
                    marginTop: 15,
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(4, 1fr)",
                    gap: 10,
                  }}
                >
                  <TimelineStat
                    label="TIME"
                    value={formatTime(
                      activeTimelineEdge.timestamp
                    )}
                  />
                  <TimelineStat
                    label="FROM"
                    value={activeTimelineEdge.source}
                  />
                  <TimelineStat
                    label="TO"
                    value={activeTimelineEdge.target}
                  />
                  <TimelineStat
                    label="AMOUNT"
                    value={money(
                      activeTimelineEdge.amount
                    )}
                  />
                </div>
              )}
            </section>

            {/* LOWER GRID */}
            <section
              style={{
                display: "grid",
                gridTemplateColumns:
                  "1.1fr .9fr",
                gap: 20,
                marginBottom: 20,
              }}
            >
              {/* RISK */}
              <div
                style={{
                  background: "#fff",
                  border: "1px solid #dce3e8",
                  borderRadius: 18,
                  padding: 20,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 900,
                    color: "#0f766e",
                    letterSpacing: ".12em",
                  }}
                >
                  RISK INTELLIGENCE
                </div>

                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    margin: "5px 0 18px",
                  }}
                >
                  Layer-wise Threat Profile
                </div>

                {["L1", "L2", "L3"].map((layer) => {
                  const nodes = data.nodes.filter(
                    (n) => n.layer === layer
                  );

                  const avg =
                    nodes.length > 0
                      ? nodes.reduce(
                          (a, b) =>
                            a + Number(b.risk || 0),
                          0
                        ) / nodes.length
                      : 0;

                  return (
                    <div
                      key={layer}
                      style={{ marginBottom: 17 }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 11,
                          fontWeight: 800,
                          marginBottom: 7,
                        }}
                      >
                        <span>{layer} THREAT LEVEL</span>
                        <span
                          style={{
                            color: riskColor(avg),
                          }}
                        >
                          {avg.toFixed(1)}/100
                        </span>
                      </div>

                      <div
                        style={{
                          height: 8,
                          background: "#edf1f4",
                          borderRadius: 99,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(
                              avg,
                              100
                            )}%`,
                            height: "100%",
                            background: riskColor(avg),
                            borderRadius: 99,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}

                <div
                  style={{
                    marginTop: 18,
                    padding: 13,
                    background: "#f8fafc",
                    borderRadius: 11,
                    fontSize: 12,
                    color: "#475569",
                    lineHeight: 1.6,
                  }}
                >
                  <b>Detection signals</b>
                  <br />
                  High-velocity pass-through · fan-out
                  dispersion · internal settlement ·
                  cash-out indicators · foreign IP ·
                  script/emulator devices
                </div>
              </div>

              {/* EVIDENCE */}
              <div
                style={{
                  background: "#fff",
                  border: "1px solid #dce3e8",
                  borderRadius: 18,
                  padding: 20,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 900,
                    color: "#0f766e",
                    letterSpacing: ".12em",
                  }}
                >
                  CASE EVIDENCE
                </div>

                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 800,
                    margin: "5px 0 15px",
                  }}
                >
                  Investigation Summary
                </div>

                <Evidence
                  label="Siphoned amount"
                  value={money(
                    data.summary.total_siphoned
                  )}
                />
                <Evidence
                  label="Trail accounts"
                  value={String(
                    data.summary.accounts_in_trail
                  )}
                />
                <Evidence
                  label="Transactions"
                  value={String(
                    data.summary.transactions
                  )}
                />
                <Evidence
                  label="First transfer"
                  value={data.summary.first_transfer}
                />
                <Evidence
                  label="Last transfer"
                  value={data.summary.last_transfer}
                />
                <Evidence
                  label="Amount to freeze"
                  value={money(
                    data.summary.total_to_freeze
                  )}
                />
              </div>
            </section>

            {/* FREEZE */}
            <section
              style={{
                background: "#fff",
                border: "1px solid #fecaca",
                borderRadius: 18,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  padding: "17px 20px",
                  background: "#fff7f7",
                  borderBottom: "1px solid #fee2e2",
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    fontWeight: 900,
                    color: "#dc2626",
                    letterSpacing: ".12em",
                  }}
                >
                  RECOMMENDED FREEZE ACTION
                </div>

                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 850,
                    marginTop: 4,
                  }}
                >
                  Accounts requiring immediate bank hold
                </div>
              </div>

              <div
                style={{
                  overflowX: "auto",
                }}
              >
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 12,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: "#fafafa",
                        color: "#64748b",
                        textAlign: "left",
                      }}
                    >
                      <Th>ACCOUNT</Th>
                      <Th>BANK</Th>
                      <Th>IFSC</Th>
                      <Th>LAYER</Th>
                      <Th>RISK</Th>
                      <Th>HELD</Th>
                    </tr>
                  </thead>

                  <tbody>
                    {(data.freeze_list || [])
                      .slice(0, 12)
                      .map((item) => (
                        <tr
                          key={item.account}
                          style={{
                            borderTop:
                              "1px solid #edf0f2",
                          }}
                        >
                          <Td bold>{item.account}</Td>
                          <Td>{item.bank || "—"}</Td>
                          <Td>{item.ifsc || "—"}</Td>
                          <Td>
                            <span
                              style={{
                                color: layerColor(
                                  item.layer
                                ),
                                fontWeight: 850,
                              }}
                            >
                              {item.layer}
                            </span>
                          </Td>
                          <Td>
                            <span
                              style={{
                                color: riskColor(
                                  item.risk
                                ),
                                fontWeight: 900,
                              }}
                            >
                              {num(item.risk)}
                            </span>
                          </Td>
                          <Td bold>
                            {money(item.held)}
                          </Td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {!data && !loading && !error && (
          <div
            style={{
              background: "#fff",
              border: "1px solid #dce3e8",
              borderRadius: 18,
              padding: 70,
              textAlign: "center",
              color: "#64748b",
            }}
          >
            Enter a victim account to begin investigation.
          </div>
        )}

        <footer
          style={{
            textAlign: "center",
            color: "#94a3b8",
            fontSize: 10,
            fontWeight: 700,
            marginTop: 30,
            letterSpacing: ".08em",
          }}
        >
          PEHRA · LOCAL DIGITAL FORENSICS · 4-HOP TRACE ENGINE
        </footer>
      </div>
    </main>
  );
}

function KPI({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div
      style={{
        background: "#fff",
        border: "1px solid #dce3e8",
        borderRadius: 15,
        padding: 16,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: 4,
          background: accent,
        }}
      />

      <div
        style={{
          fontSize: 9,
          fontWeight: 900,
          color: "#64748b",
          letterSpacing: ".1em",
          marginBottom: 8,
        }}
      >
        {label}
      </div>

      <div
        style={{
          fontSize: 21,
          fontWeight: 850,
          letterSpacing: "-.03em",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function Detail({
  label,
  value,
  valueColor,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 10,
        padding: "8px 0",
        borderBottom: "1px solid #eef1f3",
      }}
    >
      <span
        style={{
          color: "#64748b",
          fontSize: 10,
          fontWeight: 700,
        }}
      >
        {label}
      </span>

      <span
        style={{
          fontSize: 10,
          fontWeight: 800,
          color: valueColor || "#263442",
          textAlign: "right",
          maxWidth: "65%",
          wordBreak: "break-word",
        }}
      >
        {value}
      </span>
    </div>
  );
}

function TimelineStat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div
      style={{
        background: "#f8fafc",
        border: "1px solid #e4e9ed",
        borderRadius: 10,
        padding: 11,
      }}
    >
      <div
        style={{
          fontSize: 8,
          color: "#94a3b8",
          fontWeight: 900,
          letterSpacing: ".1em",
          marginBottom: 5,
        }}
      >
        {label}
      </div>

      <div
        style={{
          fontSize: 11,
          fontWeight: 800,
          wordBreak: "break-word",
        }}
      >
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
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 15,
        padding: "10px 0",
        borderBottom: "1px solid #edf0f2",
      }}
    >
      <span
        style={{
          color: "#64748b",
          fontSize: 11,
          fontWeight: 700,
        }}
      >
        {label}
      </span>

      <span
        style={{
          fontSize: 11,
          fontWeight: 850,
          textAlign: "right",
        }}
      >
        {value}
      </span>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th
      style={{
        padding: "11px 14px",
        fontSize: 9,
        fontWeight: 900,
        letterSpacing: ".08em",
      }}
    >
      {children}
    </th>
  );
}

function Td({
  children,
  bold = false,
}: {
  children: React.ReactNode;
  bold?: boolean;
}) {
  return (
    <td
      style={{
        padding: "12px 14px",
        fontWeight: bold ? 800 : 600,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </td>
  );
}
