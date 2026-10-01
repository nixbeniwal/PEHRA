"""Module B - 4-hop money trail from a victim account (reads ./out built by moduleb.py).

    python flowtrace.py KKBK10000000              # text report
    python flowtrace.py KKBK10000000 --json t.json
"""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

from config import BANKS, CFG, OUT_DIR


class FlowStore:
    def __init__(self, out_dir=OUT_DIR):
        out = Path(out_dir)
        z = np.load(out / "arrays.npz")
        self.src, self.dst, self.amt, self.t = z["src"], z["dst"], z["amt"], z["t"]
        self.f_task, self.f_settle, self.f_cash = z["f_task"], z["f_settle"], z["f_cash"]
        self.susp = z["susp"]
        self.F = pd.read_pickle(out / "acc.pkl")
        self.meta = pd.read_pickle(out / "meta.pkl")          # laundering-edge rows only (index = row id)
        self.victims = pd.read_pickle(out / "victims.pkl")
        lk = pd.read_pickle(out / "links.pkl")
        self.l_in = lk["in_rid"].to_numpy(dtype=np.int64)
        self.l_out = lk["out_rid"].to_numpy(dtype=np.int64)
        self.l_m = lk["m_amt"].to_numpy(dtype=np.float64)
        self.link_set = set(np.unique(self.l_in).tolist())
        self.accs = self.F["acc"].to_numpy(dtype=object)
        self.idx = {a: i for i, a in enumerate(self.accs)}
        N = len(self.accs)
        self.oo = np.lexsort((self.t, self.src))
        self.optr = np.concatenate(([0], np.cumsum(np.bincount(self.src, minlength=N))))
        self.io = np.lexsort((self.t, self.dst))
        self.iptr = np.concatenate(([0], np.cumsum(np.bincount(self.dst, minlength=N))))

    def out_rids(self, c):
        return self.oo[self.optr[c]:self.optr[c + 1]]

    def in_rids(self, c):
        return self.io[self.iptr[c]:self.iptr[c + 1]]

    def lrange(self, rid):
        return (int(np.searchsorted(self.l_in, rid, "left")), int(np.searchsorted(self.l_in, rid, "right")))

    def ts(self, rid):
        return pd.Timestamp(int(self.t[rid]), unit="s").strftime("%Y-%m-%d %H:%M:%S")

    def bank(self, acc):
        return BANKS.get(acc[:4], acc[:4])


def trace(S, victim, max_hops=None, cfg=CFG):
    max_hops = int(max_hops or cfg["trace_hops"])
    v = S.idx.get(str(victim).strip().upper())
    if v is None:
        return {"ok": False, "error": f"account {victim} not found in the dataset"}
    start = [int(r) for r in S.out_rids(v) if S.amt[r] >= cfg["big_amt"] and int(r) in S.link_set]
    if not start:
        return {"ok": False, "victim": S.accs[v],
                "error": "no large transfer from this account that went on into a mule chain"}

    edges = {r: [1, float(S.amt[r])] for r in start}          # rid -> [hop, traced amount]
    cur = list(start)
    for hop in range(1, max_hops):
        nxt = []
        for r in cur:
            if not (S.F["risk"].iat[int(S.dst[r])] >= cfg["ring_min_risk"] or S.f_task[r] or S.f_settle[r] or S.f_cash[r]):
                continue                                     # noise: do not extend the trace beyond a low-risk account
            a, b = S.lrange(r)
            scale = edges[r][1] / float(S.amt[r])
            for k in range(a, min(b, a + cfg["trace_topk"])):
                orid, tr = int(S.l_out[k]), float(S.l_m[k]) * scale
                e = edges.get(orid)
                if e is None:
                    if len(edges) >= cfg["trace_max_edges"]:
                        break
                    edges[orid] = [hop + 1, tr]
                    nxt.append(orid)
                else:
                    e[1] = min(float(S.amt[orid]), e[1] + tr)
        cur = nxt
        if not cur:
            break

    rids = sorted(edges, key=lambda r: (edges[r][0], S.t[r]))
    meta = S.meta.reindex(rids)
    nodes = {}

    def node(c):
        return nodes.setdefault(c, dict(received=0.0, forwarded=0.0, hop=99, first_t=None, mk=set(), ifsc=""))

    for i, r in enumerate(rids):
        u, w = int(S.src[r]), int(S.dst[r])
        hop, tr = edges[r]
        nu, nw = node(u), node(w)
        nu["forwarded"] += tr
        nw["received"] += tr
        nw["hop"] = min(nw["hop"], hop)
        nw["first_t"] = int(S.t[r]) if nw["first_t"] is None else min(nw["first_t"], int(S.t[r]))
        nw["ifsc"] = nw["ifsc"] or str(meta["Receiver_IFSC"].iloc[i])
        if not nu["ifsc"]:
            nu["ifsc"] = str(meta["Sender_IFSC"].iloc[i])
        if S.f_cash[r]:
            nw["mk"].add("L3")
        elif S.f_settle[r]:
            nw["mk"].add("L2")
        elif S.f_task[r]:
            nw["mk"].add("L1")
    node(v)["hop"] = 0

    by_hop = {1: "L1", 2: "L2"}
    out_nodes, mismatch = [], 0
    for c, n in nodes.items():
        acc = str(S.accs[c])
        if c == v:
            layer, lh = "VICTIM", "VICTIM"
        else:
            lh = by_hop.get(n["hop"], "L3")
            layer = "L3" if "L3" in n["mk"] else "L2" if "L2" in n["mk"] else "L1" if "L1" in n["mk"] else lh
            mismatch += int(layer != lh)
        held = max(n["received"] - n["forwarded"], 0.0) if c != v else 0.0
        out_nodes.append(dict(
            account=acc, bank=S.bank(acc), ifsc=n["ifsc"], hop=int(n["hop"]), layer=layer, layer_by_hop=lh,
            risk=float(S.F["risk"].iat[c]), role=str(S.F["role"].iat[c]), received=round(n["received"], 2),
            forwarded=round(n["forwarded"], 2), held=round(held, 2),
            first_seen=pd.Timestamp(n["first_t"], unit="s").strftime("%Y-%m-%d %H:%M:%S") if n["first_t"] else None,
            reasons=str(S.F["reasons"].iat[c])))
    out_nodes.sort(key=lambda x: (x["hop"], x["first_seen"] or ""))

    out_edges = []
    for i, r in enumerate(rids):
        m = meta.iloc[i]
        out_edges.append(dict(
            row=int(r), txn_id=str(m["Transaction_ID"]), source=str(S.accs[S.src[r]]), target=str(S.accs[S.dst[r]]),
            amount=float(S.amt[r]), traced_amount=round(edges[r][1], 2), timestamp=S.ts(r), mode=str(m["Payment_Mode"]),
            narration=str(m["Narration"]), source_ifsc=str(m["Sender_IFSC"]), target_ifsc=str(m["Receiver_IFSC"]),
            ip=str(m["IP_Address"]), device=str(m["Device_Type"]), hop=int(edges[r][0])))

    freeze = sorted([n for n in out_nodes if n["layer"] != "VICTIM" and n["held"] >= cfg["freeze_min"]],
                    key=lambda x: -x["held"])
    layers = {}
    for n in out_nodes:
        if n["layer"] != "VICTIM":
            d = layers.setdefault(n["layer"], dict(accounts=0, received=0.0))
            d["accounts"] += 1
            d["received"] = round(d["received"] + n["received"], 2)
    hop1 = [e for e in out_edges if e["hop"] == 1]
    return dict(ok=True, victim=str(S.accs[v]), max_hops=max_hops,
                summary=dict(total_siphoned=round(sum(e["amount"] for e in hop1), 2),
                             first_transfer=hop1[0]["timestamp"], last_transfer=out_edges[-1]["timestamp"],
                             accounts_in_trail=len(out_nodes) - 1, transactions=len(out_edges),
                             total_to_freeze=round(sum(n["held"] for n in freeze), 2), layer_mismatch=mismatch),
                layers=layers, nodes=out_nodes, edges=out_edges, freeze_list=freeze)


def account_view(S, acc, limit=300):
    c = S.idx.get(str(acc).strip().upper())
    if c is None:
        return None
    r = S.F.iloc[c]
    rows = np.concatenate([S.in_rids(c), S.out_rids(c)])
    rows = rows[np.argsort(S.t[rows])][-limit:]
    tl = [dict(row=int(i), timestamp=S.ts(i), direction="IN" if S.dst[i] == c else "OUT",
               counterparty=str(S.accs[S.src[i] if S.dst[i] == c else S.dst[i]]), amount=float(S.amt[i]))
          for i in rows]
    return dict(account=str(r["acc"]), bank=S.bank(str(r["acc"])), risk=float(r["risk"]), role=str(r["role"]),
                flagged=bool(r["flag"]), ring_id=int(r["ring_id"]), reasons=str(r["reasons"]),
                in_cnt=int(r["in_cnt"]), out_cnt=int(r["out_cnt"]), in_amt=float(r["in_amt"]),
                out_amt=float(r["out_amt"]), timeline=tl)


def ring_view(S, acc):
    c = S.idx.get(str(acc).strip().upper())
    if c is None:
        return None
    rid = int(S.F["ring_id"].iat[c])
    if rid < 0:
        return dict(ring_id=-1, accounts=[], edges=[])
    ring = (S.F["ring_id"].to_numpy() == rid)
    sr = S.susp
    sel = sr[ring[S.src[sr]] | ring[S.dst[sr]]]
    meta = S.meta.reindex(sel)
    members = S.F[ring][["acc", "risk", "role", "bank"]].sort_values("risk", ascending=False)
    edges = [dict(row=int(r), txn_id=str(meta["Transaction_ID"].iloc[i]), source=str(S.accs[S.src[r]]),
                  target=str(S.accs[S.dst[r]]), amount=float(S.amt[r]), timestamp=S.ts(r),
                  mode=str(meta["Payment_Mode"].iloc[i]), narration=str(meta["Narration"].iloc[i]))
             for i, r in enumerate(sel)]
    return dict(ring_id=rid, accounts=members.to_dict("records"), edges=edges)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("victim")
    ap.add_argument("--hops", type=int, default=4)
    ap.add_argument("--out", default=str(OUT_DIR))
    ap.add_argument("--json")
    a = ap.parse_args()
    S = FlowStore(a.out)
    res = trace(S, a.victim, a.hops)
    if a.json:
        Path(a.json).write_text(json.dumps(res, indent=2), encoding="utf-8")
    if not res["ok"]:
        raise SystemExit(res["error"])
    s = res["summary"]
    print(f"VICTIM {res['victim']} | siphoned Rs {s['total_siphoned']:,.2f} | {s['accounts_in_trail']} accounts, "
          f"{s['transactions']} txns | {s['first_transfer']} -> {s['last_transfer']}")
    print("layers:", res["layers"], "| layer/hop mismatches:", s["layer_mismatch"])
    print(f"{'hop':>3} {'layer':6} {'account':14} {'bank':22} {'received':>12} {'held':>10} {'risk':>5}")
    for n in res["nodes"]:
        print(f"{n['hop']:>3} {n['layer']:6} {n['account']:14} {n['bank']:22} {n['received']:12,.2f} {n['held']:10,.2f} {n['risk']:5.0f}")
    print(f"\nFREEZE NOW ({len(res['freeze_list'])} accounts, Rs {s['total_to_freeze']:,.2f}):",
          ", ".join(n["account"] for n in res["freeze_list"][:10]))