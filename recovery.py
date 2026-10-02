"""Money recovery summary across all cases + bank-wise freeze totals + mule networks.

Run (after `python moduleb.py build`):
    python recovery.py

IMPORTANT: 'held' = traced money that arrived at an account and was not forwarded.
It is an UPPER BOUND on recoverable money. Money held at L3 accounts received
cash-out marked transfers (crypto / wallet / ATM narration) and may already have left
the banking system - verify with the banks before counting it as recoverable.
Outputs: out/recovery_summary.csv, out/bank_freeze.csv
"""
import pandas as pd

from config import OUT_DIR
from flowtrace import FlowStore, trace


def main():
    S = FlowStore(OUT_DIR)
    rows, banks = [], {}
    parent, acc_case = {}, {}          # union-find over cases (mule networks)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i, victim in enumerate(S.victims["acc"]):
        res = trace(S, victim)
        if not res["ok"]:
            continue
        parent[i] = i
        by_layer = {"L1": 0.0, "L2": 0.0, "L3": 0.0}
        for n in res["freeze_list"]:
            by_layer[n["layer"]] = by_layer.get(n["layer"], 0.0) + n["held"]
            b = banks.setdefault(n["bank"], dict(accounts=set(), held=0.0))
            b["accounts"].add(n["account"])
            b["held"] += n["held"]
        for n in res["nodes"]:                      # link cases that share an account
            if n["layer"] == "VICTIM":
                continue
            j = acc_case.setdefault(n["account"], i)
            if j != i:
                parent[find(i)] = find(j)
        s = res["summary"]
        rows.append(dict(case=i, victim=victim, siphoned=s["total_siphoned"], held=s["total_to_freeze"],
                         held_L1=round(by_layer["L1"], 2), held_L2=round(by_layer["L2"], 2),
                         held_L3=round(by_layer["L3"], 2)))

    R = pd.DataFrame(rows)
    siphoned, held = R["siphoned"].sum(), R["held"].sum()
    print(f"cases: {len(R)}")
    print(f"total siphoned from victims : Rs {siphoned:,.2f}")
    print(f"total held in trail (upper bound): Rs {held:,.2f} ({held / siphoned:.1%} of siphoned)")
    for layer in ("L1", "L2", "L3"):
        v = R[f"held_{layer}"].sum()
        print(f"  held at {layer}: Rs {v:,.2f} ({v / held:.1%} of held)" if held else f"  held at {layer}: 0")
    print("NOTE: money at L3 (cash-out marked) may already be withdrawn; treat as upper bound.")

    comp = pd.Series({i: find(i) for i in parent}).value_counts()
    print(f"\nmule networks (cases linked by shared accounts): {len(comp)} | "
          f"largest network: {int(comp.iloc[0])} cases | single-case networks: {int((comp == 1).sum())}")

    B = pd.DataFrame([dict(bank=k, accounts_to_freeze=len(v["accounts"]), held=round(v["held"], 2))
                      for k, v in banks.items()]).sort_values("held", ascending=False)
    print("\ntop banks by held amount (freeze notices go here first):")
    print(B.head(8).to_string(index=False))

    R.to_csv(OUT_DIR / "recovery_summary.csv", index=False)
    B.to_csv(OUT_DIR / "bank_freeze.csv", index=False)
    print("\nsaved: recovery_summary.csv, bank_freeze.csv in", OUT_DIR)


if __name__ == "__main__":
    main()