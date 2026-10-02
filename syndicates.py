"""Syndicate linking: group victim cases into gangs using shared IPs, identical A->B transfers,
shared mule accounts and (rare) device profiles.

Run (after moduleb.py build and cases.py):
    python syndicates.py                   # auto-picks the link threshold
    python syndicates.py --min-score 6     # force a threshold

Outputs (./out): syndicates.csv, syndicate_cases.csv, syndicate_accounts.csv, syndicate_links.csv

Assumptions / limits:
  * IP_Address / Device_Type of a transaction are attributed to the SENDER account.
  * Only laundering-edge rows are stored (out/meta.pkl), so IP evidence covers flagged senders.
  * 'priority accounts' = accounts that appear in the most cases of a syndicate (greedy cover).
    Freezing them touches those cases; it does not prove all money is stopped.
"""
import argparse
import itertools
from collections import Counter, defaultdict

import numpy as np
import pandas as pd

from config import OUT_DIR
from flowtrace import FlowStore, trace

# ---- link settings ----
W_EDGE, W_IP, W_ACC, W_DEV = 3.0, 2.0, 1.0, 1.0   # evidence weights
MAX_IP_ACCOUNTS = 30        # an IP used by more accounts than this is treated as generic, not evidence
DEV_RARE_FRAC = 0.25        # device profile counts only if shared by <= 25% of cases
MAX_BLOB_FRAC = 0.35        # auto-threshold: largest syndicate must stay under 35% of all cases
TEST_SCORES = (2, 3, 4, 5, 6, 8, 10, 12, 15)


def label_components(n, pairs):
    """Union-find: component label for each of n items."""
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b in pairs:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb
    return [find(i) for i in range(n)]


def greedy_cover(idxs, info):
    """Accounts that appear in the most cases first, until every case has at least one chosen account."""
    acc_map = defaultdict(set)
    for i in idxs:
        for a in info[i]["accounts"]:
            acc_map[a].add(i)
    uncovered, chosen = set(idxs), []
    while uncovered:
        best = max(acc_map, key=lambda a: len(acc_map[a] & uncovered))
        gain = acc_map[best] & uncovered
        if not gain:
            break
        chosen.append((best, len(gain)))
        uncovered -= gain
    return chosen


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-score", type=float, default=None)
    args = ap.parse_args()

    S = FlowStore(OUT_DIR)
    cases = pd.read_csv(OUT_DIR / "cases.csv")
    n = len(cases)

    # ---------- 1) per-case facts from the trace ----------
    info = []
    for c, v in zip(cases["case_id"], cases["victim"]):
        res = trace(S, v)
        d = dict(case_id=c, victim=v, siphoned=0.0, held=0.0, accounts=set(), edges=set(), bank_of={}, layer_of={})
        if res["ok"]:
            nodes = [x for x in res["nodes"] if x["layer"] != "VICTIM"]
            d.update(siphoned=res["summary"]["total_siphoned"], held=res["summary"]["total_to_freeze"],
                     accounts={x["account"] for x in nodes},
                     bank_of={x["account"]: x["bank"] for x in nodes},
                     layer_of={x["account"]: x["layer"] for x in nodes},
                     edges={(e["source"], e["target"]) for e in res["edges"] if e["source"] != v})
        info.append(d)

    # ---------- 2) IP / device evidence (sender side, flagged accounts) ----------
    flagged = set(S.F.loc[S.F["flag"], "acc"])
    rid = S.meta.index.to_numpy(dtype=np.int64)
    m = pd.DataFrame({"sender": S.accs[S.src[rid]].astype(str),
                      "ip": S.meta["IP_Address"].to_numpy(),
                      "device": S.meta["Device_Type"].to_numpy()})
    m = m[m["sender"].isin(flagged)]
    ip_accounts = m.groupby("ip")["sender"].agg(lambda s: set(s))
    dev_of = m.groupby("sender")["device"].agg(lambda s: frozenset(s)).to_dict()

    acc_cases, edge_cases = defaultdict(set), defaultdict(set)
    for i, d in enumerate(info):
        for a in d["accounts"]:
            acc_cases[a].add(i)
        for e in d["edges"]:
            edge_cases[e].add(i)

    ip_cases = {}
    for ip, accts in ip_accounts.items():
        if 2 <= len(accts) <= MAX_IP_ACCOUNTS:
            cs = {c for a in accts for c in acc_cases.get(a, ())}
            if len(cs) >= 2:
                ip_cases[ip] = cs

    profile = [frozenset().union(*[dev_of.get(a, frozenset()) for a in d["accounts"]]) for d in info]
    pc = Counter(profile)
    rare = {p for p, k in pc.items() if p and k <= DEV_RARE_FRAC * n}

    # ---------- 3) pairwise link scores ----------
    sig = defaultdict(lambda: [0, 0, 0])            # [shared edges, shared IPs, shared accounts]
    for slot, index in enumerate((edge_cases, ip_cases, acc_cases)):
        for cs in index.values():
            for a, b in itertools.combinations(sorted(cs), 2):
                sig[(a, b)][slot] += 1
    score, dev_match = {}, {}
    for (a, b), (e, i, c) in sig.items():
        s = W_EDGE * e + W_IP * i + W_ACC * c
        dev_match[(a, b)] = bool(profile[a] == profile[b] and profile[a] in rare)
        if s > 0 and dev_match[(a, b)]:
            s += W_DEV
        score[(a, b)] = s

    # ---------- 4) choose threshold ----------
    print(f"cases: {n} | linked case pairs (any evidence): {len(score):,}")
    print(f"IPs usable as evidence: {len(ip_cases):,} | edges in 2+ cases: {sum(1 for c in edge_cases.values() if len(c) > 1):,} "
          f"| accounts in 2+ cases: {sum(1 for c in acc_cases.values() if len(c) > 1):,}")
    print("\nthreshold table (link two cases if score >= T):")
    chosen = None
    for T in TEST_SCORES:
        lab = label_components(n, [p for p, s in score.items() if s >= T])
        sizes = sorted(Counter(lab).values(), reverse=True)
        multi = sum(1 for s in sizes if s > 1)
        print(f"  T={T:>4}: groups {len(sizes):4d} | syndicates (2+ cases) {multi:3d} | largest {sizes[0]:4d} | top {sizes[:5]}")
        if chosen is None and sizes[0] <= MAX_BLOB_FRAC * n and multi >= 1:
            chosen = T
    T = args.min_score if args.min_score is not None else (chosen if chosen is not None else TEST_SCORES[-1])
    print(f"\nusing threshold T = {T}" + ("" if args.min_score is not None else " (auto)"))

    # ---------- 5) build syndicates ----------
    pairs = [p for p, s in score.items() if s >= T]
    lab = label_components(n, pairs)
    size = Counter(lab)
    comps = defaultdict(list)
    for i, r in enumerate(lab):
        if size[r] > 1:
            comps[r].append(i)
    ordered = sorted(comps.values(), key=lambda idxs: -sum(info[i]["siphoned"] for i in idxs))
    syn_of = {}
    for k, idxs in enumerate(ordered, 1):
        for i in idxs:
            syn_of[i] = f"SYN-{k:03d}"

    link_rows = []
    for (a, b) in pairs:
        e, i, c = sig[(a, b)]
        link_rows.append(dict(syndicate_id=syn_of[a], case_a=info[a]["case_id"], case_b=info[b]["case_id"],
                              score=score[(a, b)], shared_edges=e, shared_ips=i, shared_accounts=c,
                              device_match=dev_match[(a, b)]))
    links = pd.DataFrame(link_rows, columns=["syndicate_id", "case_a", "case_b", "score", "shared_edges",
                                             "shared_ips", "shared_accounts", "device_match"])

    syn_rows, acc_rows = [], []
    for k, idxs in enumerate(ordered, 1):
        sid = f"SYN-{k:03d}"
        counts = Counter(a for i in idxs for a in info[i]["accounts"])
        banks = Counter()
        for a in counts:
            banks[next(info[i]["bank_of"][a] for i in idxs if a in info[i]["bank_of"])] += 1
        cover = greedy_cover(idxs, info)
        sub = links[links["syndicate_id"] == sid]
        syn_rows.append(dict(
            syndicate_id=sid, cases=len(idxs), accounts=len(counts),
            siphoned=round(sum(info[i]["siphoned"] for i in idxs), 2),
            held=round(sum(info[i]["held"] for i in idxs), 2),
            shared_edges=int(sub["shared_edges"].sum()), shared_ips=int(sub["shared_ips"].sum()),
            shared_accounts=int(sub["shared_accounts"].sum()),
            top_banks=", ".join(f"{b} ({v})" for b, v in banks.most_common(3)),
            priority_accounts=" ".join(f"{a}({g})" for a, g in cover[:10]),
            priority_covers=f"{sum(g for _, g in cover[:10])} of {len(idxs)} cases",
            case_ids=" ".join(info[i]["case_id"] for i in idxs)))
        for a, cnt in counts.most_common():
            c = S.idx.get(a)
            lay = next(info[i]["layer_of"][a] for i in idxs if a in info[i]["layer_of"])
            acc_rows.append(dict(syndicate_id=sid, account=a, layer=lay, cases_in_syndicate=cnt,
                                 bank=next(info[i]["bank_of"][a] for i in idxs if a in info[i]["bank_of"]),
                                 risk=float(S.F["risk"].iat[c]) if c is not None else None))

    syn = pd.DataFrame(syn_rows)
    case_tbl = pd.DataFrame([dict(case_id=d["case_id"], victim=d["victim"], siphoned=d["siphoned"],
                                  syndicate_id=syn_of.get(i, "-")) for i, d in enumerate(info)])
    syn.to_csv(OUT_DIR / "syndicates.csv", index=False)
    case_tbl.to_csv(OUT_DIR / "syndicate_cases.csv", index=False)
    pd.DataFrame(acc_rows).to_csv(OUT_DIR / "syndicate_accounts.csv", index=False)
    links.to_csv(OUT_DIR / "syndicate_links.csv", index=False)

    # ---------- 6) summary ----------
    alone = n - len(syn_of)
    print(f"\nsyndicates: {len(syn)} | cases in a syndicate: {len(syn_of)} | stand-alone cases: {alone}")
    if len(syn):
        print("\ntop syndicates by amount:")
        cols = ["syndicate_id", "cases", "accounts", "siphoned", "shared_edges", "shared_ips", "shared_accounts", "priority_covers"]
        print(syn.head(8)[cols].to_string(index=False))
    print("\nsaved: syndicates.csv, syndicate_cases.csv, syndicate_accounts.csv, syndicate_links.csv in", OUT_DIR)


if __name__ == "__main__":
    main()