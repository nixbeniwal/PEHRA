"use client";

import { useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Database,
  GitBranch,
  Lock,
  Network,
  Shield,
  Users,
} from "lucide-react";

export default function CardTabs() {
  const [localEngine, setLocalEngine] = useState(true);
  const [autoTrace, setAutoTrace] = useState(true);

  return (
    <Card className="mx-auto w-full max-w-2xl overflow-hidden border border-cyan-400/10 bg-[#0b1018] text-slate-100 shadow-2xl shadow-black/40">

      {/* ================= HEADER ================= */}

      <Tabs defaultValue="overview" className="w-full">

        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] bg-white/[0.015] pb-4">

          <div className="flex items-center gap-3">

            <Avatar className="size-10 rounded-lg border border-cyan-400/20 bg-cyan-400/5">
              <AvatarFallback className="rounded-lg bg-cyan-400/10 text-cyan-300">
                <Shield className="size-5" />
              </AvatarFallback>
            </Avatar>

            <div>
              <CardTitle className="text-lg font-semibold tracking-tight text-slate-100">
                Investigation Intelligence
              </CardTitle>

              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-slate-500">
                PEHRA • Forensic Analysis Engine
              </p>
            </div>

          </div>

          <TabsList className="grid h-9 w-full grid-cols-3 rounded-lg border border-white/[0.06] bg-white/[0.03] sm:w-72">

            <TabsTrigger
              value="overview"
              className="rounded-md px-2 text-[11px] text-slate-500 data-[state=active]:bg-cyan-400/10 data-[state=active]:text-cyan-300"
            >
              Overview
            </TabsTrigger>

            <TabsTrigger
              value="analytics"
              className="rounded-md px-2 text-[11px] text-slate-500 data-[state=active]:bg-cyan-400/10 data-[state=active]:text-cyan-300"
            >
              Intelligence
            </TabsTrigger>

            <TabsTrigger
              value="settings"
              className="rounded-md px-2 text-[11px] text-slate-500 data-[state=active]:bg-cyan-400/10 data-[state=active]:text-cyan-300"
            >
              Controls
            </TabsTrigger>

          </TabsList>

        </CardHeader>

        <CardContent className="p-5 sm:p-6">

          {/* ================================================= */}
          {/* OVERVIEW */}
          {/* ================================================= */}

          <TabsContent value="overview" className="mt-0 space-y-5">

            {/* ENGINE STATUS */}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-400/10 bg-emerald-400/[0.025] p-4">

              <div className="flex items-center gap-3">

                <div className="flex size-10 items-center justify-center rounded-lg border border-emerald-400/20 bg-emerald-400/10">
                  <Activity className="size-5 text-emerald-400" />
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-200">
                    Forensics Engine
                  </p>

                  <p className="font-mono text-[10px] text-slate-500">
                    Local analysis pipeline operational
                  </p>
                </div>

              </div>

              <Badge
                variant="outline"
                className="border-emerald-400/30 bg-emerald-400/10 text-emerald-400"
              >
                ENGINE READY
              </Badge>

            </div>

            {/* PIPELINE */}

            <div className="space-y-2">

              <div className="flex justify-between font-mono text-[10px] uppercase tracking-wider">

                <span className="text-slate-500">
                  Detection Pipeline
                </span>

                <span className="text-cyan-400">
                  92%
                </span>

              </div>

              <Progress
                value={92}
                className="h-1.5 bg-white/[0.06]"
              />

            </div>

            {/* STATS */}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

              {/* TRANSACTIONS */}

              <Card className="border-white/[0.06] bg-white/[0.02] shadow-none">

                <CardContent className="p-4">

                  <div className="flex items-center justify-between">

                    <p className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                      Transactions Indexed
                    </p>

                    <Database className="size-4 text-cyan-400" />

                  </div>

                  <div className="mt-3 flex items-baseline gap-2">

                    <span className="text-2xl font-semibold text-slate-100">
                      2.0M+
                    </span>

                    <span className="flex items-center text-[10px] font-medium text-emerald-400">
                      READY
                      <CheckCircle2 className="ml-1 size-3" />
                    </span>

                  </div>

                </CardContent>

              </Card>

              {/* HIGH RISK */}

              <Card className="border-red-400/10 bg-red-400/[0.02] shadow-none">

                <CardContent className="p-4">

                  <div className="flex items-center justify-between">

                    <p className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                      High Risk Accounts
                    </p>

                    <AlertTriangle className="size-4 text-red-400" />

                  </div>

                  <div className="mt-3 flex items-baseline gap-2">

                    <span className="text-2xl font-semibold text-slate-100">
                      137
                    </span>

                    <span className="text-[10px] font-medium text-red-400">
                      RISK &gt; 75
                    </span>

                  </div>

                </CardContent>

              </Card>

            </div>

          </TabsContent>

          {/* ================================================= */}
          {/* INTELLIGENCE */}
          {/* ================================================= */}

          <TabsContent value="analytics" className="mt-0 space-y-5">

            {/* RISK SIGNAL */}

            <Card className="overflow-hidden border-cyan-400/10 bg-cyan-400/[0.025] shadow-none">

              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">

                <div className="flex items-center gap-3">

                  <Avatar className="size-10 rounded-lg">

                    <AvatarFallback className="rounded-lg bg-cyan-400/10 text-cyan-300">
                      <Network className="size-5" />
                    </AvatarFallback>

                  </Avatar>

                  <div>

                    <p className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
                      Detected Networks
                    </p>

                    <h3 className="text-2xl font-bold text-slate-100">
                      42
                    </h3>

                  </div>

                </div>

                <Badge
                  variant="outline"
                  className="border-amber-400/20 bg-amber-400/10 text-amber-300"
                >
                  MULTI-HOP
                </Badge>

              </CardContent>

            </Card>

            {/* INTELLIGENCE LIST */}

            <div className="divide-y divide-white/[0.06]">

              <div className="flex items-center justify-between py-3">

                <div className="flex items-center gap-3">

                  <GitBranch className="size-4 text-violet-400" />

                  <span className="text-sm text-slate-400">
                    4-Hop Trace Engine
                  </span>

                </div>

                <span className="font-mono text-[10px] text-cyan-400">
                  &lt; 2 SEC
                </span>

              </div>

              <div className="flex items-center justify-between py-3">

                <div className="flex items-center gap-3">

                  <Users className="size-4 text-amber-400" />

                  <span className="text-sm text-slate-400">
                    Mule Detection
                  </span>

                </div>

                <span className="font-mono text-[10px] text-amber-400">
                  ACTIVE
                </span>

              </div>

              <div className="flex items-center justify-between py-3">

                <div className="flex items-center gap-3">

                  <AlertTriangle className="size-4 text-red-400" />

                  <span className="text-sm text-slate-400">
                    Critical Threats
                  </span>

                </div>

                <span className="font-mono text-[10px] text-red-400">
                  18%
                </span>

              </div>

            </div>

          </TabsContent>

          {/* ================================================= */}
          {/* CONTROLS */}
          {/* ================================================= */}

          <TabsContent value="settings" className="mt-0 space-y-3">

            <Item
              variant="outline"
              className="rounded-lg border-white/[0.06] bg-white/[0.02] p-4"
            >

              <ItemMedia variant="icon">
                <Database className="size-4 text-cyan-400" />
              </ItemMedia>

              <ItemContent>

                <ItemTitle className="text-sm font-medium text-slate-200">
                  Local Offline Engine
                </ItemTitle>

                <ItemDescription className="text-xs text-slate-500">
                  Process investigation data locally without cloud compute.
                </ItemDescription>

              </ItemContent>

              <ItemActions>

                <Switch
                  checked={localEngine}
                  onCheckedChange={setLocalEngine}
                />

              </ItemActions>

            </Item>

            <Item
              variant="outline"
              className="rounded-lg border-white/[0.06] bg-white/[0.02] p-4"
            >

              <ItemMedia variant="icon">
                <GitBranch className="size-4 text-violet-400" />
              </ItemMedia>

              <ItemContent>

                <ItemTitle className="text-sm font-medium text-slate-200">
                  Automatic 4-Hop Trace
                </ItemTitle>

                <ItemDescription className="text-xs text-slate-500">
                  Automatically expand suspicious account relationships.
                </ItemDescription>

              </ItemContent>

              <ItemActions>

                <Switch
                  checked={autoTrace}
                  onCheckedChange={setAutoTrace}
                />

              </ItemActions>

            </Item>

            <Item
              variant="outline"
              className="rounded-lg border-white/[0.06] bg-white/[0.02] p-4"
            >

              <ItemMedia variant="icon">
                <Bell className="size-4 text-amber-400" />
              </ItemMedia>

              <ItemContent>

                <ItemTitle className="text-sm font-medium text-slate-200">
                  Critical Risk Alerts
                </ItemTitle>

                <ItemDescription className="text-xs text-slate-500">
                  Surface high-risk mule networks for investigation.
                </ItemDescription>

              </ItemContent>

              <ItemActions>

                <Badge className="border border-red-400/20 bg-red-400/10 text-red-400">
                  ACTIVE
                </Badge>

              </ItemActions>

            </Item>

          </TabsContent>

        </CardContent>

        {/* ================= FOOTER ================= */}

        <CardFooter className="flex items-center justify-between border-t border-white/[0.06] bg-white/[0.015]">

          <div className="flex items-center gap-2">

            <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />

            <span className="font-mono text-[9px] uppercase tracking-wider text-slate-500">
              PEHRA ENGINE • LOCAL
            </span>

          </div>

          <Button
            variant="ghost"
            className="text-xs text-slate-400 hover:bg-cyan-400/10 hover:text-cyan-300"
          >
            Open Investigation
            <ArrowUpRight className="ml-1 size-3" />
          </Button>

        </CardFooter>

      </Tabs>

    </Card>
  );
}