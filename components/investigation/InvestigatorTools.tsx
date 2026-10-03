"use client";

import { useState } from "react";

type NodeData = {
  account: string;
  bank?: string;
  ifsc?: string;
  hop: number;
  layer: string;
  risk?: number;
  role?: string;
  received?: number;
  forwarded?: number;
  held?: number;
  reasons?: string;
};

type EdgeData = {
  txn_id?: string;
  source: string;
  target: string;
  amount: number;
  timestamp: string;
  mode?: string;
  narration?: string;
  ip?: string;
  device?: string;
  hop?: number;
};

type TraceData = {
  victim: string;
  summary: {
    total_siphoned: number;
    first_transfer: string;
    last_transfer: string;
    accounts_in_trail: number;
    transactions: number;
    total_to_freeze: number;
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

function generatePDF(data: TraceData) {
  const rows = data.edges
    .map(
      (e) => `
        <tr>
          <td>${e.txn_id || "—"}</td>
          <td>${e.source}</td>
          <td>${e.target}</td>
          <td>${money(e.amount)}</td>
          <td>${e.timestamp}</td>
          <td>${e.mode || "—"}</td>
        </tr>`
    )
    .join("");

  const nodes = data.nodes
    .map(
      (n) => `
        <tr>
          <td>${n.account}</td>
          <td>${n.layer}</td>
          <td>${n.bank || "—"}</td>
          <td>${n.risk ?? "—"}</td>
          <td>${money(n.held || 0)}</td>
          <td>${n.reasons || "—"}</td>
        </tr>`
    )
    .join("");

  const html = `
<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>PEHRA Case Report - ${data.victim}</title>
<style>
body{font-family:Arial,sans-serif;color:#172033;padding:36px;line-height:1.45}
h1{margin-bottom:4px;color:#123b6d}
h2{margin-top:28px;color:#123b6d;border-bottom:2px solid #dbe4ef;padding-bottom:6px}
.meta{color:#64748b;font-size:12px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:20px 0}
.card{border:1px solid #dbe4ef;padding:14px;border-radius:8px}
.label{font-size:10px;text-transform:uppercase;color:#64748b}
.value{font-size:18px;font-weight:bold;margin-top:5px}
table{width:100%;border-collapse:collapse;font-size:10px}
th{background:#123b6d;color:white;text-align:left}
th,td{border:1px solid #d5dce5;padding:7px}
.notice{background:#eef6ff;border-left:4px solid #2563eb;padding:12px}
.footer{margin-top:35px;font-size:10px;color:#64748b}
@media print{body{padding:18px}.no-print{display:none}}
</style>
</head>
<body>
<h1>PEHRA — Digital Financial Crime Investigation Report</h1>
<div class="meta">
Verified investigation record · Generated locally from PEHRA trace data
</div>

<h2>Case Identification</h2>
<div class="notice">
<strong>Victim / Account:</strong> ${data.victim}<br>
<strong>Investigation:</strong> 4-Hop Money Trail
</div>

<div class="grid">
<div class="card"><div class="label">Total Siphoned</div><div class="value">${money(data.summary.total_siphoned)}</div></div>
<div class="card"><div class="label">Accounts in Trail</div><div class="value">${data.summary.accounts_in_trail}</div></div>
<div class="card"><div class="label">Transactions</div><div class="value">${data.summary.transactions}</div></div>
<div class="card"><div class="label">Amount to Freeze</div><div class="value">${money(data.summary.total_to_freeze)}</div></div>
</div>

<h2>Layer Summary</h2>
<table>
<tr><th>Layer</th><th>Accounts</th><th>Received</th></tr>
<tr><td>L1 — Collectors</td><td>${data.layers.L1?.accounts || 0}</td><td>${money(data.layers.L1?.received || 0)}</td></tr>
<tr><td>L2 — Distributors</td><td>${data.layers.L2?.accounts || 0}</td><td>${money(data.layers.L2?.received || 0)}</td></tr>
<tr><td>L3 — Terminal</td><td>${data.layers.L3?.accounts || 0}</td><td>${money(data.layers.L3?.received || 0)}</td></tr>
</table>

<h2>Account Intelligence</h2>
<table>
<tr><th>Account</th><th>Layer</th><th>Bank</th><th>Risk</th><th>Held</th><th>Indicators</th></tr>
${nodes}
</table>

<h2>Transaction Evidence</h2>
<table>
<tr><th>Txn ID</th><th>Source</th><th>Target</th><th>Amount</th><th>Timestamp</th><th>Mode</th></tr>
${rows}
</table>

<h2>Freeze Requisition</h2>
<div class="notice">
<strong>${data.freeze_list?.length || 0}</strong> accounts identified for preservation / freeze action.<br>
<strong>Total amount:</strong> ${money(data.summary.total_to_freeze)}
</div>

<div class="footer">
PEHRA — Offline Digital Financial Crime Investigation System<br>
This report contains facts extracted from the verified transaction trace. AI is not used to invent graph facts.
</div>

<script>
window.onload=function(){setTimeout(function(){window.print()},400)}
</script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=1200,height=900");
  if (!win) {
    alert("Please allow pop-ups to generate the report.");
    return;
  }

  win.document.write(html);
  win.document.close();
}

export default function InvestigatorTools({
  data,
}: {
  data: TraceData | null;
}) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(
    "Ask me about the victim, siphoned amount, layers, risky accounts, transactions, or freeze action."
  );

  function ask() {
    if (!data) {
      setAnswer("Run a case trace first. I can only answer from verified PEHRA trace data.");
      return;
    }

    const q = question.toLowerCase().trim();

    if (!q) return;

    const risky = [...data.nodes]
      .filter((n) => Number(n.risk || 0) >= 50)
      .sort((a, b) => Number(b.risk || 0) - Number(a.risk || 0))
      .slice(0, 5);

    if (q.includes("how much") || q.includes("siphon") || q.includes("amount")) {
      setAnswer(
        `${data.victim} has a traced siphoned amount of ${money(
          data.summary.total_siphoned
        )}. The verified freeze amount is ${money(data.summary.total_to_freeze)}.`
      );
    } else if (q.includes("victim") || q.includes("account")) {
      setAnswer(
        `Victim account: ${data.victim}. The trace contains ${data.summary.accounts_in_trail} accounts across ${data.summary.transactions} transactions.`
      );
    } else if (q.includes("layer") || q.includes("collector") || q.includes("distributor")) {
      setAnswer(
        `Layer structure: L1 has ${data.layers.L1?.accounts || 0} account(s), L2 has ${data.layers.L2?.accounts || 0}, and L3 has ${data.layers.L3?.accounts || 0}.`
      );
    } else if (q.includes("risk") || q.includes("mule") || q.includes("suspect")) {
      setAnswer(
        risky.length
          ? `Highest-risk traced accounts: ${risky
              .map((n) => `${n.account} (${n.risk}/100)`)
              .join(", ")}.`
          : "No account in the current trace has a recorded risk score of 50 or above."
      );
    } else if (q.includes("freeze") || q.includes("bank")) {
      setAnswer(
        `${data.freeze_list?.length || 0} account(s) are in the freeze list, covering ${money(
          data.summary.total_to_freeze
        )}.`
      );
    } else if (q.includes("transaction") || q.includes("transfer")) {
      const first = data.edges[0];
      const last = data.edges[data.edges.length - 1];
      setAnswer(
        `The trace contains ${data.summary.transactions} transactions, from ${first?.timestamp || "—"} through ${last?.timestamp || "—"}.`
      );
    } else {
      setAnswer(
        "I can answer only from verified trace facts. Try: “How much was siphoned?”, “Show risky accounts”, “How many L2 accounts?”, or “How much should be frozen?”"
      );
    }
  }

  return (
    <>
      {data && (
        <button
          onClick={() => generatePDF(data)}
          className="fixed bottom-5 left-5 z-[80] rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-black tracking-wider text-slate-800 shadow-xl hover:bg-slate-50"
        >
          📄 GENERATE CASE PDF
        </button>
      )}

      <div className="fixed bottom-5 right-5 z-[80] w-[340px]">
        {!open ? (
          <button
            onClick={() => setOpen(true)}
            className="w-full rounded-2xl bg-slate-950 px-5 py-4 text-left text-white shadow-2xl ring-1 ring-white/10"
          >
            <div className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-400">
              PEHRA AI
            </div>
            <div className="mt-1 text-sm font-bold">
              Investigator Assistant
            </div>
            <div className="mt-1 text-[11px] text-slate-400">
              Ask about the verified case trace →
            </div>
          </button>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-slate-950 px-4 py-3 text-white">
              <div>
                <div className="text-[9px] font-black tracking-[0.2em] text-cyan-400">
                  PEHRA AI
                </div>
                <div className="text-sm font-bold">Investigator Assistant</div>
              </div>
              <button onClick={() => setOpen(false)} className="text-slate-400">
                ✕
              </button>
            </div>

            <div className="max-h-48 overflow-auto p-4 text-xs leading-5 text-slate-700">
              {answer}
            </div>

            <div className="border-t bg-slate-50 p-3">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") ask();
                }}
                placeholder="Ask about this investigation..."
                className="pehra-ai-input w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none placeholder:text-slate-400 focus:border-cyan-500"
                style={{
                  color: "#0f172a",
                  WebkitTextFillColor: "#0f172a",
                  caretColor: "#0f172a",
                }}
              />
              <button
                onClick={ask}
                className="mt-2 w-full rounded-lg bg-slate-900 py-2 text-xs font-bold text-white"
              >
                ASK INVESTIGATOR
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
