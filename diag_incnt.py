"""Diagnostic: does in_cnt alone separate proxy-positive accounts from the rest?"""
import pandas as pd
from sklearn.metrics import roc_auc_score

from config import OUT_DIR

F = pd.read_pickle(OUT_DIR / "acc.pkl")
y = ((F["in_task"] > 0) | (F["in_settle"] > 0) | (F["out_settle"] > 0) | (F["in_cash"] > 0))

for col in ("in_cnt", "out_cnt", "in_amt", "out_amt"):
    print(f"\n{col}: AUC alone = {roc_auc_score(y, F[col]):.3f}")
    print(F.groupby(y)[col].describe()[["min", "25%", "50%", "75%", "max"]].rename(index={False: "normal", True: "mule"}))