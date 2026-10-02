"""Module B - Mule detection (Mule Risk Index 0-100) + flow links for the 4-hop trace.

Run:
    python moduleb.py build
    python moduleb.py build --csv "C:\\path\\to\\other.csv"   # optional override

By default the CSV path comes from CSV_PATH in config.py.
Output folder: ./out  (flowtrace.py reads from here)
"""
import argparse
import time
from pathlib import Path

import numpy as np
import pandas as pd

from config import BANKS, CFG, CSV_PATH, OUT_DIR

BIG = 1 << 33          # composite key = account * BIG + epoch_seconds
NEED = ["Transaction_ID", "Sender_Account", "Receiver_Account", "Sender_IFSC", "Receiver_IFSC",
        "Amount", "Timestamp", "Payment_Mode", "Narration", "IP_Address", "Device_Type"]


def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# --------------------------------------------------------------------------------------
# 1. Load + prepare
# --------------------------------------------------------------------------------------
def load_csv(path):
    path = Path(path)
    try:
        import duckdb
        p = path.as_posix().replace("'", "''")
        df = duckdb.sql(f"SELECT * FROM read_csv('{p}', header=true)").df()
        log(f"loaded {len(df):,} rows (DuckDB)")
    except ImportError:
        df = pd.read_csv(path, parse_dates=["Timestamp"])
        log(f"loaded {len(df):,} rows (pandas)")
    missing = [c for c in NEED if c not in df.columns]
    if missing:
        raise SystemExit(f"These columns were not found in the CSV: {missing}")
    return df


def prepare(df, cfg):
    n_raw = len(df)
    df = df.dropna(subset=["Sender_Account", "Receiver_Account", "Amount", "Timestamp"])
    df = df[df["Amount"] > 0]
    df = df.drop_duplicates()          # only fully identical rows; rows with a colliding Transaction_ID are kept
    log(f"rows kept {len(df):,} of {n_raw:,}  (Transaction_ID repeats are kept: they are different transactions)")

    ts = pd.to_datetime(df["Timestamp"])
    t = ((ts - pd.Timestamp("1970-01-01")) // pd.Timedelta(seconds=1)).to_numpy(dtype="int64")
    order = np.argsort(t, kind="stable")
    df = df.iloc[order].reset_index(drop=True)
    t = t[order]
    n = len(df)

    s_acc = df["Sender_Account"].astype(str).str.strip().str.upper()
    r_acc = df["Receiver_Account"].astype(str).str.strip().str.upper()
    codes, uniq = pd.factorize(pd.concat([s_acc, r_acc], ignore_index=True))
    src = codes[:n].astype(np.int32)
    dst = codes[n:].astype(np.int32)
    accs = np.asarray(uniq, dtype=object)

    narr = df["Narration"].fillna("").astype(str)
    dev = df["Device_Type"].fillna("").astype(str)
    ip = df["IP_Address"].fillna("").astype(str)

    def rx(pattern):
        return narr.str.contains(pattern, case=False, regex=True).to_numpy(dtype=bool)

    f_task, f_settle, f_cash = rx(cfg["rx_task"]), rx(cfg["rx_settle"]), rx(cfg["rx_cash"])
    f_web = (dev == "Web_Emulator").to_numpy(dtype=bool)
    f_lin = (dev == "Linux_Script").to_numpy(dtype=bool)
    f_bot = dev.isin(cfg["bot_devices"]).to_numpy(dtype=bool)
    f_foreign = ip.str.startswith(tuple(cfg["foreign_prefixes"])).to_numpy(dtype=bool)

    tpl = narr.str.replace(r"[#_]?\d+$", "", regex=True)
    vc = tpl.value_counts()
    if len(vc) <= cfg["max_templates"]:
        f_rare = (tpl.map(vc).to_numpy() < cfg["rare_tpl_frac"] * n)
    else:
        log(f"WARNING: {len(vc)} narration templates - rarity marker disabled")
        f_rare = np.zeros(n, dtype=bool)

    flags = dict(task=f_task, settle=f_settle | f_web, cash=f_cash | f_lin,
                 bot=f_bot, foreign=f_foreign, rare=f_rare)
    flags["mark"] = (flags["task"] | flags["settle"] | flags["cash"] | flags["bot"]
                     | flags["foreign"] | flags["rare"])
    log(f"{len(accs):,} accounts | marked txns {int(flags['mark'].sum()):,} "
        f"(task {int(f_task.sum())}, settle {int(flags['settle'].sum())}, cash {int(flags['cash'].sum())}, "
        f"rare-template {int(f_rare.sum())})")

    meta = df[["Transaction_ID", "Payment_Mode", "Narration", "Sender_IFSC", "Receiver_IFSC",
               "IP_Address", "Device_Type"]]
    return dict(src=src, dst=dst, amt=df["Amount"].to_numpy(dtype="float64"), t=t,
                accs=accs, n=n, f=flags, meta=meta)


# --------------------------------------------------------------------------------------
# 2. Account features
# --------------------------------------------------------------------------------------
def account_features(T):
    N = len(T["accs"])
    src, dst, amt, f = T["src"], T["dst"], T["amt"], T["f"]

    def cnt(idx, mask=None):
        return np.bincount(idx if mask is None else idx[mask], minlength=N)

    F = pd.DataFrame({"acc": T["accs"]})
    F["in_cnt"], F["out_cnt"] = cnt(dst), cnt(src)
    F["in_amt"] = np.bincount(dst, weights=amt, minlength=N)
    F["out_amt"] = np.bincount(src, weights=amt, minlength=N)
    pair = np.unique(src.astype(np.int64) * N + dst)
    F["in_senders"] = np.bincount(pair % N, minlength=N)
    F["out_recv"] = np.bincount(pair // N, minlength=N)
    for name in ("task", "settle", "cash", "rare", "bot", "foreign"):
        F[f"in_{name}"] = cnt(dst, f[name])
        F[f"out_{name}"] = cnt(src, f[name])
    return F


def fan_windows(T, cfg):
    """Max number of large (>= big_amt) inbound / outbound transfers within one 30-min window."""
    N = len(T["accs"])
    big = np.flatnonzero(T["amt"] >= cfg["big_amt"])
    Wf = cfg["fan_window_s"]

    def maxcount(acc_arr):
        a = acc_arr[big].astype(np.int64)
        tt = T["t"][big]
        o = np.lexsort((tt, a))
        key = a[o] * BIG + tt[o]
        c = np.searchsorted(key, key, side="right") - np.searchsorted(key, key - Wf, side="left")
        res = np.zeros(N, dtype=np.int64)
        if len(key):
            np.maximum.at(res, a[o], c)
        return res

    return maxcount(T["dst"]), maxcount(T["src"])


# --------------------------------------------------------------------------------------
# 3. Pass-through (vectorised, no 2M x 2M join)
# --------------------------------------------------------------------------------------
def passthrough(T, cfg):
    """Amount matching: match each outgoing transfer to the largest remaining inbound amount of the same
    account (within the 60-min window). This avoids false pass-throughs such as 'small inbound + large
    outbound' and gives every trace link an exact matched amount."""
    src, dst, amt, t = T["src"], T["dst"], T["amt"], T["t"]
    W, big, omin = cfg["pt_window_s"], cfg["big_amt"], cfg["link_out_min"]

    so = np.flatnonzero(amt >= omin)                       # outgoing (>= Rs500), sorted by account + time
    so = so[np.lexsort((t[so], src[so]))]
    o_key = src[so].astype(np.int64) * BIG + t[so]
    cs = np.concatenate(([0.0], np.cumsum(amt[so])))
    bi = np.flatnonzero((amt >= big) | (T["f"]["mark"] & (amt >= omin)))   # large or marker-bearing inbound
    bi = bi[np.lexsort((t[bi], dst[bi]))]
    i_key = dst[bi].astype(np.int64) * BIG + t[bi]

    # quick vectorised screen: decide which accounts need the full matching
    lo = np.searchsorted(o_key, i_key, side="left")
    hi = np.searchsorted(o_key, i_key + W, side="right")
    upper = (cs[hi] - cs[lo]) / amt[bi]
    cand_acc = np.unique(dst[bi][(hi > lo) & (upper >= cfg["link_min_ratio"])]).astype(np.int64)

    cols_H = ["in_rid", "in_acc", "in_amt", "fwd", "n_out", "n_recv", "ratio", "done", "hit"]
    cols_L = ["in_rid", "out_rid", "m_amt", "delay"]
    if len(cand_acc) == 0:
        return pd.DataFrame(columns=cols_H), pd.DataFrame(columns=cols_L)

    i0s, i1s = np.searchsorted(i_key, cand_acc * BIG), np.searchsorted(i_key, (cand_acc + 1) * BIG)
    o0s, o1s = np.searchsorted(o_key, cand_acc * BIG), np.searchsorted(o_key, (cand_acc + 1) * BIG)
    recs = []
    for i0, i1, o0, o1 in zip(i0s.tolist(), i1s.tolist(), o0s.tolist(), o1s.tolist()):
        irid = bi[i0:i1]
        in_rid, in_t, in_amt = irid.tolist(), t[irid].tolist(), amt[irid].tolist()
        orid = so[o0:o1]
        ou_rid, ou_t, ou_amt, ou_dst = orid.tolist(), t[orid].tolist(), amt[orid].tolist(), dst[orid].tolist()
        q, pi = [], 0                                        # q: [rid, remaining, t]  (active inbound)
        for k in range(len(ou_rid)):
            to = ou_t[k]
            while pi < len(in_rid) and in_t[pi] <= to:
                q.append([in_rid[pi], in_amt[pi], in_t[pi]])
                pi += 1
            q = [e for e in q if e[1] > 1e-6 and e[2] >= to - W]
            rem = ou_amt[k]
            while rem > 1e-6 and q:
                e = max(q, key=lambda x: x[1])                # largest remaining inbound first
                take = e[1] if e[1] < rem else rem
                recs.append((e[0], ou_rid[k], take, to - e[2], ou_dst[k]))
                e[1] -= take
                rem -= take
                q = [x for x in q if x[1] > 1e-6]
    if not recs:
        return pd.DataFrame(columns=cols_H), pd.DataFrame(columns=cols_L)

    R = pd.DataFrame(recs, columns=["in_rid", "out_rid", "m_amt", "delay", "out_dst"])
    R["in_amt"] = amt[R["in_rid"].to_numpy()]
    R["in_acc"] = dst[R["in_rid"].to_numpy()].astype(np.int64)
    R["cum"] = R.groupby("in_rid", sort=False)["m_amt"].cumsum()
    R["ok"] = R["cum"] >= cfg["pt_ratio"] * R["in_amt"]
    done = R.loc[R["ok"]].groupby("in_rid")["delay"].min()          # how long it took for 90% to leave
    sig = R["m_amt"] >= np.maximum(100.0, cfg["link_out_frac"] * R["in_amt"])
    H = R.groupby("in_rid", sort=True).agg(in_acc=("in_acc", "first"), in_amt=("in_amt", "first"),
                                           fwd=("m_amt", "sum"), n_out=("m_amt", "size"))
    H["n_recv"] = R[sig].groupby("in_rid")["out_dst"].nunique().reindex(H.index).fillna(0)
    H["ratio"] = H["fwd"] / H["in_amt"]
    H["done"] = done.reindex(H.index)
    H["hit"] = H["done"].notna()
    H = H.reset_index()
    keep = H.loc[H["ratio"] >= cfg["link_min_ratio"], "in_rid"]
    Lk = R[sig & R["in_rid"].isin(keep)][cols_L].sort_values(["in_rid", "delay"], kind="stable").reset_index(drop=True)
    return H, Lk


# --------------------------------------------------------------------------------------
# 4. Cycles + rings
# --------------------------------------------------------------------------------------
def cycle_nodes(eu, ev, max_size):
    """Iterative Tarjan SCC; small loops (2..max_size nodes) = cyclical smurfing."""
    adj = {}
    for u, v in zip(eu.tolist(), ev.tolist()):
        adj.setdefault(u, []).append(v)
    index, low, onstack, stack, res = {}, {}, set(), [], set()
    counter = 0
    for root in list(adj):
        if root in index:
            continue
        index[root] = low[root] = counter
        counter += 1
        stack.append(root)
        onstack.add(root)
        work = [(root, iter(adj.get(root, ())))]
        while work:
            node, it = work[-1]
            advanced = False
            for w in it:
                if w not in index:
                    index[w] = low[w] = counter
                    counter += 1
                    stack.append(w)
                    onstack.add(w)
                    work.append((w, iter(adj.get(w, ()))))
                    advanced = True
                    break
                if w in onstack:
                    low[node] = min(low[node], index[w])
            if advanced:
                continue
            work.pop()
            if work:
                parent = work[-1][0]
                low[parent] = min(low[parent], low[node])
            if low[node] == index[node]:
                comp = []
                while True:
                    w = stack.pop()
                    onstack.discard(w)
                    comp.append(w)
                    if w == node:
                        break
                if 2 <= len(comp) <= max_size:
                    res.update(comp)
    return res


def assign_rings(N, eu, ev, ok):
    parent = list(range(N))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    m = ok[eu] & ok[ev]
    for a, b in zip(eu[m].tolist(), ev[m].tolist()):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    ring = np.full(N, -1, dtype=np.int64)
    ids = {}
    touched = set(eu[m].tolist()) | set(ev[m].tolist())
    for x in sorted(touched):
        r = find(x)
        ring[x] = ids.setdefault(r, len(ids))
    return ring


# --------------------------------------------------------------------------------------
# 5. Scoring
# --------------------------------------------------------------------------------------
def score(T, F, H, Lk, cfg):
    N = len(F)

    def put(series, default=0.0):
        return series.reindex(range(N)).fillna(default).to_numpy(dtype="float64")

    # ---- markers (directional: a victim's TASK narration does not add risk to the sender) ----
    types = ((F["in_task"] > 0).astype(int)
             + ((F["in_settle"] + F["out_settle"]) > 0).astype(int)
             + ((F["in_cash"] + F["out_cash"]) > 0).astype(int)
             + ((F["in_bot"] + F["out_bot"]) > 0).astype(int)
             + ((F["in_foreign"] + F["out_foreign"]) > 0).astype(int)
             + (F["in_rare"] > 0).astype(int)).to_numpy()
    m_comp = np.where(types >= 2, 1.0, np.where(types == 1, 0.7, 0.0))

    # ---- pass-through ----
    hits = H[H["hit"]].copy() if len(H) else H
    part = H[~H["hit"].astype(bool)] if len(H) else H
    if len(hits):
        hits["credit"] = np.where(hits["done"] <= cfg["pt_fast_s"], 1.0,
                                  np.where(hits["done"] <= cfg["pt_mid_s"], 0.85, 0.7))
    else:
        hits = pd.DataFrame({"in_acc": [], "credit": [], "in_amt": [], "done": [], "n_recv": []})
    g = hits.groupby("in_acc")
    pt_hits = put(g.size())
    pt_credit = put(g["credit"].max())
    pt_amt = put(g["in_amt"].sum())
    pt_delay = put(g["done"].median(), np.nan)
    fwd_recv = put(g["n_recv"].max())
    pt_partial = put(part.groupby("in_acc").size()) if len(part) else np.zeros(N)
    pt_comp = np.where(pt_hits > 0, pt_credit * (0.75 + 0.25 * np.minimum(1.0, (pt_hits - 1) / 2.0)),
                       np.where(pt_partial > 0, 0.4, 0.0))

    # ---- fan-in / fan-out (only counts when pass-through or a marker is also present => merchants/hubs are spared) ----
    fanin_win, fanout_win = fan_windows(T, cfg)
    fanout_c = np.select([(fwd_recv >= 3) & (fwd_recv <= 7), fwd_recv > 7, fwd_recv == 2],
                         [1.0, 0.7, 0.5], default=0.0)
    fanin_c = np.clip((fanin_win - 1) / max(cfg["fanin_full"] - 1, 1), 0, 1)
    gate = (pt_comp > 0) | (m_comp > 0)
    fan_comp = np.maximum(fanout_c, fanin_c) * gate

    base_pre = cfg["w_pt"] * pt_comp + cfg["w_marker"] * m_comp + cfg["w_fan"] * fan_comp

    # ---- suspicious (laundering) edges ----
    f = T["f"]
    marked = f["task"] | f["settle"] | f["cash"] | f["bot"] | f["foreign"] | f["rare"]
    rids = np.unique(np.concatenate([np.flatnonzero(marked),
                                     Lk["in_rid"].to_numpy(dtype=np.int64),
                                     Lk["out_rid"].to_numpy(dtype=np.int64)]))
    if cfg["link_edge_needs_marker"]:
        has_m = m_comp > 0
        keep_e = marked[rids] | (has_m[T["src"][rids]] & has_m[T["dst"][rids]])
        rids = rids[keep_e]
    eu, ev = T["src"][rids].astype(np.int64), T["dst"][rids].astype(np.int64)

    # ---- cycles ----
    ok20 = base_pre >= 20
    cm = ok20[eu] & ok20[ev]
    cyc_set = cycle_nodes(eu[cm], ev[cm], cfg["cycle_max_size"])
    cyc = np.zeros(N)
    if cyc_set:
        cyc[list(cyc_set)] = 1.0
    base = base_pre + cfg["w_cycle"] * cyc

    # ---- neighbour risk (only over laundering edges, not the whole graph) ----
    nb = np.zeros(N)
    other = (f["settle"] | f["cash"] | f["bot"] | f["foreign"])[rids]
    task_only = f["task"][rids] & ~other                  # victim -> L1 edge: the victim does not inherit L1's risk
    np.maximum.at(nb, ev, base[eu])
    np.maximum.at(nb, eu[~task_only], base[ev[~task_only]])
    risk = np.clip(base + cfg["w_nb"] * np.clip(nb / 40.0, 0, 1) * gate, 0, 100).round(1)

    F["pt_hits"], F["pt_amt"], F["pt_delay_s"], F["fwd_recv"], F["pt_partial"] = pt_hits, pt_amt, pt_delay, fwd_recv, pt_partial
    F["fanin_win"], F["fanout_win"] = fanin_win, fanout_win
    F["m_comp"], F["pt_comp"], F["fan_comp"], F["in_cycle"], F["nb"] = m_comp, pt_comp, fan_comp, cyc, nb
    F["risk"] = risk
    F["flag"] = risk >= cfg["flag_threshold"]

    # ---- role tags (marker signature: L1 gets TASK, L2 gets SETTLEMENT, L3 gets CASH-OUT) ----
    L3 = (F["in_cash"] > 0) & (F["out_cash"] == 0)
    L2 = (F["in_settle"] > 0) & ~L3
    L1 = ((F["in_task"] > 0) | (F["out_settle"] > 0)) & ~L3 & ~L2
    role = np.select([L3, L2, L1], ["L3", "L2", "L1"], default="")
    role = np.where((role == "") & F["flag"].to_numpy(), "MULE", role)
    F["role"] = role
    F["bank"] = F["acc"].str[:4].map(BANKS).fillna(F["acc"].str[:4])
    F["ring_id"] = assign_rings(N, eu, ev, risk >= cfg["ring_min_risk"])
    F["reasons"] = ""
    show = np.flatnonzero(risk >= 30)
    F.loc[show, "reasons"] = [reasons_for(F.iloc[i], cfg) for i in show]
    return F, rids, hits


def reasons_for(r, cfg):
    s = []
    if r.pt_hits > 0:
        s.append(f"{int(r.pt_hits)} large inbound transfer(s) forwarded onward (>={cfg['pt_ratio']:.0%}), "
                 f"median {r.pt_delay_s / 60:.0f} min to disperse, up to {int(r.fwd_recv)} receivers")
    elif r.pt_partial > 0:
        s.append("partial pass-through (>=50% of a large deposit forwarded within 60 min)")
    if r.fanin_win >= 3:
        s.append(f"{int(r.fanin_win)} large deposits within 30 min (fan-in)")
    if r.in_task:
        s.append("received transfer with task/earning scam narration")
    if r.in_settle:
        s.append("received internal-settlement transfer (bot device / foreign IP)")
    if r.out_settle:
        s.append("sent internal-settlement transfers (bot device / foreign IP)")
    if r.in_cash:
        s.append("received cash-out marked transfer (crypto/wallet narration, script device, foreign IP)")
    if r.out_cash:
        s.append("sent cash-out marked transfers")
    if r.in_cycle:
        s.append("part of a circular money flow")
    if r.nb >= 40:
        s.append("directly linked to high-risk accounts by laundering edges")
    return " | ".join(s)


# --------------------------------------------------------------------------------------
# 6. Victims (entry points of laundering chains)
# --------------------------------------------------------------------------------------
def find_victims(T, F, H):
    cols = ["acc", "n_entry_txn", "total_amount", "first_ts", "last_ts"]
    if not len(H):
        return pd.DataFrame(columns=cols)
    h = H[H["hit"]]
    h = h[T["f"]["mark"][h["in_rid"].to_numpy()]]                     # the entry txn must carry a scam marker (task narration etc.)
    s = T["src"][h["in_rid"].to_numpy()]
    risky_recv = F["flag"].to_numpy()[h["in_acc"].to_numpy()]          # the receiver must be a flagged mule
    entry = (F["pt_hits"].to_numpy()[s] == 0) & risky_recv             # the sender itself must not be a pass-through account
    h = h[entry]
    s = s[entry]
    v = pd.DataFrame({"code": s, "amt": h["in_amt"].to_numpy(), "t": T["t"][h["in_rid"].to_numpy()]})
    g = v.groupby("code").agg(n_entry_txn=("amt", "size"), total_amount=("amt", "sum"),
                              first_t=("t", "min"), last_t=("t", "max")).reset_index()
    g["acc"] = T["accs"][g["code"].to_numpy()]
    g["first_ts"] = pd.to_datetime(g["first_t"], unit="s").dt.strftime("%Y-%m-%d %H:%M:%S")
    g["last_ts"] = pd.to_datetime(g["last_t"], unit="s").dt.strftime("%Y-%m-%d %H:%M:%S")
    return g.sort_values("total_amount", ascending=False)[cols].reset_index(drop=True)


# --------------------------------------------------------------------------------------
# 7. Build / save
# --------------------------------------------------------------------------------------

def requested_mule_indicators(T):
    """
    Four requested mule indicators:
      - explicit wallet-payment narration
      - explicit P2P crypto narration
      - foreign IP evidence
      - Web_Emulator / Linux_Script evidence

    PYTM/AIRP alone are not treated as wallet evidence.
    """

    src = T["src"]
    meta = T["meta"]
    accs = T["accs"]

    wallet_ids = set()
    crypto_ids = set()
    foreign_ids = set()
    headless_ids = set()

    def norm(value):
        if value is None:
            return ""
        try:
            if pd.isna(value):
                return ""
        except Exception:
            pass
        return str(value).strip()

    for rid in range(len(meta)):
        row = meta.iloc[rid]

        narration = norm(
            row.get("Narration", row.get("narration", ""))
        ).upper()

        ip = norm(
            row.get("IP_Address", row.get("IP", ""))
        )

        device = norm(
            row.get("Device_Type", row.get("device_type", ""))
        ).upper()

        try:
            account_id = int(src[rid])
        except Exception:
            account_id = int(src.iloc[rid])

        # Explicit wallet evidence.
        if (
            re.search(r"\bWALLET\b", narration)
            or re.search(r"WALLET_LOAD|WALLETLOAD", narration)
        ):
            wallet_ids.add(account_id)

        # Explicit P2P crypto evidence.
        if re.search(
            r"P2P[_\s-]*CRYPTO|CRYPTO[_\s-]*P2P",
            narration
        ):
            crypto_ids.add(account_id)

        # Foreign IP evidence.
        if ip.startswith(("185.", "194.")):
            foreign_ids.add(account_id)

        # Headless/script evidence.
        if device in {"WEB_EMULATOR", "LINUX_SCRIPT"}:
            headless_ids.add(account_id)

    mule_ids = (
        wallet_ids
        | crypto_ids
        | foreign_ids
        | headless_ids
    )

    def actual(ids):
        result = []
        for i in sorted(ids):
            try:
                result.append(accs[i])
            except Exception:
                result.append(i)
        return result

    wallet_actual = actual(wallet_ids)
    crypto_actual = actual(crypto_ids)
    foreign_actual = actual(foreign_ids)
    headless_actual = actual(headless_ids)
    mule_actual = actual(mule_ids)

    log(
        f"mule indicators: "
        f"wallet={len(wallet_actual):,}, "
        f"crypto={len(crypto_actual):,}, "
        f"foreign_ip={len(foreign_actual):,}, "
        f"headless={len(headless_actual):,}, "
        f"union={len(mule_actual):,}"
    )

    return {
        "wallet_actual": wallet_actual,
        "crypto_actual": crypto_actual,
        "foreign_actual": foreign_actual,
        "headless_actual": headless_actual,
        "mule_actual": mule_actual,
    }


def build(csv, out_dir, cfg=CFG):
    t0 = time.time()
    df = load_csv(csv)
    T = prepare(df, cfg)
    del df
    log(f"prepared in {time.time() - t0:.1f}s")
    F = account_features(T)
    H, Lk = passthrough(T, cfg)
    log(f"pass-through: {len(H):,} large inbound txns with onward flow, {int(H['hit'].sum()) if len(H) else 0:,} hits, {len(Lk):,} links")
    F, susp, _ = score(T, F, H, Lk, cfg)
    mule_indicators = requested_mule_indicators(T)
    victims = find_victims(T, F, H)
    log(f"scored {len(F):,} accounts in {time.time() - t0:.1f}s total")

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    f = T["f"]
    np.savez(out / "arrays.npz", src=T["src"], dst=T["dst"], amt=T["amt"], t=T["t"],
             f_task=f["task"], f_settle=f["settle"], f_cash=f["cash"], susp=susp)
    need = np.unique(np.concatenate([Lk["in_rid"].to_numpy(dtype=np.int64),
                                     Lk["out_rid"].to_numpy(dtype=np.int64), susp]))
    meta = T["meta"].iloc[need].copy()
    meta.index = need
    meta.to_pickle(out / "meta.pkl")
    F.to_pickle(out / "acc.pkl")
    Lk.to_pickle(out / "links.pkl")
    victims.to_pickle(out / "victims.pkl")
    F[F["flag"]].sort_values("risk", ascending=False).to_csv(out / "flagged_accounts.csv", index=False)
    victims.to_csv(out / "victim_candidates.csv", index=False)
    pd.DataFrame({
        "account": mule_indicators["mule_actual"]
    }).to_csv(
        out / "mule_accounts_4_indicators.csv",
        index=False
    )

    pd.DataFrame({
        "account": mule_indicators["wallet_actual"]
    }).to_csv(
        out / "mule_payment_wallet.csv",
        index=False
    )

    pd.DataFrame({
        "account": mule_indicators["crypto_actual"]
    }).to_csv(
        out / "mule_p2p_crypto.csv",
        index=False
    )

    pd.DataFrame({
        "account": mule_indicators["foreign_actual"]
    }).to_csv(
        out / "mule_foreign_ip.csv",
        index=False
    )

    pd.DataFrame({
        "account": mule_indicators["headless_actual"]
    }).to_csv(
        out / "mule_headless_script.csv",
        index=False
    )

    summary(F, victims)
    log(f"DONE in {time.time() - t0:.1f}s -> {out}")
    return F


def summary(F, victims):
    print("\n=== MODULE B SUMMARY ===")
    print(f"accounts: {len(F):,} | flagged (risk >= {CFG['flag_threshold']}): {int(F['flag'].sum()):,}")
    print("flagged by role:", F[F['flag']]['role'].value_counts().to_dict())
    print("accounts touching any marker txn:", int((F[['in_task', 'in_settle', 'out_settle', 'in_cash', 'out_cash',
                                                     'in_bot', 'out_bot', 'in_foreign', 'out_foreign', 'in_rare']].sum(axis=1) > 0).sum()))
    print("accounts with pass-through hits:", int((F['pt_hits'] > 0).sum()))
    for r in ("L1", "L2", "L3"):
        s = F[F["role"] == r]
        if len(s):
            print(f"  role {r}: {len(s):,} accounts | median risk {s['risk'].median():.0f} | "
                  f"median onward receivers {s['fwd_recv'].median():.0f}")
    print(f"victim candidates (entry points): {len(victims):,}")
    print("risk histogram:", np.histogram(F["risk"], bins=[0, 10, 30, 50, 70, 90, 101])[0].tolist(),
          "(bins 0-10,10-30,30-50,50-70,70-90,90-100)")
    print("top 10:\n", F.sort_values("risk", ascending=False)[["acc", "risk", "role", "ring_id"]].head(10).to_string(index=False))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    b.add_argument("--csv", default=str(CSV_PATH))
    b.add_argument("--out", default=str(OUT_DIR))
    a = ap.parse_args()
    build(a.csv, a.out)