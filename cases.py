"""Chain-wise cases: one case per victim, each L1 account heads a sub-ring.

Run (after `python moduleb.py build`):
    python cases.py

Case      = full trace (victim -> L1 -> L2 -> L3) of one victim.
Sub-ring  = one L1 account plus every L2/L3 account reachable from it inside that trace.
Note: an account reachable from several L1 accounts appears in several sub-rings, so
sub-ring totals can overlap; case-level totals come from the trace summary and do not.
Outputs: out/cases.csv, out/sub_rings.csv, out/shared_accounts.csv
"""
import pandas as pd

from config import OUT_DIR
from flowtrace import FlowStore, trace


def sub_rings(res):
    """Group the trace nodes by the L1 account they descend from."""
    children = {}
    for e in res["edges"]:
        children.setdefault(e["source"], set()).add(e["target"])
    node = {n["account"]: n for n in res["nodes"]}
    out = []
    for l1 in [n["account"] for n in res["nodes"] if n["hop"] == 1]:
        seen, stack = {l1}, [l1]
        while stack:
            cur = stack.pop()
            for nxt in children.get(cur, ()):
                if nxt not in seen and nxt != res["victim"]:
                    seen.add(nxt)
                    stack.append(nxt)
        members = [node[a] for a in seen if a in node]
        out.append(dict(l1_account=l1, size=len(seen),
                        l1_received=node[l1]["received"],
                        held=round(sum(m["held"] for m in members), 2),
                        accounts=" ".join(sorted(seen))))
    return out


def main():
    S = FlowStore(OUT_DIR)
    cases, rings, membership = [], [], {}

    for i, victim in enumerate(S.victims["acc"], start=1):
        res = trace(S, victim)
        if not res["ok"]:
            continue
        case_id = f"CASE-{i:04d}"
        s, layers = res["summary"], res["layers"]
        sr = sub_rings(res)
        cases.append(dict(
            case_id=case_id, victim=victim, siphoned=s["total_siphoned"],
            first_transfer=s["first_transfer"], last_transfer=s["last_transfer"],
            accounts_in_trail=s["accounts_in_trail"], transactions=s["transactions"],
            L1=layers.get("L1", {}).get("accounts", 0), L2=layers.get("L2", {}).get("accounts", 0),
            L3=layers.get("L3", {}).get("accounts", 0), sub_rings=len(sr),
            total_to_freeze=s["total_to_freeze"]))
        for k, r in enumerate(sr, start=1):
            rings.append(dict(case_id=case_id, sub_ring_id=f"{case_id}-R{k}", **r))
        for n in res["nodes"]:
            if n["layer"] != "VICTIM":
                membership.setdefault(n["account"], set()).add(case_id)

    cases_df, rings_df = pd.DataFrame(cases), pd.DataFrame(rings)
    shared = pd.DataFrame([dict(account=a, cases=len(c), case_ids=" ".join(sorted(c)))
                           for a, c in membership.items() if len(c) > 1])
    if len(shared):
        shared = shared.sort_values("cases", ascending=False)

    cases_df.to_csv(OUT_DIR / "cases.csv", index=False)
    rings_df.to_csv(OUT_DIR / "sub_rings.csv", index=False)
    shared.to_csv(OUT_DIR / "shared_accounts.csv", index=False)

    print(f"cases: {len(cases_df)} | sub-rings: {len(rings_df)}")
    print(f"avg accounts per case: {cases_df['accounts_in_trail'].mean():.1f} | "
          f"avg sub-rings per case: {cases_df['sub_rings'].mean():.1f}")
    print(f"sub-ring size: median {rings_df['size'].median():.0f}, max {int(rings_df['size'].max())}")
    print(f"accounts in the cases: {len(membership):,} | shared by more than one case: {len(shared):,}")
    print("\nlargest cases by amount:")
    print(cases_df.sort_values("siphoned", ascending=False).head(5)[
        ["case_id", "victim", "siphoned", "accounts_in_trail", "sub_rings", "total_to_freeze"]].to_string(index=False))
    print("\nsaved: cases.csv, sub_rings.csv, shared_accounts.csv in", OUT_DIR)


if __name__ == "__main__":
    main()