import pandas as pd
from flowtrace import FlowStore, trace

S = FlowStore("out")
rows = []
for acc in S.victims["acc"]:
    r = trace(S, acc)
    if not r["ok"]:
        rows.append(dict(acc=acc, ok=False))
        continue
    s = r["summary"]
    rows.append(dict(acc=acc, ok=True, siphoned=s["total_siphoned"], to_freeze=s["total_to_freeze"],
                     mismatch=s["layer_mismatch"], accounts=s["accounts_in_trail"],
                     max_hop=max(n["hop"] for n in r["nodes"])))
D = pd.DataFrame(rows)
print("traces ok:", int(D["ok"].sum()), "of", len(D))
ok = D[D["ok"]]
print("with layer mismatch:", int((ok["mismatch"] > 0).sum()))
print("freeze != siphoned (diff > Rs 1):", int(((ok["siphoned"] - ok["to_freeze"]).abs() > 1).sum()))
print("max hop distribution:", ok["max_hop"].value_counts().to_dict())