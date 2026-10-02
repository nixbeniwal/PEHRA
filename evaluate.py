"""Evaluation of Module B detection against narration-based PROXY labels.

Run (after `python moduleb.py build`):
    python evaluate.py

IMPORTANT: the dataset has no official mule labels. Proxy label = account that
touches a scam-narration transaction (task / settlement / cash-out). So the
numbers below measure agreement with that proxy, not absolute accuracy.
"""
import pandas as pd

from config import CFG, OUT_DIR


def prf(y, pred):
    """Precision / recall / F1 from two boolean Series."""
    tp = int((y & pred).sum())
    fp = int((~y & pred).sum())
    fn = int((y & ~pred).sum())
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * p * r / (p + r) if p + r else 0.0
    return dict(tp=tp, fp=fp, fn=fn, precision=round(p, 4), recall=round(r, 4), f1=round(f1, 4))


def main():
    F = pd.read_pickle(OUT_DIR / "acc.pkl")

    # Proxy label: account received a task narration, or took part in settlement / cash-out transfers
    y = (F["in_task"] > 0) | (F["in_settle"] > 0) | (F["out_settle"] > 0) | (F["in_cash"] > 0)
    print(f"accounts: {len(F):,} | proxy-positive accounts: {int(y.sum()):,}")

    rows = []

    # 1) Final risk score (uses narration markers too -> circular, shown only for completeness)
    rows.append(dict(model="final risk >= %d (uses markers, circular)" % CFG["flag_threshold"],
                     **prf(y, F["risk"] >= CFG["flag_threshold"])))

    # 2) Behaviour-only score: pass-through + fan + cycle, NO narration / device / IP signals
    raw = CFG["w_pt"] * F["pt_comp"] + CFG["w_fan"] * F["fan_comp"] + CFG["w_cycle"] * F["in_cycle"]
    beh = raw / (CFG["w_pt"] + CFG["w_fan"] + CFG["w_cycle"]) * 100
    for thr in (20, 30, 40, 50, 60, 70):
        rows.append(dict(model=f"behaviour-only >= {thr}", **prf(y, beh >= thr)))

    res = pd.DataFrame(rows)
    print(res.to_string(index=False))
    res.to_csv(OUT_DIR / "evaluation.csv", index=False)
    print("\nsaved:", OUT_DIR / "evaluation.csv")
    print("NOTE: labels are narration-based proxies, not ground truth.")


if __name__ == "__main__":
    main()