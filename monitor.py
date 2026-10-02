"""SOS monitor: processes transactions one by one and raises SOS alerts.

Run:
    python monitor.py --replay --speed 0 --fresh     # test: replay the last 24h of data instantly
    python monitor.py --replay --speed 3600          # demo: 1 hour of data per second
    python monitor.py --live                         # run 24x7: reads new transactions from out/inbox.jsonl

Alerts are stored in out/sos.db (tables: alerts, meta).
  VICTIM_IN_PROGRESS : big transfer from a normal account into a known mule account
  LIVE_PASS_THROUGH  : an account forwarded >= 90% of a big deposit within the pass-through window
  FAN_IN             : several big deposits into one account within a short window
  CASH_OUT_FLOW      : cash-out marked transfer (crypto / wallet / ATM) into a known mule

Live mode input: one JSON object per line in out/inbox.jsonl, e.g.
  {"txn_id": "T1", "timestamp": "2026-10-02 10:15:00", "sender": "AAAA00000001",
   "receiver": "BBBB00000002", "amount": 250000, "narration": "...", "device": "Android"}

Limits: account-level rules on the transaction stream. Known-mule status comes from the last
`moduleb.py build` (re-run it to refresh). Replay mode reads out/arrays.npz, which has no
transaction IDs, so alerts show ROW-<n>.
"""
import argparse
import json
import re
import sqlite3
import time
try:
    import winsound
except ImportError:
    winsound = None
from collections import Counter, defaultdict, deque
from pathlib import Path

import numpy as np
import pandas as pd

from config import CFG, OUT_DIR

OUT = Path(OUT_DIR)
DB_PATH = OUT / "sos.db"
INBOX = OUT / "inbox.jsonl"
COOLDOWN_S = 3600            # same alert type for the same account at most once per hour (stream time)
HIGH, MEDIUM = 75, 50        # score cut-offs for severity

RX_TASK = re.compile(CFG["rx_task"], re.I)
RX_SETTLE = re.compile(CFG["rx_settle"], re.I)
RX_CASH = re.compile(CFG["rx_cash"], re.I)


# --------------------------------------------------------------------------------------
# Storage
# --------------------------------------------------------------------------------------
def open_db():
    db = sqlite3.connect(DB_PATH, timeout=30)
    db.execute("""CREATE TABLE IF NOT EXISTS alerts (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, ts_text TEXT, type TEXT, severity TEXT,
        score INTEGER, account TEXT, counterparty TEXT, amount REAL, txn_id TEXT, reasons TEXT,
        status TEXT DEFAULT 'NEW', created_wall TEXT)""")
    db.execute("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)")
    db.commit()
    return db


def set_meta(db, **kv):
    for k, v in kv.items():
        db.execute("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", (k, str(v)))
    db.commit()


def get_meta(db, key, default=None):
    row = db.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row[0] if row else default


# --------------------------------------------------------------------------------------
# Detection engine (state is kept per account, in transaction-time order)
# --------------------------------------------------------------------------------------
class Engine:
    def __init__(self, risk, db):
        self.risk, self.db = risk, db
        self.pend = defaultdict(list)       # account -> unmatched big deposits [t, amount, remaining, forwarded, alerted, txn_id, sender]
        self.big_in = defaultdict(deque)    # account -> times of recent big deposits
        self.last_alert = {}                # (type, account) -> stream time of last alert
        self.counts = Counter()

    def flagged(self, acc):
        return self.risk.get(acc, 0.0) >= CFG["flag_threshold"]

    def alert(self, ev, typ, score, account, counterparty, reasons):
        key = (typ, account)
        last = self.last_alert.get(key)
        if last is not None and ev["t"] - last < COOLDOWN_S:
            return
        self.last_alert[key] = ev["t"]
        score = int(min(score, 100))
        sev = "HIGH" if score >= HIGH else "MEDIUM"
        ts_text = pd.Timestamp(ev["t"], unit="s").strftime("%Y-%m-%d %H:%M:%S")
        self.db.execute(
            "INSERT INTO alerts (ts, ts_text, type, severity, score, account, counterparty, amount, txn_id, reasons, created_wall) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (ev["t"], ts_text, typ, sev, score, account, counterparty, ev["amt"], ev["txn_id"],
             " | ".join(reasons), time.strftime("%Y-%m-%d %H:%M:%S")))
        self.counts[(typ, sev)] += 1
        if sev == "HIGH":
            print(f"[SOS][HIGH] {ts_text} {typ} {account} " f"Rs.{ev['amt']:,.0f} - {reasons[0]}",flush=True)

            if winsound is not None:
                winsound.Beep(1200, 500)
                winsound.Beep(1500, 500)
                winsound.Beep(1200, 500)
            

    def process(self, ev):
        t, s, r, amt = ev["t"], ev["src"], ev["dst"], ev["amt"]
        big, W = CFG["big_amt"], CFG["pt_window_s"]
        marker = ev["task"] or ev["settle"] or ev["cash"]

        # 1) victim in progress: normal account -> known mule
        if amt >= big and self.flagged(r) and not self.flagged(s):
            score = 90 if amt >= CFG["min_case_amt"] else 65
            self.alert(ev, "VICTIM_IN_PROGRESS", score, s, r,
                       [f"Rs. {amt:,.0f} sent to known mule account {r} (risk {self.risk.get(r, 0):.0f})",
                        "freeze the receiving account now to stop onward movement"])

        # 2) cash-out marked transfer into a known mule
        if ev["cash"] and self.flagged(r):
            self.alert(ev, "CASH_OUT_FLOW", 80, r, s,
                       [f"cash-out marked transfer of Rs. {amt:,.0f} into known mule {r}",
                        "money is leaving the banking system"])

        # 3) fan-in: several big deposits in a short window
        if amt >= big:
            dq = self.big_in[r]
            dq.append(t)
            while dq and dq[0] < t - CFG["fan_window_s"]:
                dq.popleft()
            if len(dq) >= CFG["fanin_full"]:
                self.alert(ev, "FAN_IN", 55 + (15 if self.flagged(r) else 0), r, s,
                           [f"{len(dq)} big deposits into {r} within {CFG['fan_window_s'] // 60} min"])

        # 4) live pass-through: register the deposit, then match onward transfers of the sender
        if amt >= big or (marker and amt >= CFG["link_out_min"]):
            lst = self.pend[r]
            lst.append([t, amt, amt, 0.0, False, ev["txn_id"], s])
            if len(lst) > 50:
                lst[:] = [x for x in lst if x[2] > 1e-6 and x[0] >= t - W]
        lst = self.pend.get(s)
        if lst and amt >= CFG["link_out_min"]:
            lst[:] = [x for x in lst if x[2] > 1e-6 and x[0] >= t - W]
            rem = amt
            while rem > 1e-6 and lst:
                e = max(lst, key=lambda x: x[2])           # biggest unspent deposit first (same as moduleb)
                take = min(e[2], rem)
                e[2] -= take
                e[3] += take
                rem -= take
                if not e[4] and e[3] >= CFG["pt_ratio"] * e[1]:
                    e[4] = True
                    delay = t - e[0]
                    score = 60 + (20 if delay <= CFG["pt_fast_s"] else 0) + (15 if self.flagged(s) or self.flagged(e[6]) else 0)
                    self.alert(ev, "LIVE_PASS_THROUGH", score, s, r,
                               [f"{s} received Rs. {e[1]:,.0f} (txn {e[5]}) and forwarded {e[3] / e[1]:.0%} within {delay / 60:.0f} min",
                                f"latest onward transfer to {r}"])
                lst[:] = [x for x in lst if x[2] > 1e-6]


# --------------------------------------------------------------------------------------
# Event sources
# --------------------------------------------------------------------------------------
def heartbeat(db, mode, processed, stream_t):
    set_meta(db, heartbeat=time.time(), mode=mode, processed=processed,
             stream_time=pd.Timestamp(stream_t, unit="s").strftime("%Y-%m-%d %H:%M:%S") if stream_t else "")


def replay(engine, db, F, hours, speed):
    z = np.load(OUT / "arrays.npz")
    t_all = z["t"]
    end = int(t_all.max())
    lo = int(np.searchsorted(t_all, end - int(hours * 3600), side="left"))
    accs = F["acc"].tolist()
    S, D = z["src"][lo:].tolist(), z["dst"][lo:].tolist()
    A, T = z["amt"][lo:].tolist(), t_all[lo:].tolist()
    FT, FS, FC = z["f_task"][lo:].tolist(), z["f_settle"][lo:].tolist(), z["f_cash"][lo:].tolist()
    n = len(T)
    span_h = (T[-1] - T[0]) / 3600 if n else 0
    print(f"replaying {n:,} transactions covering {span_h:.1f} h" + (f" at {speed}x speed" if speed else " (no delay)"))
    set_meta(db, started=time.time())
    wall0, t0, last_beat = time.time(), T[0], 0.0
    for i in range(n):
        if speed > 0:
            wait = wall0 + (T[i] - t0) / speed - time.time()
            if wait > 0:
                time.sleep(wait)
        engine.process(dict(t=int(T[i]), src=accs[S[i]], dst=accs[D[i]], amt=float(A[i]), txn_id=f"ROW-{lo + i}",
                            task=bool(FT[i]), settle=bool(FS[i]), cash=bool(FC[i])))
        if i % 500 == 0 or i == n - 1:
            db.commit()
            if time.time() - last_beat > 2:
                heartbeat(db, "replay", i + 1, T[i])
                last_beat = time.time()
    db.commit()
    heartbeat(db, "replay-finished", n, T[-1])
    return n


def to_event(obj):
    """Convert one JSON inbox line into an engine event."""
    narr = str(obj.get("narration") or "")
    dev = str(obj.get("device") or "")
    ts = obj.get("timestamp")
    t = int(pd.Timestamp(ts).timestamp()) if ts else int(time.time())
    return dict(t=t, src=str(obj["sender"]).strip().upper(), dst=str(obj["receiver"]).strip().upper(),
                amt=float(obj["amount"]), txn_id=str(obj.get("txn_id") or f"LIVE-{t}"),
                task=bool(RX_TASK.search(narr)),
                settle=bool(RX_SETTLE.search(narr)) or dev == "Web_Emulator",
                cash=bool(RX_CASH.search(narr)) or dev == "Linux_Script")


def live(engine, db):
    pos = int(get_meta(db, "inbox_pos", 0))
    processed, stream_t = 0, 0
    print(f"live mode: watching {INBOX}  (Ctrl+C to stop)", flush=True)
    while True:
        if INBOX.exists():
            with open(INBOX, "rb") as f:
                f.seek(pos)
                while True:
                    line = f.readline()
                    if not line or not line.endswith(b"\n"):
                        break                          # nothing new, or a half-written line: wait
                    pos = f.tell()
                    try:
                        ev = to_event(json.loads(line))
                    except (ValueError, KeyError, TypeError) as e:
                        print("skipped bad inbox line:", e)
                        continue
                    engine.process(ev)
                    processed += 1
                    stream_t = ev["t"]
            db.commit()
            set_meta(db, inbox_pos=pos)
        heartbeat(db, "live", processed, stream_t)
        time.sleep(1)


def summary(db):
    rows = db.execute("SELECT type, severity, COUNT(*) FROM alerts GROUP BY type, severity ORDER BY type, severity").fetchall()
    print("\n=== SOS SUMMARY ===")
    total = db.execute("SELECT COUNT(*), COUNT(DISTINCT account) FROM alerts").fetchone()
    print(f"alerts: {total[0]:,} | distinct accounts: {total[1]:,}")
    for typ, sev, k in rows:
        print(f"  {typ:20s} {sev:7s} {k:6,d}")
    vp = {r[0] for r in db.execute("SELECT DISTINCT account FROM alerts WHERE type='VICTIM_IN_PROGRESS'")}
    try:
        known = set(pd.read_pickle(OUT / "victims.pkl")["acc"])
        print(f"victim alerts: {len(vp)} accounts | of them already in victim_candidates: {len(vp & known)}")
    except Exception:
        pass
    print("\nlatest HIGH alerts:")
    for r in db.execute("SELECT ts_text, type, account, amount, reasons FROM alerts WHERE severity='HIGH' ORDER BY id DESC LIMIT 5"):
        print(f"  {r[0]}  {r[1]:19s} {r[2]:14s} Rs.{r[3]:>12,.0f}  {r[4][:90]}")


def main():
    ap = argparse.ArgumentParser()
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--replay", action="store_true", help="replay the last N hours of the dataset")
    mode.add_argument("--live", action="store_true", help="watch out/inbox.jsonl 24x7")
    ap.add_argument("--hours", type=float, default=24, help="replay window in hours (default 24)")
    ap.add_argument("--speed", type=float, default=3600, help="replay speed factor; 0 = no delay (default 3600)")
    ap.add_argument("--fresh", action="store_true", help="delete old alerts before starting")
    a = ap.parse_args()

    F = pd.read_pickle(OUT / "acc.pkl")
    risk = dict(zip(F["acc"], F["risk"].astype(float)))
    db = open_db()
    if a.fresh:
        db.execute("DELETE FROM alerts")
        db.execute("DELETE FROM meta WHERE key = 'inbox_pos'")
        db.commit()
    engine = Engine(risk, db)
    print(f"known accounts: {len(risk):,} | flagged (risk >= {CFG['flag_threshold']}): {sum(v >= CFG['flag_threshold'] for v in risk.values()):,}")
    t0 = time.time()
    try:
        if a.replay:
            n = replay(engine, db, F, a.hours, a.speed)
            print(f"done: {n:,} transactions in {time.time() - t0:.1f}s")
            summary(db)
        else:
            live(engine, db)
    except KeyboardInterrupt:
        db.commit()
        print("\nstopped.")
        summary(db)


if __name__ == "__main__":
    main()