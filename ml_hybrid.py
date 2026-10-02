"""Hybrid layer: behaviour-only ML model on top of the rule-based Mule Risk Index.

Run (after `python moduleb.py build`):
    python ml_hybrid.py

Design:
  * Rules stay PRIMARY: the flagged set / risk score in acc.pkl is not modified.
  * The ML model uses only behavioural features (no narration / device / IP markers).
  * Labels are narration-based PROXY labels (not ground truth).
  * Out-of-fold probabilities are used for every account, so no account is scored
    by a model that saw its own label.
Outputs: out/ml_scores.csv, out/ml_review_queue.csv
"""
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import average_precision_score, precision_recall_fscore_support, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split

from config import CFG, OUT_DIR

BASE_FEATS = ["pt_hits", "pt_amt", "pt_delay_s", "fwd_recv", "pt_partial",
              "fanin_win", "fanout_win"]
ML_THRESHOLD = 0.5


def build_features(F):
    """Flow-dynamics features only (pass-through, dispersal delay, fan windows).
    Volume, ticket-size and ratio features are excluded: in this synthetic data they
    separate mule and normal accounts trivially (and NaN patterns leak the class)."""
    return F[BASE_FEATS].copy()


def make_model():
    return HistGradientBoostingClassifier(max_depth=4, learning_rate=0.08, max_iter=200,
                                          class_weight="balanced", random_state=42)


def report(name, y, pred, proba):
    p, r, f1, _ = precision_recall_fscore_support(y, pred, average="binary", zero_division=0)
    print(f"{name:34s} precision {p:.3f} | recall {r:.3f} | F1 {f1:.3f}"
          + (f" | AUC {roc_auc_score(y, proba):.3f} | AP {average_precision_score(y, proba):.3f}"
             if proba is not None else ""))


def main():
    F = pd.read_pickle(OUT_DIR / "acc.pkl")
    X = build_features(F)
    # Proxy label (same definition as evaluate.py)
    y = ((F["in_task"] > 0) | (F["in_settle"] > 0) | (F["out_settle"] > 0) | (F["in_cash"] > 0)).astype(int)
    print(f"accounts {len(F):,} | proxy-positive {int(y.sum()):,}\n")

    # ---- 1) Hold-out evaluation (75/25, stratified) ----
    Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, stratify=y, random_state=42)
    model = make_model().fit(Xtr, ytr)
    proba_te = model.predict_proba(Xte)[:, 1]
    print("--- hold-out test set (accounts the model never saw) ---")
    report(f"ML behaviour-only (p>={ML_THRESHOLD})", yte, (proba_te >= ML_THRESHOLD).astype(int), proba_te)

    # Rule baseline on the same test accounts: behaviour-only rule score >= 50
    raw = CFG["w_pt"] * F["pt_comp"] + CFG["w_fan"] * F["fan_comp"] + CFG["w_cycle"] * F["in_cycle"]
    beh = raw / (CFG["w_pt"] + CFG["w_fan"] + CFG["w_cycle"]) * 100
    report("behaviour-only rule (>=50)", yte, (beh.loc[yte.index] >= 50).astype(int), None)

    # ---- 2) Which behaviours matter ----
    imp = permutation_importance(model, Xte, yte, scoring="average_precision", n_repeats=5, random_state=42)
    top = pd.Series(imp.importances_mean, index=X.columns).sort_values(ascending=False).head(8)
    print("\ntop features (permutation importance, drop in average precision):")
    print(top.round(4).to_string())

    # ---- 3) Out-of-fold scores for ALL accounts ----
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof = cross_val_predict(make_model(), X, y, cv=cv, method="predict_proba")[:, 1]
    S = F[["acc", "bank", "role", "risk", "flag"]].copy()
    S["ml_prob"] = oof.round(4)
    S.to_csv(OUT_DIR / "ml_scores.csv", index=False)

    # Review queue: rules did NOT flag, but behaviour looks like a mule
    queue = S[(~S["flag"]) & (S["ml_prob"] >= ML_THRESHOLD)].sort_values("ml_prob", ascending=False)
    queue.to_csv(OUT_DIR / "ml_review_queue.csv", index=False)

    ml_hit = S["ml_prob"] >= ML_THRESHOLD
    print("\n--- agreement with rules (all accounts, out-of-fold) ---")
    print(f"rules flagged: {int(S['flag'].sum()):,} | ML says mule: {int(ml_hit.sum()):,} | both: {int((S['flag'] & ml_hit).sum()):,}")
    print(f"review queue (ML only, not flagged by rules): {len(queue):,}")
    print("flagged by role -> share also caught by ML:")
    for r in ("L1", "L2", "L3"):
        m = S["flag"] & (S["role"] == r)
        print(f"  {r}: {float(ml_hit[m].mean()):.1%} of {int(m.sum())}")
    print("\nsaved: ml_scores.csv, ml_review_queue.csv in", OUT_DIR)
    print("NOTE: rules are primary; ML is a second opinion trained on proxy labels.")


if __name__ == "__main__":
    main()