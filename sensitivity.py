"""Sensitivity analysis: how the flagged set changes when thresholds / weights change.

Run (after `python moduleb.py build`):
    python sensitivity.py

Uses the stored per-account components (pt_comp, m_comp, fan_comp, in_cycle, nb) and
recomputes the risk score with changed weights. Cycle and neighbour features are kept
as built (approximation); weights are not renormalised to 100.
"""
import numpy as np
import pandas as pd

from config import CFG, OUT_DIR

WEIGHT_KEYS = ["w_pt", "w_marker", "w_fan", "w_cycle", "w_nb"]


def risk_score(F, w):
    """Same formula as moduleb.score(), recomputed from stored components."""
    gate = (F["pt_comp"] > 0) | (F["m_comp"] > 0)
    base = (w["w_pt"] * F["pt_comp"] + w["w_marker"] * F["m_comp"]
            + w["w_fan"] * F["fan_comp"] + w["w_cycle"] * F["in_cycle"])
    nb = w["w_nb"] * np.clip(F["nb"] / 40.0, 0, 1) * gate
    return np.clip(base + nb, 0, 100).round(1)


def summarize(label, value, flag, base_flag, role):
    """One result row: flagged count, change vs baseline, overlap with baseline set."""
    inter = int((flag & base_flag).sum())
    union = int((flag | base_flag).sum())
    return dict(param=label, value=value, flagged=int(flag.sum()),
                delta=int(flag.sum() - base_flag.sum()),
                overlap_jaccard=round(inter / union, 3) if union else 1.0,
                L1=int((flag & (role == "L1")).sum()),
                L2=int((flag & (role == "L2")).sum()),
                L3=int((flag & (role == "L3")).sum()))


def main():
    F = pd.read_pickle(OUT_DIR / "acc.pkl")
    role = F["role"]
    w0 = {k: CFG[k] for k in WEIGHT_KEYS}
    thr0 = CFG["flag_threshold"]

    base_risk = risk_score(F, w0)
    base_flag = base_risk >= thr0
    print(f"check: max |recomputed - stored risk| = {float((base_risk - F['risk']).abs().max()):.2f}")
    print(f"check: baseline flagged = {int(base_flag.sum()):,} (stored: {int(F['flag'].sum()):,})\n")

    rows = [summarize("baseline", "-", base_flag, base_flag, role)]

    # 1) flag threshold sweep
    for thr in (40, 45, 55, 60, 70):
        rows.append(summarize("flag_threshold", thr, base_risk >= thr, base_flag, role))

    # 2) one weight at a time: x0.5, x0.8, x1.2, x1.5
    for key in WEIGHT_KEYS:
        for factor in (0.5, 0.8, 1.2, 1.5):
            w = dict(w0)
            w[key] = w0[key] * factor
            rows.append(summarize(key, f"x{factor} ({w[key]:.0f})", risk_score(F, w) >= thr0, base_flag, role))

    res = pd.DataFrame(rows)
    print(res.to_string(index=False))
    res.to_csv(OUT_DIR / "sensitivity.csv", index=False)
    print("\nsaved:", OUT_DIR / "sensitivity.csv")


if __name__ == "__main__":
    main()