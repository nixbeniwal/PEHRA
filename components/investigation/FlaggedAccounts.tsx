"use client";

import { useEffect, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_BASE || "https://pehra.onrender.com";

type Account = {
  acc: string;
  bank?: string;
  role?: string;
  risk?: number;
  pt_hits?: number;
  reasons?: string;
};

export default function FlaggedAccounts() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [minRisk, setMinRisk] = useState(50);

  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);

  const limit = 50;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadAccounts(currentOffset = offset) {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        role,
        q: query.trim(),
        min_risk: String(minRisk),
        limit: String(limit),
        offset: String(currentOffset),
      });

      const res = await fetch(`${API}/flagged?${params}`);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();

      setAccounts(data.rows || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error(err);
      setError("Could not load flagged accounts.");
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAccounts(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, minRisk]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setOffset(0);
      loadAccounts(0);
    }, 300);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function previousPage() {
    const nextOffset = Math.max(0, offset - limit);

    setOffset(nextOffset);
    loadAccounts(nextOffset);
  }

  function nextPage() {
    if (offset + limit >= total) return;

    const nextOffset = offset + limit;

    setOffset(nextOffset);
    loadAccounts(nextOffset);
  }

  const from = total ? offset + 1 : 0;
  const to = Math.min(offset + limit, total);

  return (
    <section className="mt-10 space-y-5">

      {/* HEADER */}
      <div>
        <div className="text-[10px] font-black uppercase tracking-[0.25em] text-red-400">
          Risk Intelligence
        </div>

        <h2 className="mt-2 text-2xl font-black text-white">
          Flagged Accounts
        </h2>

        <p className="mt-1 text-xs text-slate-500">
          Investigate accounts classified by PEHRA&apos;s mule-risk engine.
        </p>
      </div>

      {/* FILTERS */}
      <div className="rounded-2xl border border-slate-800 bg-[#080c13] p-5">

        <div className="flex flex-wrap items-end gap-4">

          {/* SEARCH */}
          <div>
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-600">
              Search
            </label>

            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Account or bank..."
              className="mt-2 min-w-[250px] rounded-lg border border-slate-700 bg-[#0b111b] px-3 py-2 text-sm text-white outline-none placeholder:text-slate-700 focus:border-slate-500"
            />
          </div>

          {/* ROLE */}
          <div>
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-600">
              Role
            </label>

            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setOffset(0);
              }}
              className="mt-2 rounded-lg border border-slate-700 bg-[#0b111b] px-3 py-2 text-sm text-white outline-none"
            >
              <option value="">All roles</option>
              <option value="L1">L1</option>
              <option value="L2">L2</option>
              <option value="L3">L3</option>
            </select>
          </div>

          {/* MIN RISK */}
          <div>
            <label className="text-[9px] font-black uppercase tracking-widest text-slate-600">
              Minimum Risk
            </label>

            <input
              type="number"
              min={0}
              max={100}
              value={minRisk}
              onChange={(e) => {
                setMinRisk(
                  Math.max(
                    0,
                    Math.min(100, Number(e.target.value) || 0)
                  )
                );

                setOffset(0);
              }}
              className="mt-2 w-[90px] rounded-lg border border-slate-700 bg-[#0b111b] px-3 py-2 text-sm font-mono text-white outline-none"
            />
          </div>

          {/* PAGINATION */}
          <div className="ml-auto flex items-center gap-2">

            <span className="mr-2 text-[10px] font-bold text-slate-600">
              {from}-{to} of {total.toLocaleString("en-IN")}
            </span>

            <button
              onClick={previousPage}
              disabled={offset === 0 || loading}
              className="rounded-lg border border-slate-700 bg-[#0b111b] px-4 py-2 text-xs font-bold text-slate-400 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              Prev
            </button>

            <button
              onClick={nextPage}
              disabled={offset + limit >= total || loading}
              className="rounded-lg border border-slate-700 bg-[#0b111b] px-4 py-2 text-xs font-bold text-slate-400 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
            >
              Next
            </button>

          </div>

        </div>

      </div>

      {/* ERROR */}
      {error && (
        <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-4 text-xs text-red-400">
          {error}
        </div>
      )}

      {/* TABLE */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#080c13]">

        <div className="max-h-[620px] overflow-auto">

          <table className="w-full min-w-[850px] text-left">

            <thead className="sticky top-0 z-10 bg-[#080c13]">

              <tr className="border-b border-slate-800 text-[9px] font-black uppercase tracking-widest text-slate-600">

                <th className="px-4 py-4">
                  Account
                </th>

                <th className="px-4 py-4">
                  Bank
                </th>

                <th className="px-4 py-4">
                  Role
                </th>

                <th className="px-4 py-4">
                  Risk
                </th>

                <th className="px-4 py-4">
                  Pass-through
                </th>

                <th className="px-4 py-4">
                  Reasons
                </th>

              </tr>

            </thead>

            <tbody>

              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-16 text-center text-xs font-bold uppercase tracking-widest text-slate-600"
                  >
                    Loading flagged accounts...
                  </td>
                </tr>
              ) : accounts.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-16 text-center text-xs font-bold uppercase tracking-widest text-slate-600"
                  >
                    No flagged accounts found.
                  </td>
                </tr>
              ) : (
                accounts.map((account) => {

                  const risk = Number(account.risk || 0);

                  const riskColor =
                    risk >= 70
                      ? "#ef4444"
                      : "#f97316";

                  const roleColor =
                    account.role === "L1"
                      ? "#eab308"
                      : account.role === "L2"
                      ? "#f97316"
                      : account.role === "L3"
                      ? "#ef4444"
                      : "#64748b";

                  return (
                    <tr
                      key={account.acc}
                      className="border-b border-slate-800/60 transition hover:bg-slate-900/50"
                    >

                      {/* ACCOUNT */}
                      <td className="px-4 py-4">

                        <div className="font-mono text-xs font-black text-slate-200">
                          {account.acc}
                        </div>

                      </td>

                      {/* BANK */}
                      <td className="px-4 py-4">

                        <div className="max-w-[180px] text-xs text-slate-400">
                          {account.bank || "—"}
                        </div>

                      </td>

                      {/* ROLE */}
                      <td className="px-4 py-4">

                        <span
                          className="rounded-full px-2.5 py-1 text-[9px] font-black"
                          style={{
                            color: roleColor,
                            backgroundColor: `${roleColor}18`,
                          }}
                        >
                          {account.role || "—"}
                        </span>

                      </td>

                      {/* RISK */}
                      <td className="px-4 py-4">

                        <div className="flex items-center gap-2">

                          <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-800">

                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, Math.max(0, risk))}%`,
                                backgroundColor: riskColor,
                              }}
                            />

                          </div>

                          <span
                            className="font-mono text-xs font-black"
                            style={{
                              color: riskColor,
                            }}
                          >
                            {risk}
                          </span>

                        </div>

                      </td>

                      {/* PASS THROUGH */}
                      <td className="px-4 py-4">

                        <span className="font-mono text-xs font-bold text-slate-300">
                          {account.pt_hits ?? 0}
                        </span>

                      </td>

                      {/* REASONS */}
                      <td className="px-4 py-4">

                        <div
                          className="max-w-[380px] text-xs leading-5 text-slate-500"
                          title={account.reasons || ""}
                        >
                          {account.reasons || "No risk reasons recorded"}
                        </div>

                      </td>

                    </tr>
                  );
                })
              )}

            </tbody>

          </table>

        </div>

      </div>

    </section>
  );
}
