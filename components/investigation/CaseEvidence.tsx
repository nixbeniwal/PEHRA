"use client";

type CaseData = {
  case_id: string;
  victim: string;
  siphoned: number;
  first_transfer: string;
  last_transfer: string;
  accounts_in_trail: number;
  transactions: number;
  L1: number;
  L2: number;
  L3: number;
  sub_rings: number;
  total_to_freeze: number;
};

type FreezeAccount = {
  account: string;
  bank: string;
  ifsc: string;
  hop: number;
  layer: string;
  amount?: number;
};

type CaseEvidenceProps = {
  caseData: CaseData | null;
  freezeList: FreezeAccount[];
};

export function CaseEvidence({
  caseData,
  freezeList,
}: CaseEvidenceProps) {
  if (!caseData) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-slate-500">
          No case evidence available
        </p>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-6 md:flex-row md:items-center">
        <div>
          <div className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-600">
            Evidence Vault
          </div>

          <h2 className="mt-2 text-xl font-bold text-[#142033]">
            Case Evidence & Freeze Intelligence
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Structured evidence extracted from the verified transaction trail.
          </p>
        </div>

        <div className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-700">
            CASE ID
          </div>

          <div className="mt-1 font-mono text-sm font-bold text-cyan-800">
            {caseData.case_id}
          </div>
        </div>
      </div>

      {/* CASE SUMMARY */}
      <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
        <EvidenceMetric
          label="Victim Account"
          value={caseData.victim}
        />

        <EvidenceMetric
          label="Siphoned Amount"
          value={`₹${caseData.siphoned.toLocaleString("en-IN", {
            maximumFractionDigits: 2,
          })}`}
          danger
        />

        <EvidenceMetric
          label="Transaction Count"
          value={String(caseData.transactions)}
        />

        <EvidenceMetric
          label="Accounts Traced"
          value={String(caseData.accounts_in_trail)}
        />
      </div>

      {/* LAYER BREAKDOWN */}
      <div className="border-t border-slate-200 p-6">
        <div className="mb-4">
          <h3 className="text-base font-bold text-[#142033]">
            Layer-wise Trace
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Detected movement from victim account through collector,
            distributor and terminal layers.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <LayerCard
            layer="L1"
            title="Collector"
            count={caseData.L1}
            description="Initial receiving / collection accounts"
            variant="cyan"
          />

          <LayerCard
            layer="L2"
            title="Distributor"
            count={caseData.L2}
            description="Intermediate fund distribution accounts"
            variant="amber"
          />

          <LayerCard
            layer="L3"
            title="Terminal"
            count={caseData.L3}
            description="Terminal / cash-out destination accounts"
            variant="red"
          />
        </div>
      </div>

      {/* TRANSFER WINDOW */}
      <div className="border-t border-slate-200 p-6">
        <h3 className="text-base font-bold text-[#142033]">
          Transfer Window
        </h3>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <InfoBox
            label="FIRST DETECTED TRANSFER"
            value={caseData.first_transfer}
          />

          <InfoBox
            label="LAST DETECTED TRANSFER"
            value={caseData.last_transfer}
          />
        </div>
      </div>

      {/* FREEZE REQUISITION */}
      <div className="border-t border-slate-200 p-6">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h3 className="text-base font-bold text-[#142033]">
              Bank Freeze Requisition
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Accounts identified for preservation / freeze action.
            </p>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2">
            <span className="font-mono text-[11px] font-bold text-red-700">
              ₹
              {caseData.total_to_freeze.toLocaleString("en-IN", {
                maximumFractionDigits: 2,
              })}{" "}
              TO FREEZE
            </span>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200">
                <TableHead>ACCOUNT</TableHead>
                <TableHead>BANK</TableHead>
                <TableHead>IFSC</TableHead>
                <TableHead>LAYER</TableHead>
                <TableHead>HOP</TableHead>
                <TableHead>AMOUNT</TableHead>
              </tr>
            </thead>

            <tbody>
              {freezeList.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-sm text-slate-400"
                  >
                    No freeze accounts identified.
                  </td>
                </tr>
              ) : (
                freezeList.map((item, index) => (
                  <tr
                    key={`${item.account}-${index}`}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                  >
                    <td className="px-5 py-4 font-mono text-sm font-bold text-slate-700">
                      {item.account}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {item.bank}
                    </td>

                    <td className="px-5 py-4 font-mono text-xs text-slate-500">
                      {item.ifsc}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-md px-2.5 py-1 font-mono text-[10px] font-bold ${
                          item.layer === "L3"
                            ? "bg-red-50 text-red-700"
                            : item.layer === "L2"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-cyan-50 text-cyan-700"
                        }`}
                      >
                        {item.layer}
                      </span>
                    </td>

                    <td className="px-5 py-4 font-mono text-sm text-slate-600">
                      {item.hop}
                    </td>

                    <td className="px-5 py-4 font-mono text-sm font-bold text-red-600">
                      ₹
                      {(item.amount ?? 0).toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VERIFICATION */}
      <div className="border-t border-slate-200 bg-slate-50 p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-600">
              Evidence Integrity
            </div>

            <p className="mt-1 text-sm text-slate-600">
              Account numbers, transaction values and freeze amounts are
              sourced from the local forensic datastore.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />

            <span className="font-mono text-[10px] font-bold text-emerald-700">
              VERIFIED DATA
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* EVIDENCE METRIC */
/* -------------------------------------------------------------------------- */

function EvidenceMetric({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        danger
          ? "border-red-200 bg-red-50"
          : "border-slate-200 bg-slate-50"
      }`}
    >
      <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </div>

      <div
        className={`mt-2 truncate font-mono text-lg font-bold ${
          danger ? "text-red-600" : "text-slate-700"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* LAYER CARD */
/* -------------------------------------------------------------------------- */

function LayerCard({
  layer,
  title,
  count,
  description,
  variant,
}: {
  layer: string;
  title: string;
  count: number;
  description: string;
  variant: "cyan" | "amber" | "red";
}) {
  const styles = {
    cyan: {
      box: "border-cyan-200 bg-cyan-50",
      badge: "bg-cyan-100 text-cyan-700",
      number: "text-cyan-700",
    },
    amber: {
      box: "border-amber-200 bg-amber-50",
      badge: "bg-amber-100 text-amber-700",
      number: "text-amber-700",
    },
    red: {
      box: "border-red-200 bg-red-50",
      badge: "bg-red-100 text-red-700",
      number: "text-red-700",
    },
  };

  const style = styles[variant];

  return (
    <div className={`rounded-xl border p-5 ${style.box}`}>
      <div className="flex items-center justify-between">
        <span
          className={`rounded-md px-2.5 py-1 font-mono text-[10px] font-bold ${style.badge}`}
        >
          {layer}
        </span>

        <span className={`text-2xl font-bold ${style.number}`}>
          {count}
        </span>
      </div>

      <h4 className="mt-4 text-sm font-bold text-slate-700">{title}</h4>

      <p className="mt-1 text-xs leading-5 text-slate-500">
        {description}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* INFO BOX */
/* -------------------------------------------------------------------------- */

function InfoBox({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="font-mono text-[10px] font-bold tracking-wider text-slate-400">
        {label}
      </div>

      <div className="mt-2 font-mono text-sm font-semibold text-slate-700">
        {value}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TABLE HEAD */
/* -------------------------------------------------------------------------- */

function TableHead({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-5 py-3 font-mono text-[10px] font-bold tracking-wider text-slate-400">
      {children}
    </th>
  );
}