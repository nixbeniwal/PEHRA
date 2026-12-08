"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import InvestigatorTools from "@/components/investigation/InvestigatorTools";
import MoneyFlowDashboard from "@/components/investigation/MoneyFlowDashboard";
import FlaggedAccounts from "@/components/investigation/FlaggedAccounts";
import SyndicateDashboard from "@/components/investigation/SyndicateDashboard";
import PortalSidebar from "@/components/PortalSidebar";

const API = process.env.NEXT_PUBLIC_API_BASE || "https://pehra.onrender.com";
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
    L1?: {
      accounts: number;
      received: number;
    };
    L2?: {
      accounts: number;
      received: number;
    };
    L3?: {
      accounts: number;
      received: number;
    };
  };

  nodes: NodeData[];
  edges: EdgeData[];
  freeze_list?: NodeData[];
};

function money(value: number | undefined | null) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function num(value: number | undefined | null) {
  return Number(value || 0).toLocaleString("en-IN");
}

function shortMoney(value: number | undefined | null) {
  const n = Number(value || 0);

  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;

  return money(n);
}

function layerColor(layer?: string) {
  const l = String(layer || "").toUpperCase();

  if (l.includes("L1")) return "#22c55e";
  if (l.includes("L2")) return "#f59e0b";
  if (l.includes("L3")) return "#ef4444";
  if (l.includes("VICTIM")) return "#38bdf8";

  return "#64748b";
}

function riskColor(risk?: number) {
  const r = Number(risk || 0);

  if (r >= 80) return "#ef4444";
  if (r >= 60) return "#f59e0b";
  if (r >= 40) return "#eab308";

  return "#22c55e";
}

function formatTime(value?: string | null) {
  if (!value) return "—";

  const d = new Date(value.replace(" ", "T"));

  if (Number.isNaN(d.getTime())) return value;

  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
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
  const [activeView, setActiveView] = useState("top");

  useEffect(() => {
    const handleNavigation = (event: Event) => {
      const customEvent = event as CustomEvent<string>;
      setActiveView(customEvent.detail || "top");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    window.addEventListener("pehra:navigate", handleNavigation);

    return () => {
      window.removeEventListener("pehra:navigate", handleNavigation);
    };
  }, []);

  const [sosAlerts, setSosAlerts] = useState<any[]>([]);
  const [sosLoading, setSosLoading] = useState(false);
  const previousSosIds = useRef<Set<string>>(new Set());
  const audioContextRef = useRef<AudioContext | null>(null);

  function playSosAlertSound() {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as typeof window & {
          webkitAudioContext?: typeof AudioContext;
        }).webkitAudioContext;

      if (!AudioCtx) return;

      const ctx = audioContextRef.current || new AudioCtx();
      audioContextRef.current = ctx;

      if (ctx.state === "suspended") {
        ctx.resume();
      }

      const now = ctx.currentTime;

      [0, 0.16, 0.32].forEach((offset, index) => {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();

        oscillator.type = "sine";
        oscillator.frequency.value = index === 1 ? 880 : 660;

        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(
          0.18,
          now + offset + 0.02
        );
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          now + offset + 0.12
        );

        oscillator.connect(gain);
        gain.connect(ctx.destination);

        oscillator.start(now + offset);
        oscillator.stop(now + offset + 0.13);
      });
    } catch (err) {
      console.error("SOS sound:", err);
    }
  }
  const [noticeLoading, setNoticeLoading] = useState(false);
  const [noticeFiles, setNoticeFiles] = useState<any[]>([]);
  const [noticeMessage, setNoticeMessage] = useState("");

  async function loadSOS() {
    try {
      setSosLoading(true);
      const res = await fetch(`${API}/sos/alerts?limit=20`);
      if (!res.ok) throw new Error("SOS request failed");
      const json = await res.json();
      const alerts = json.alerts || [];

      const currentIds: Set<string> = new Set<string>(
        alerts.map(
          (alert: any, index: number) =>
            String(
              alert.id ||
              `${alert.timestamp || ""}-${alert.account || alert.source || ""}-${alert.alert_type || alert.type || ""}-${index}`
            )
        )
      );

      const hasNewHighPriorityAlert = alerts.some((alert: any) => {
        const id = String(
          alert.id ||
          `${alert.timestamp || ""}-${alert.account || alert.source || ""}-${alert.alert_type || alert.type || ""}`
        );

        const severity = String(alert.severity || "").toUpperCase();

        return (
          !previousSosIds.current.has(id) &&
          (severity === "HIGH" || severity === "MEDIUM")
        );
      });

      if (previousSosIds.current.size > 0 && hasNewHighPriorityAlert) {
        playSosAlertSound();
      }

      previousSosIds.current = currentIds;
      setSosAlerts(alerts);
    } catch (err) {
      console.error("SOS:", err);
    } finally {
      setSosLoading(false);
    }
  }

  async function generateCaseBundle() {
    if (!account) return;

    try {
      setNoticeLoading(true);
      setNoticeMessage("");

      const res = await fetch(
        `${API}/notices/${encodeURIComponent(account)}`,
        { method: "POST" }
      );

      if (!res.ok) {
        throw new Error(`Notice generation failed: ${res.status}`);
      }

      const json = await res.json();
      setNoticeFiles(json.bundle || json.files || []);
      setNoticeMessage("Complete case bundle generated successfully.");
    } catch (err) {
      console.error(err);
      setNoticeMessage("Unable to generate case bundle.");
    } finally {
      setNoticeLoading(false);
    }
  }

  useEffect(() => {
    loadSOS();
    const timer = setInterval(loadSOS, 10000);
    return () => clearInterval(timer);
  }, []);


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
        "Unable to load investigation. Check that the PEHRA backend and Cloudflare tunnel are running."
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

    let nodes = [...data.nodes];

    if (activeLayer !== "ALL") {
      nodes = nodes.filter(
        (node) =>
          String(node.layer || "").toUpperCase() ===
          activeLayer.toUpperCase()
      );
    }

    return nodes;
  }, [data, activeLayer]);

  const visibleAccounts = useMemo(() => {
    return new Set(visibleNodes.map((node) => node.account));
  }, [visibleNodes]);

  const visibleEdges = useMemo(() => {
    if (!data) return [];

    let edges = [...data.edges];

    if (activeLayer !== "ALL") {
      edges = edges.filter(
        (edge) =>
          visibleAccounts.has(edge.source) &&
          visibleAccounts.has(edge.target)
      );
    }

    if (timelineIndex !== 9999) {
      edges = edges.slice(0, timelineIndex + 1);
    }

    return edges;
  }, [data, activeLayer, visibleAccounts, timelineIndex]);

  const maxTimeline = data?.edges?.length || 0;

  const layerCounts = {
    L1: data?.layers?.L1?.accounts || 0,
    L2: data?.layers?.L2?.accounts || 0,
    L3: data?.layers?.L3?.accounts || 0,
  };

  return (
    <main className="min-h-screen bg-[#f4f6f8] text-slate-900">
      {/* TOP NAV */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="text-3xl font-black tracking-wide text-slate-900">
                  पहरा
                </div>
                <div className="text-2xl leading-none" aria-label="Indian flag">
                  🇮🇳
                </div>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate-500">
                PEHRA · Financial Crime Intelligence System
              </div>
            </div>
          </div>

          <div className="hidden items-center gap-6 md:flex">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              LOCAL INTELLIGENCE ENGINE
            </div>

            <div className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-[10px] font-bold tracking-wider text-slate-400">
              OFFLINE-FIRST
            </div>
          </div>
        </div>
      </header>

      <PortalSidebar />

      <div className="mx-auto max-w-[1600px] px-6 py-7 lg:ml-[255px]">

      {/* GOVERNMENT PORTAL TOOLBAR */}
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="text-sm font-semibold text-slate-900">
            पहरा
          </div>

          <span className="text-slate-300">›</span>

          <div className="text-sm font-medium text-slate-500">
            Investigation Portal
          </div>

          <span className="text-slate-300">›</span>

          <div className="text-sm font-semibold text-slate-700">
            Money Trail Intelligence
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-bold text-emerald-700">
              ENGINE ONLINE
            </span>
          </div>

          <div className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
            OFFLINE-FIRST
          </div>
        </div>
      </div>

        {/* HERO */}
        <section id="top" className="scroll-mt-24 mb-7">
          <div className="mb-2 text-xs font-bold uppercase tracking-[0.3em] text-cyan-400">
            Digital Financial Forensics
          </div>

          <h1 className="text-3xl font-black tracking-tight md:text-5xl">
            <span className="text-orange-500">MONEY</span>
            <span
  className="mx-2 text-white"
  style={{
    textShadow:
      "0 1px 3px rgba(0,0,0,0.9), 1px 0 2px rgba(0,0,0,0.75), -1px 0 2px rgba(0,0,0,0.75)"
  }}
>
  TRAIL
</span>
            <span
              className="text-emerald-600"
              style={{ textShadow: "0 1px 2px rgba(0,0,0,0.18)" }}
            >
              INTELLIGENCE
            </span>
          </h1>

          <p className="mt-3 max-w-3xl text-base leading-7 text-slate-600">
            Trace suspicious fund movement from victim account to mule
            networks, identify collection and distribution layers, and
            generate investigation-ready evidence.
          </p>
        </section>

        {/* SEARCH */}
        
<div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
      Investigation Mode
    </div>
    <div className="mt-1 text-sm font-bold text-slate-900">
      Financial Trail Analysis
    </div>
  </div>

  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
      Intelligence Engine
    </div>
    <div className="mt-1 flex items-center gap-2 text-sm font-bold text-emerald-700">
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
      Operational
    </div>
  </div>

  <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
      Data Processing
    </div>
    <div className="mt-1 text-sm font-bold text-slate-900">
      Local / Offline
    </div>
  </div>
</div>

{activeView === "investigation" && (
<section id="investigation" className="scroll-mt-24 mb-7 rounded-2xl border border-slate-800 bg-[#0a0f17] p-5 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
                CASE / ACCOUNT SEARCH
              </div>

              <div className="mt-1 text-sm text-slate-600">
                Enter victim / suspicious account ID
              </div>
            </div>

            <div className="hidden text-[10px] font-bold uppercase tracking-widest text-slate-600 md:block">
              4-HOP FLOW TRACE
            </div>
          </div>

          <div className="flex flex-col gap-3 md:flex-row">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  loadTrace(query);
                }
              }}
              placeholder="e.g. SBIN10000294"
              className="h-12 flex-1 rounded-xl border border-slate-700 bg-[#05080d] px-4 font-mono text-sm text-slate-900 outline-none transition focus:border-cyan-400"
            />

            <button
              onClick={() => loadTrace(query)}
              disabled={loading}
              className="h-12 rounded-xl bg-cyan-400 px-7 text-sm font-black tracking-wide text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "TRACING..." : "TRACE MONEY FLOW"}
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}
        </section>
)}
        
        {data && (
          <div
            data-pehra-view={activeView}
            className="pehra-view-shell"
          >
          <>
            {activeView === "investigation" && (
              <>
            {/* CORE STATS */}
            <section className="mb-7 grid grid-cols-2 gap-4 lg:grid-cols-5">
              <StatCard
                label="TOTAL SIPHONED"
                value={shortMoney(data.summary.total_siphoned)}
                accent="cyan"
              />

              <StatCard
                label="ACCOUNTS IN TRAIL"
                value={num(data.summary.accounts_in_trail)}
                accent="blue"
              />

              <StatCard
                label="TRANSACTIONS"
                value={num(data.summary.transactions)}
                accent="purple"
              />

              <StatCard
                label="TO FREEZE"
                value={shortMoney(data.summary.total_to_freeze)}
                accent="red"
              />

              <StatCard
                label="MAX HOPS"
                value={num(data.max_hops || 4)}
                accent="amber"
              />
            </section>

            {/* INVESTIGATOR TOOLS */}
            <InvestigatorTools data={data} />

        {/* LIVE FINANCIAL CRIME INTELLIGENCE */}
        <section className="mb-7 grid grid-cols-1 gap-6 xl:grid-cols-2">

          {/* SOS MONITOR */}
          <div className="rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                  <h2 className="text-lg font-black text-slate-900">
                    SOS MONITOR
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Live transaction-level financial crime alerts
                </p>
              </div>

              <button
                onClick={loadSOS}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                {sosLoading ? "REFRESHING..." : "REFRESH"}
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-red-100 bg-red-50 p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-red-500">
                ALERTS RECEIVED
              </div>
              <div className="mt-1 text-3xl font-black text-red-700">
                {sosAlerts.length}
              </div>
            </div>

            <div className="max-h-[310px] space-y-2 overflow-auto">
              {sosAlerts.map((alert: any, index: number) => (
                <div
                  key={alert.id || index}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className={`rounded-full px-2 py-1 text-[9px] font-black ${
                      String(alert.severity).toUpperCase() === "HIGH"
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-700"
                    }`}>
                      {alert.severity || "ALERT"}
                    </span>

                    <span className="text-[10px] font-mono text-slate-400">
                      {alert.alert_type || alert.type || "EVENT"}
                    </span>
                  </div>

                  <div className="mt-2 font-mono text-xs font-bold text-slate-800">
                    {alert.account || alert.source || "—"}
                  </div>

                  <div className="mt-1 text-[11px] text-slate-500">
                    {alert.reason || alert.message || "Suspicious activity detected"}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CASE DOCUMENTS */}
          <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-black text-slate-900">
                CASE DOCUMENTS
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Case diary and bank-wise freeze requisitions
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                CURRENT CASE
              </div>

              <div className="mt-1 font-mono text-lg font-black text-slate-900">
                {account}
              </div>

              <button
                onClick={generateCaseBundle}
                disabled={noticeLoading}
                className="mt-4 w-full rounded-xl bg-blue-700 px-5 py-3 text-sm font-black text-white transition hover:bg-blue-800 disabled:opacity-50"
              >
                {noticeLoading
                  ? "GENERATING CASE BUNDLE..."
                  : "GENERATE COMPLETE CASE BUNDLE"}
              </button>

              {noticeMessage && (
                <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                  {noticeMessage}
                </div>
              )}

              {noticeMessage && account && (
                <a
                  href={`${API}/notices/${encodeURIComponent(account)}/file/${encodeURIComponent(`${account}_notices.zip`)}`}
                  download
                  className="mt-3 flex w-full items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-black text-white transition hover:bg-emerald-700"
                >
                  DOWNLOAD COMPLETE CASE BUNDLE (.ZIP)
                </a>
              )}
            </div>
          </div>
        </section>

        {/* MODULE B — MULE INTELLIGENCE */}
        <section className="mb-7 rounded-2xl border border-purple-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-900">
                MULE INTELLIGENCE
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Behavioural indicators from Module B
              </p>
            </div>

            <div className="rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-[10px] font-black text-purple-700">
              MODULE B
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ["WALLET TRANSFER", "Wallet evidence"],
              ["P2P CRYPTO", "Crypto P2P activity"],
              ["FOREIGN IP", "Foreign IP indicator"],
              ["HEADLESS / SCRIPT", "Web emulator / Linux script"],
            ].map(([title, subtitle]) => (
              <div
                key={title}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-purple-100 text-purple-700">
                  ✓
                </div>
                <div className="text-xs font-black text-slate-900">
                  {title}
                </div>
                <div className="mt-1 text-[10px] leading-4 text-slate-500">
                  {subtitle}
                </div>
              </div>
            ))}
          </div>
        </section>

            {/* LAYER FILTERS */}
            <section className="mb-7 flex flex-wrap gap-3">
              {["ALL", "L1", "L2", "L3"].map((layer) => {
                const active = activeLayer === layer;

                return (
                  <button
                    key={layer}
                    onClick={() => setActiveLayer(layer)}
                    className={`rounded-xl border px-5 py-3 text-xs font-black tracking-widest transition ${
                      active
                        ? "border-cyan-400 bg-cyan-400/10 text-cyan-300"
                        : "border-slate-800 bg-[#0a0f17] text-slate-500 hover:border-slate-600 hover:text-slate-300"
                    }`}
                  >
                    {layer === "ALL"
                      ? "ALL NETWORK"
                      : `${layer} · ${layerCounts[layer as keyof typeof layerCounts]} ACCOUNTS`}
                  </button>
                );
              })}
            </section>

            {/* INVESTIGATION SUMMARY */}
            <section className="mb-7 rounded-2xl border border-slate-800 bg-[#0a0f17] p-6">
              <div className="mb-5 flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-400">
                    Investigation Summary
                  </div>

                  <h2 className="mt-1 text-xl font-black text-slate-900">
                    {data.victim}
                  </h2>
                </div>

                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-300">
                  VERIFIED TRACE DATA
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-4">
                <InfoBox
                  label="FIRST TRANSFER"
                  value={formatTime(data.summary.first_transfer)}
                />

                <InfoBox
                  label="LAST TRANSFER"
                  value={formatTime(data.summary.last_transfer)}
                />

                <InfoBox
                  label="TRACE WINDOW"
                  value={`${num(data.summary.transactions)} transactions`}
                />

                <InfoBox
                  label="LAYER MISMATCH"
                  value={num(data.summary.layer_mismatch || 0)}
                />
              </div>
            </section>

              </>
            )}

            {activeView === "money-flow" && (
              <div id="money-flow" className="scroll-mt-24">
                <MoneyFlowDashboard />
              </div>
            )}

            {activeView === "flagged" && (
              <div id="flagged" className="scroll-mt-24">
                <FlaggedAccounts />
              </div>
            )}

            {activeView === "syndicates" && (
              <div id="syndicates" className="scroll-mt-24">
                <SyndicateDashboard />
              </div>
            )}

            {/* NETWORK GRAPH */}
            {activeView === "network" && (
            <section id="network" className="scroll-mt-24 mb-7 rounded-2xl border border-slate-800 bg-[#0a0f17] p-6">
              <div className="mb-5 flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-400">
                    Network Intelligence
                  </div>

                  <h2 className="mt-1 text-xl font-black text-slate-900">
                    Suspicious Money Flow
                  </h2>
                </div>

                <div className="flex flex-wrap gap-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  <Legend color="#38bdf8" label="Victim" />
                  <Legend color="#22c55e" label="L1 Collector" />
                  <Legend color="#f59e0b" label="L2 Distributor" />
                  <Legend color="#ef4444" label="L3 Terminal" />
                </div>
              </div>

              <div className="relative min-h-[600px] overflow-hidden rounded-2xl border border-slate-800 bg-[#05080d]">
                {/* background grid */}
                <div
                  className="absolute inset-0 opacity-30"
                  style={{
                    backgroundImage:
                      "linear-gradient(rgba(148,163,184,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,.08) 1px, transparent 1px)",
                    backgroundSize: "40px 40px",
                  }}
                />

                <svg
                  viewBox="0 0 1200 600"
                  className="relative z-10 h-full min-h-[600px] w-full"
                >
                  {visibleEdges.map((edge, index) => {
                    const source = visibleNodes.find(
                      (n) => n.account === edge.source
                    );

                    const target = visibleNodes.find(
                      (n) => n.account === edge.target
                    );

                    if (!source || !target) return null;

                    const sourceIndex = visibleNodes.indexOf(source);
                    const targetIndex = visibleNodes.indexOf(target);

                    const sx =
                      120 +
                      ((source.hop + 1) / 5) * 850 +
                      (sourceIndex % 3) * 15;

                    const sy =
                      100 +
                      (sourceIndex % 6) * 80;

                    const tx =
                      120 +
                      ((target.hop + 1) / 5) * 850 +
                      (targetIndex % 3) * 15;

                    const ty =
                      100 +
                      (targetIndex % 6) * 80;

                    return (
                      <g key={`edge-${index}`}>
                        <line
                          x1={sx}
                          y1={sy}
                          x2={tx}
                          y2={ty}
                          stroke="#334155"
                          strokeWidth="2"
                          opacity="0.8"
                        />

                        <text
                          x={(sx + tx) / 2}
                          y={(sy + ty) / 2 - 5}
                          fill="#64748b"
                          fontSize="9"
                          textAnchor="middle"
                        >
                          {shortMoney(edge.amount)}
                        </text>
                      </g>
                    );
                  })}

                  {visibleNodes.map((node, index) => {
                    const x =
                      120 +
                      ((node.hop + 1) / 5) * 850 +
                      (index % 3) * 15;

                    const y = 100 + (index % 6) * 80;

                    const color =
                      node.hop === 0
                        ? "#38bdf8"
                        : layerColor(node.layer);

                    const isSelected =
                      selected?.account === node.account;

                    return (
                      <g
                        key={node.account}
                        className="cursor-pointer"
                        onClick={() => setSelected(node)}
                      >
                        {isSelected && (
                          <circle
                            cx={x}
                            cy={y}
                            r="27"
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth="2"
                            opacity="0.8"
                          />
                        )}

                        <circle
                          cx={x}
                          cy={y}
                          r="19"
                          fill="#07111c"
                          stroke={color}
                          strokeWidth="3"
                        />

                        <circle
                          cx={x}
                          cy={y}
                          r="5"
                          fill={color}
                        />

                        <text
                          x={x}
                          y={y + 34}
                          fill="#cbd5e1"
                          fontSize="10"
                          textAnchor="middle"
                        >
                          {node.account}
                        </text>

                        <text
                          x={x}
                          y={y + 48}
                          fill={color}
                          fontSize="8"
                          fontWeight="bold"
                          textAnchor="middle"
                        >
                          {node.layer || `HOP ${node.hop}`}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* graph info */}
                <div className="absolute bottom-4 left-4 rounded-xl border border-slate-800 bg-[#070b11]/90 px-4 py-3 backdrop-blur">
                  <div className="text-[10px] uppercase tracking-widest text-slate-500">
                    Visible Network
                  </div>

                  <div className="mt-1 font-mono text-sm text-slate-900">
                    {visibleNodes.length} nodes · {visibleEdges.length} edges
                  </div>
                </div>

                {/* selected node */}
                {selected && (
                  <div className="absolute right-4 top-4 w-[320px] rounded-2xl border border-slate-700 bg-[#070b11]/95 p-5 shadow-2xl backdrop-blur-xl">
                    <div className="mb-4 flex items-start justify-between">
                      <div>
                        <div className="text-[10px] uppercase tracking-widest text-slate-500">
                          Selected Account
                        </div>

                        <div className="mt-1 break-all font-mono text-sm font-bold text-slate-900">
                          {selected.account}
                        </div>
                      </div>

                      <button
                        onClick={() => setSelected(null)}
                        className="text-slate-500 hover:text-slate-900"
                      >
                        ×
                      </button>
                    </div>

                    <div className="space-y-3">
                      <DetailRow
                        label="BANK"
                        value={selected.bank || "—"}
                      />

                      <DetailRow
                        label="IFSC"
                        value={selected.ifsc || "—"}
                      />

                      <DetailRow
                        label="LAYER"
                        value={selected.layer || "—"}
                      />

                      <DetailRow
                        label="ROLE"
                        value={selected.role || "—"}
                      />

                      <DetailRow
                        label="RISK"
                        value={
                          selected.risk !== undefined
                            ? `${selected.risk}/100`
                            : "—"
                        }
                        valueClass={
                          selected.risk !== undefined
                            ? ""
                            : undefined
                        }
                      />

                      <DetailRow
                        label="RECEIVED"
                        value={money(selected.received)}
                      />

                      <DetailRow
                        label="FORWARDED"
                        value={money(selected.forwarded)}
                      />

                      <DetailRow
                        label="HELD"
                        value={money(selected.held)}
                      />
                    </div>

                    {selected.reasons && (
                      <div className="mt-4 rounded-xl border border-red-500/20 bg-red-500/5 p-3">
                        <div className="mb-1 text-[9px] font-bold uppercase tracking-widest text-red-400">
                          Risk Indicators
                        </div>

                        <div className="text-xs leading-5 text-slate-300">
                          {selected.reasons}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
            )}

            {/* LAYER ANALYSIS */}
            <section className="mb-7 grid gap-5 lg:grid-cols-3">
              <LayerCard
                layer="L1"
                title="Collectors"
                count={data.layers.L1?.accounts || 0}
                amount={data.layers.L1?.received || 0}
                description="Initial collection accounts receiving funds directly from the victim."
              />

              <LayerCard
                layer="L2"
                title="Distributors"
                count={data.layers.L2?.accounts || 0}
                amount={data.layers.L2?.received || 0}
                description="Intermediate accounts distributing funds across the mule network."
              />

              <LayerCard
                layer="L3"
                title="Terminal"
                count={data.layers.L3?.accounts || 0}
                amount={data.layers.L3?.received || 0}
                description="Downstream accounts associated with terminal movement or cash-out."
              />
            </section>

            {/* TIMELINE */}
            {activeView === "timeline" && (
            <section id="timeline" className="scroll-mt-24 mb-7 rounded-2xl border border-slate-800 bg-[#0a0f17] p-6">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-400">
                    Temporal Investigation
                  </div>

                  <h2 className="mt-1 text-xl font-black text-slate-900">
                    Minute-by-Minute Money Movement
                  </h2>
                </div>

                <div className="hidden rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-400 md:block">
                  {timelineIndex === 9999
                    ? "FULL TIMELINE"
                    : `${timelineIndex + 1} EVENTS`}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#05080d] p-5">
                <input
                  type="range"
                  min="0"
                  max={Math.max(maxTimeline - 1, 0)}
                  value={
                    timelineIndex === 9999
                      ? Math.max(maxTimeline - 1, 0)
                      : timelineIndex
                  }
                  onChange={(e) =>
                    setTimelineIndex(Number(e.target.value))
                  }
                  className="w-full accent-cyan-400"
                />

                <div className="mt-3 flex justify-between text-[10px] uppercase tracking-widest text-slate-600">
                  <span>First Event</span>
                  <span>Latest Event</span>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {visibleEdges.map((edge, index) => (
                  <button
                    key={`${edge.txn_id || index}`}
                    onClick={() => setSelectedEdge(edge)}
                    className="w-full rounded-xl border border-slate-800 bg-[#070b11] p-4 text-left transition hover:border-cyan-400/40"
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div className="flex items-center gap-4">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 font-mono text-xs text-cyan-300">
                          {index + 1}
                        </div>

                        <div>
                          <div className="font-mono text-xs text-slate-300">
                            {edge.source}
                          </div>

                          <div className="my-1 text-[10px] text-slate-600">
                            ↓
                          </div>

                          <div className="font-mono text-xs text-slate-300">
                            {edge.target}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-sm font-bold text-slate-900">
                          {money(edge.amount)}
                        </div>

                        <div className="mt-1 text-[10px] text-slate-500">
                          {formatTime(edge.timestamp)}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {selectedEdge && (
                <div className="mt-5 rounded-2xl border border-cyan-400/20 bg-cyan-400/5 p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="text-xs font-bold uppercase tracking-widest text-cyan-300">
                      Transaction Evidence
                    </div>

                    <button
                      onClick={() => setSelectedEdge(null)}
                      className="text-slate-500 hover:text-slate-900"
                    >
                      ×
                    </button>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <InfoBox
                      label="TRANSACTION"
                      value={selectedEdge.txn_id || "—"}
                    />

                    <InfoBox
                      label="AMOUNT"
                      value={money(selectedEdge.amount)}
                    />

                    <InfoBox
                      label="TIMESTAMP"
                      value={formatTime(selectedEdge.timestamp)}
                    />

                    <InfoBox
                      label="PAYMENT MODE"
                      value={selectedEdge.mode || "—"}
                    />

                    <InfoBox
                      label="SOURCE IP"
                      value={selectedEdge.ip || "—"}
                    />

                    <InfoBox
                      label="DEVICE"
                      value={selectedEdge.device || "—"}
                    />
                  </div>

                  {selectedEdge.narration && (
                    <div className="mt-4 rounded-xl border border-slate-800 bg-[#05080d] p-4">
                      <div className="text-[9px] font-bold uppercase tracking-widest text-slate-600">
                        Narration
                      </div>

                      <div className="mt-1 font-mono text-xs text-slate-300">
                        {selectedEdge.narration}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
            )}

            {/* ACCOUNT TABLE */}
            {activeView === "accounts" && (
            <section id="accounts" className="scroll-mt-24 mb-7 rounded-2xl border border-slate-800 bg-[#0a0f17] p-6">
              <div className="mb-5">
                <div className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-400">
                  Mule Network Analysis
                </div>

                <h2 className="mt-1 text-xl font-black text-slate-900">
                  Account Intelligence
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-widest text-slate-600">
                      <th className="px-4 py-3">Account</th>
                      <th className="px-4 py-3">Layer</th>
                      <th className="px-4 py-3">Bank</th>
                      <th className="px-4 py-3">Risk</th>
                      <th className="px-4 py-3">Received</th>
                      <th className="px-4 py-3">Forwarded</th>
                      <th className="px-4 py-3">Held</th>
                    </tr>
                  </thead>

                  <tbody>
                    {visibleNodes.map((node) => (
                      <tr
                        key={node.account}
                        onClick={() => setSelected(node)}
                        className="cursor-pointer border-b border-slate-900 transition hover:bg-slate-900/60"
                      >
                        <td className="px-4 py-4">
                          <div className="font-mono text-xs font-bold text-slate-900">
                            {node.account}
                          </div>

                          <div className="mt-1 text-[10px] text-slate-600">
                            {node.ifsc || "IFSC unavailable"}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className="rounded-md px-2 py-1 text-[9px] font-black"
                            style={{
                              color: layerColor(node.layer),
                              backgroundColor: `${layerColor(
                                node.layer
                              )}15`,
                            }}
                          >
                            {node.layer || `HOP ${node.hop}`}
                          </span>
                        </td>

                        <td className="px-4 py-4 text-xs text-slate-400">
                          {node.bank || "—"}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-800">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(
                                    Number(node.risk || 0),
                                    100
                                  )}%`,
                                  backgroundColor: riskColor(node.risk),
                                }}
                              />
                            </div>

                            <span
                              className="font-mono text-xs font-bold"
                              style={{
                                color: riskColor(node.risk),
                              }}
                            >
                              {node.risk ?? "—"}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-4 font-mono text-xs text-slate-300">
                          {shortMoney(node.received)}
                        </td>

                        <td className="px-4 py-4 font-mono text-xs text-slate-300">
                          {shortMoney(node.forwarded)}
                        </td>

                        <td className="px-4 py-4 font-mono text-xs text-red-300">
                          {shortMoney(node.held)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            )}

            {/* CASE EVIDENCE */}
            {activeView === "evidence" && (
            <section id="evidence" className="scroll-mt-24 mb-7 rounded-2xl border border-slate-800 bg-[#0a0f17] p-6">
              <div className="mb-5">
                <div className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-400">
                  Case Evidence
                </div>

                <h2 className="mt-1 text-xl font-black text-slate-900">
                  Investigation Record
                </h2>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-[#05080d] p-5">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-600">
                    Victim Account
                  </div>

                  <div className="mt-2 font-mono text-lg font-bold text-cyan-300">
                    {data.victim}
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <InfoBox
                      label="SIPHONED"
                      value={money(data.summary.total_siphoned)}
                    />

                    <InfoBox
                      label="ACCOUNTS"
                      value={num(data.summary.accounts_in_trail)}
                    />

                    <InfoBox
                      label="TRANSACTIONS"
                      value={num(data.summary.transactions)}
                    />

                    <InfoBox
                      label="FREEZE"
                      value={money(data.summary.total_to_freeze)}
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-red-400">
                    Freeze Recommendation
                  </div>

                  <div className="mt-2 text-3xl font-black text-slate-900">
                    {data.freeze_list?.length || 0}
                  </div>

                  <div className="mt-1 text-xs text-slate-400">
                    accounts identified in the verified trace for potential
                    investigation / freeze action.
                  </div>

                  <div className="mt-5 max-h-48 space-y-2 overflow-y-auto">
                    {(data.freeze_list || []).map((node) => (
                      <div
                        key={node.account}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#05080d] px-3 py-2"
                      >
                        <span className="font-mono text-[11px] text-slate-300">
                          {node.account}
                        </span>

                        <span className="text-[9px] font-black uppercase tracking-widest text-red-400">
                          FLAGGED
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
            )}

            {/* FOOTER */}
            <footer className="border-t border-slate-900 py-8 text-center">
              <div className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-700">
                PEHRA · Digital Financial Crime Intelligence
              </div>

              <div className="mt-2 text-[9px] text-slate-800">
                Trace data displayed from verified local investigation
                backend.
              </div>
            </footer>
          </>
          </div>
        )}

        {!data && !loading && !error && (
          <div className="flex min-h-[400px] items-center justify-center rounded-2xl border border-slate-800 bg-[#0a0f17]">
            <div className="text-center">
              <div className="text-4xl">⌕</div>

              <div className="mt-4 text-lg font-bold text-slate-900">
                Ready for Investigation
              </div>

              <div className="mt-2 text-sm text-slate-500">
                Enter an account ID to begin tracing.
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

/* ---------------- COMPONENTS ---------------- */

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  const accentMap: Record<string, string> = {
    cyan: "text-cyan-300 border-cyan-400/20",
    blue: "text-blue-300 border-blue-400/20",
    purple: "text-purple-300 border-purple-400/20",
    red: "text-red-300 border-red-400/20",
    amber: "text-amber-300 border-amber-400/20",
  };

  return (
    <div
      className={`rounded-2xl border bg-[#0a0f17] p-5 ${accentMap[accent] || ""}`}
    >
      <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-600">
        {label}
      </div>

      <div className="mt-2 text-2xl font-black tracking-tight text-white">
        {value}
      </div>
    </div>
  );
}

function InfoBox({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-[#05080d] p-4">
      <div className="text-[9px] font-bold uppercase tracking-widest text-slate-600">
        {label}
      </div>

      <div className="mt-2 break-words font-mono text-xs font-bold text-slate-300">
        {value}
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-800/70 pb-2">
      <span className="text-[9px] font-bold uppercase tracking-widest text-slate-600">
        {label}
      </span>

      <span
        className={`max-w-[190px] break-words text-right font-mono text-xs font-bold text-slate-300 ${
          valueClass || ""
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function Legend({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: color }}
      />

      <span>{label}</span>
    </div>
  );
}

function LayerCard({
  layer,
  title,
  count,
  amount,
  description,
}: {
  layer: string;
  title: string;
  count: number;
  amount: number;
  description: string;
}) {
  const color = layerColor(layer);

  return (
    <div
      className="rounded-2xl border bg-[#0a0f17] p-6"
      style={{
        borderColor: `${color}30`,
      }}
    >
      <div className="flex items-center justify-between">
        <div
          className="rounded-lg px-3 py-2 text-xs font-black"
          style={{
            color,
            backgroundColor: `${color}12`,
          }}
        >
          {layer}
        </div>

        <div
          className="text-2xl font-black"
          style={{
            color,
          }}
        >
          {count}
        </div>
      </div>

      <h3 className="mt-5 text-lg font-black text-white">{title}</h3>

      <p className="mt-2 text-xs leading-5 text-slate-500">
        {description}
      </p>

      <div className="mt-5 border-t border-slate-800 pt-4">
        <div className="text-[9px] font-bold uppercase tracking-widest text-slate-600">
          RECEIVED
        </div>

        <div className="mt-1 font-mono text-sm font-bold text-slate-300">
          {money(amount)}
        </div>
      </div>
    </div>
  );
}
