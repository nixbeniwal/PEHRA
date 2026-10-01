"use client";

import {
  Search,
  Shield,
  LayoutDashboard,
  Network,
  Clock3,
  FileSearch,
  Settings,
  Bell,
  ChevronRight,
  Activity,
  Database,
  GitBranch,
  AlertTriangle,
} from "lucide-react";

import TransactionGraph from "@/components/investigation/TransactionGraph";
import CardTabs from "@/components/ui/card-tabs";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#070a0f] text-slate-100">

      {/* ================= TOP BAR ================= */}

      <header className="fixed left-0 right-0 top-0 z-50 h-[72px] border-b border-white/[0.08] bg-[#070a0f]/95 backdrop-blur-xl">
        <div className="flex h-full items-center justify-between px-6">

          {/* BRAND */}

          <div className="flex items-center gap-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-400/10">
              <Shield className="h-5 w-5 text-cyan-300" />
            </div>

            <div>
              <div className="text-[17px] font-semibold tracking-[0.18em]">
                PEHRA
              </div>

              <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-slate-500">
                Digital Forensics
              </div>
            </div>

          </div>

          {/* SEARCH */}

          <div className="mx-8 flex max-w-xl flex-1">

            <div className="group flex h-10 w-full items-center gap-3 rounded-lg border border-white/[0.1] bg-white/[0.025] px-4 transition focus-within:border-cyan-400/40 focus-within:bg-cyan-400/[0.03]">

              <Search className="h-4 w-4 text-slate-500 group-focus-within:text-cyan-300" />

              <input
                type="text"
                placeholder="Search account, transaction ID, IFSC or victim ID..."
                className="w-full bg-transparent text-sm text-slate-200 outline-none placeholder:text-slate-600"
              />

              <kbd className="hidden rounded border border-white/10 px-2 py-1 font-mono text-[10px] text-slate-500 sm:block">
                ⌘ K
              </kbd>

            </div>

          </div>

          {/* SYSTEM STATUS */}

          <div className="flex items-center gap-5">

            <div className="hidden items-center gap-2 md:flex">

              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.7)]" />

              <span className="font-mono text-[10px] tracking-wider text-emerald-300">
                LOCAL • OFFLINE ENGINE
              </span>

            </div>

            <Bell className="h-4 w-4 text-slate-500" />

            <div className="h-8 w-8 rounded-full border border-white/10 bg-white/5" />

          </div>

        </div>
      </header>


      {/* ================= SIDEBAR ================= */}

      <aside className="fixed bottom-0 left-0 top-[72px] z-40 hidden w-[230px] border-r border-white/[0.08] bg-[#090d14] md:block">

        <div className="flex h-full flex-col px-4 py-6">

          <div className="mb-4 px-3 font-mono text-[9px] uppercase tracking-[0.2em] text-slate-600">
            Investigation
          </div>

          <nav className="space-y-1">

            <NavItem
              icon={<LayoutDashboard size={17} />}
              label="Command Center"
              active
            />

            <NavItem
              icon={<FileSearch size={17} />}
              label="Investigate"
            />

            <NavItem
              icon={<Network size={17} />}
              label="Networks"
            />

            <NavItem
              icon={<Clock3 size={17} />}
              label="Timeline"
            />

            <NavItem
              icon={<Database size={17} />}
              label="Evidence"
            />

          </nav>


          {/* SYSTEM */}

          <div className="mt-auto">

            <div className="mb-3 px-3 font-mono text-[9px] uppercase tracking-[0.2em] text-slate-600">
              System
            </div>

            <NavItem
              icon={<Settings size={17} />}
              label="Settings"
            />


            {/* SYSTEM STATUS */}

            <div className="mt-5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">

              <div className="flex items-center gap-2">

                <Activity
                  size={14}
                  className="text-cyan-400"
                />

                <span className="font-mono text-[10px] text-slate-400">
                  SYSTEM STATUS
                </span>

              </div>

              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">

                <div className="h-full w-[92%] bg-cyan-400" />

              </div>

              <div className="mt-2 flex justify-between font-mono text-[9px] text-slate-600">

                <span>ENGINE</span>

                <span>READY</span>

              </div>

            </div>

          </div>

        </div>

      </aside>


      {/* ================= MAIN CONTENT ================= */}

      <section className="ml-0 min-h-screen pt-[72px] md:ml-[230px]">

        <div className="p-6 lg:p-8">


          {/* PAGE HEADER */}

          <div className="mb-8">

            <div className="mb-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-400">

              <span>PEHRA</span>

              <ChevronRight size={12} />

              <span className="text-slate-600">
                Command Center
              </span>

            </div>

            <h1 className="text-3xl font-semibold tracking-tight">
              Investigation Command Center
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Monitor suspicious financial networks and trace illicit fund flows.
            </p>

          </div>


          {/* ================= STATS ================= */}

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

            <StatCard
              label="Transactions Indexed"
              value="2.0M+"
              icon={<Database size={18} />}
              detail="LOCAL DATASET"
            />

            <StatCard
              label="Active Investigations"
              value="24"
              icon={<FileSearch size={18} />}
              detail="+6 TODAY"
            />

            <StatCard
              label="High Risk Accounts"
              value="137"
              icon={<AlertTriangle size={18} />}
              detail="RISK > 75"
            />

            <StatCard
              label="Networks Detected"
              value="42"
              icon={<GitBranch size={18} />}
              detail="MULTI-HOP"
            />

          </div>


          {/* ================= MAIN PANELS ================= */}

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">


            {/* NETWORK GRAPH */}

            <div className="forensic-panel forensic-glow min-h-[500px] rounded-xl p-6">

              <div className="flex items-center justify-between">

                <div>

                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
                    Network Intelligence
                  </div>

                  <h2 className="mt-2 text-lg font-medium">
                    Suspicious Flow Activity
                  </h2>

                </div>

                <div className="rounded-md border border-cyan-400/20 bg-cyan-400/5 px-3 py-1.5 font-mono text-[9px] text-cyan-300">
                  LIVE ANALYSIS
                </div>

              </div>


              {/* GRAPH */}

              <div className="mt-6 h-[420px] overflow-hidden rounded-lg border border-white/[0.06] bg-[#05080d]">

                <TransactionGraph />

              </div>

            </div>


            {/* RISK INTELLIGENCE */}

            <div className="forensic-panel rounded-xl p-6">

              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
                Risk Intelligence
              </div>

              <h2 className="mt-2 text-lg font-medium">
                Mule Risk Distribution
              </h2>


              <div className="mt-8 space-y-5">

                <RiskBar
                  label="Critical"
                  value="18%"
                  width="18%"
                />

                <RiskBar
                  label="High"
                  value="34%"
                  width="34%"
                />

                <RiskBar
                  label="Medium"
                  value="29%"
                  width="29%"
                />

                <RiskBar
                  label="Low"
                  value="19%"
                  width="19%"
                />

              </div>


              {/* ALERT */}

              <div className="mt-8 rounded-lg border border-amber-400/10 bg-amber-400/[0.03] p-4">

                <div className="flex items-center gap-2 text-amber-300">

                  <AlertTriangle size={15} />

                  <span className="font-mono text-[10px]">
                    ATTENTION REQUIRED
                  </span>

                </div>

                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Multiple high-velocity fund dispersion patterns detected.
                </p>

              </div>


              {/* THREAT SIGNAL */}

              <div className="mt-5 rounded-lg border border-red-500/10 bg-red-500/[0.02] p-4">

                <div className="flex items-center justify-between">

                  <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                    Threat Signal
                  </span>

                  <span className="font-mono text-[10px] text-red-400">
                    ELEVATED
                  </span>

                </div>

                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">

                  <div className="h-full w-[78%] bg-gradient-to-r from-amber-400 to-red-500" />

                </div>

              </div>

            </div>

          </div>


          {/* ================= PEHRA INTELLIGENCE ================= */}

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">


            {/* 21ST CARD */}

            <div className="forensic-panel rounded-xl p-5">

              <div className="mb-4">

                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-400">
                  Intelligence Console
                </div>

                <h2 className="mt-2 text-lg font-medium">
                  Investigation Intelligence
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Operational status, network analytics and investigation controls.
                </p>

              </div>

              <CardTabs />

            </div>


            {/* FORENSIC ENGINE */}

            <div className="forensic-panel rounded-xl p-5">

              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">
                Forensic Engine
              </div>

              <h2 className="mt-2 text-lg font-medium">
                Detection Pipeline
              </h2>


              <div className="mt-6 space-y-4">

                <PipelineItem
                  label="Transaction Ingestion"
                  status="2.0M+ INDEXED"
                  active
                />

                <PipelineItem
                  label="Mule Detection"
                  status="RUNNING"
                  active
                />

                <PipelineItem
                  label="Network Analysis"
                  status="READY"
                  active
                />

                <PipelineItem
                  label="4-Hop Trace Engine"
                  status="< 2 SEC"
                  active
                />

                <PipelineItem
                  label="Evidence Generation"
                  status="READY"
                  active
                />

              </div>

            </div>

          </div>


          {/* ================= BOTTOM ACTIVITY ================= */}

          <div className="mt-6 grid gap-6 lg:grid-cols-3">

            <ActivityCard
              title="Latest Trace"
              account="ACCT •••• 4821"
              status="4 HOP TRACE"
              color="cyan"
            />

            <ActivityCard
              title="Critical Network"
              account="NET • 7 NODES"
              status="HIGH RISK"
              color="red"
            />

            <ActivityCard
              title="Evidence Queue"
              account="12 DOCUMENTS"
              status="READY"
              color="violet"
            />

          </div>

        </div>

      </section>

    </main>
  );
}


/* =========================================================
   NAV ITEM
========================================================= */

function NavItem({
  icon,
  label,
  active = false,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
}) {

  return (

    <button
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
        active
          ? "border border-cyan-400/10 bg-cyan-400/[0.07] text-cyan-300"
          : "text-slate-500 hover:bg-white/[0.03] hover:text-slate-200"
      }`}
    >

      {icon}

      <span>{label}</span>

    </button>

  );
}


/* =========================================================
   STAT CARD
========================================================= */

function StatCard({
  label,
  value,
  icon,
  detail,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  detail: string;
}) {

  return (

    <div className="forensic-panel rounded-xl p-5 transition hover:border-cyan-400/20">

      <div className="flex items-center justify-between">

        <span className="text-xs text-slate-500">
          {label}
        </span>

        <span className="text-slate-600">
          {icon}
        </span>

      </div>

      <div className="mt-4 text-2xl font-semibold tracking-tight">
        {value}
      </div>

      <div className="mt-2 font-mono text-[9px] tracking-wider text-slate-600">
        {detail}
      </div>

    </div>

  );
}


/* =========================================================
   RISK BAR
========================================================= */

function RiskBar({
  label,
  value,
  width,
}: {
  label: string;
  value: string;
  width: string;
}) {

  return (

    <div>

      <div className="mb-2 flex justify-between text-xs">

        <span className="text-slate-400">
          {label}
        </span>

        <span className="font-mono text-slate-600">
          {value}
        </span>

      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">

        <div
          className="h-full rounded-full bg-cyan-400"
          style={{ width }}
        />

      </div>

    </div>

  );
}


/* =========================================================
   ACTIVITY CARD
========================================================= */

function ActivityCard({
  title,
  account,
  status,
  color,
}: {
  title: string;
  account: string;
  status: string;
  color: "cyan" | "red" | "violet";
}) {

  const colorClasses = {

    cyan:
      "border-cyan-400/10 bg-cyan-400/[0.025] text-cyan-300",

    red:
      "border-red-400/10 bg-red-400/[0.025] text-red-300",

    violet:
      "border-violet-400/10 bg-violet-400/[0.025] text-violet-300",

  };

  return (

    <div
      className={`rounded-xl border p-4 ${colorClasses[color]}`}
    >

      <div className="flex items-center justify-between">

        <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-slate-500">
          {title}
        </span>

        <span className="h-2 w-2 animate-pulse rounded-full bg-current" />

      </div>

      <div className="mt-4 flex items-center justify-between">

        <span className="font-mono text-sm text-slate-300">
          {account}
        </span>

        <span className="font-mono text-[9px]">
          {status}
        </span>

      </div>

    </div>

  );
}


/* =========================================================
   FORENSIC PIPELINE
========================================================= */

function PipelineItem({
  label,
  status,
  active = false,
}: {
  label: string;
  status: string;
  active?: boolean;
}) {

  return (

    <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-4 py-3">

      <div className="flex items-center gap-3">

        <span
          className={`h-2 w-2 rounded-full ${
            active
              ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"
              : "bg-slate-600"
          }`}
        />

        <span className="text-xs text-slate-300">
          {label}
        </span>

      </div>

      <span className="font-mono text-[9px] text-cyan-400">
        {status}
      </span>

    </div>

  );
}