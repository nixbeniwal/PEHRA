#!/usr/bin/env python3
"""
Operation Abhedya-Chakra | Module A
High-throughput ingestion, normalization and instant search (DuckDB, fully offline).

Usage:
  python abhedya_ingest.py ingest  data.csv  [--db abhedya.duckdb] [--no-index] [--memory-limit 8GB]
  python abhedya_ingest.py query   ACCOUNT   [--db abhedya.duckdb] [--limit 200]
  python abhedya_ingest.py bench   [--db abhedya.duckdb] [--n 30]

Import for Modules B-D:
  from abhedya_ingest import connect, account_flow
"""
import argparse
import json
import os
import platform
import statistics
import sys
import time

import duckdb

# --------------------------------------------------------------------------
# Configuration (edit here, not in SQL)
# --------------------------------------------------------------------------
BANKS = {
    "SBIN": "State Bank of India", "HDFC": "HDFC Bank", "ICIC": "ICICI Bank",
    "UTIB": "Axis Bank", "KKBK": "Kotak Mahindra Bank", "PUNB": "Punjab National Bank",
    "BARB": "Bank of Baroda", "CNRB": "Canara Bank", "YESB": "Yes Bank",
    "IDFB": "IDFC First Bank", "INDB": "IndusInd Bank", "FDRL": "Federal Bank",
    "IDIB": "Indian Bank", "PYTM": "Paytm Payments Bank", "AIRP": "Airtel Payments Bank",
}
FOREIGN_IP_REGEX = r"^(185|194)\."          # foreign proxy ranges from the problem statement
SUSPICIOUS_DEVICES = ("WEB_EMULATOR", "LINUX_SCRIPT")
VALID_MODES = ("UPI", "IMPS", "NEFT", "RTGS")
ACCT_REGEX = r"^[A-Z]{4}[0-9]{8}$"          # matches the real dataset (e.g. KKBK10000000)
IFSC_REGEX = r"^[A-Z]{4}0[A-Z0-9]{6}$"

CSV_COLUMNS = {
    "Transaction_ID": "VARCHAR", "Sender_Account": "VARCHAR", "Receiver_Account": "VARCHAR",
    "Sender_IFSC": "VARCHAR", "Receiver_IFSC": "VARCHAR", "Amount": "DECIMAL(18,2)",
    "Timestamp": "TIMESTAMP", "Payment_Mode": "VARCHAR", "Narration": "VARCHAR",
    "IP_Address": "VARCHAR", "Device_Type": "VARCHAR",
}


def peak_mem_mb():
    """Peak process memory in MB (works on Windows, Linux, macOS)."""
    try:
        import resource  # Linux / macOS only
        r = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return r / (1024 * 1024) if platform.system() == "Darwin" else r / 1024
    except ImportError:
        pass
    try:
        import psutil  # Windows: peak working set
        mi = psutil.Process().memory_info()
        return getattr(mi, "peak_wset", mi.rss) / (1024 * 1024)
    except ImportError:
        return -1  # unknown


def connect(db="abhedya.duckdb", read_only=False, memory_limit=None):
    con = duckdb.connect(db, read_only=read_only)
    if memory_limit:
        con.execute(f"SET memory_limit='{memory_limit}'")
    return con


def rows(con, sql, params=None):
    cur = con.execute(sql, params or [])
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


# --------------------------------------------------------------------------
# Ingestion
# --------------------------------------------------------------------------
def ingest(csv_path, db, build_index=True, memory_limit="8GB"):
    if os.path.exists(db):
        os.remove(db)
    tmp = db + ".tmp"
    os.makedirs(tmp, exist_ok=True)
    con = connect(db, memory_limit=memory_limit)
    con.execute(f"SET temp_directory='{tmp}'")
    t_all = time.perf_counter()
    timings = {}

    def step(name, sql):
        t = time.perf_counter()
        con.execute(sql)
        timings[name] = round(time.perf_counter() - t, 2)
        print(f"  [{timings[name]:>6.2f}s] {name}")

    if not os.path.isfile(csv_path):
        sys.exit(f"CSV not found: {csv_path}\nGive the full path, e.g. C:/Users/you/Downloads/data.csv")
    csv_path = os.path.abspath(csv_path).replace("\\", "/").replace("'", "''")
    print(f"Ingesting {csv_path} -> {db}")

    con.execute("CREATE TABLE dim_bank(prefix VARCHAR, bank_name VARCHAR)")
    con.executemany("INSERT INTO dim_bank VALUES (?, ?)", list(BANKS.items()))

    cols = ", ".join(f"'{k}': '{v}'" for k, v in CSV_COLUMNS.items())
    dev_list = ", ".join(f"'{d}'" for d in SUSPICIOUS_DEVICES)
    mode_list = ", ".join(f"'{m}'" for m in VALID_MODES)

    # Streamed, parallel CSV scan -> normalized, time-sorted columnar table.
    # Sorting by ts gives zone-map pruning for the temporal playback slider (Module C).
    step("load + normalize", f"""
    CREATE TABLE txn AS
    WITH raw AS (
      SELECT
        upper(trim(Transaction_ID))  AS txn_id,
        upper(trim(Sender_Account))  AS sender_acct,
        upper(trim(Receiver_Account)) AS receiver_acct,
        upper(trim(Sender_IFSC))     AS sender_ifsc,
        upper(trim(Receiver_IFSC))   AS receiver_ifsc,
        Amount                       AS amount,
        Timestamp                    AS ts,
        CASE WHEN upper(trim(Payment_Mode)) IN ({mode_list})
             THEN upper(trim(Payment_Mode)) ELSE 'OTHER' END AS payment_mode,
        trim(Narration)              AS narration,
        trim(IP_Address)             AS ip,
        trim(Device_Type)            AS device
      FROM read_csv('{csv_path}', header=true, columns={{{cols}}},
                    timestampformat='%Y-%m-%d %H:%M:%S', ignore_errors=true)
    )
    SELECT
      r.*,
      left(sender_ifsc, 4)   AS sender_bank_code,
      left(receiver_ifsc, 4) AS receiver_bank_code,
      coalesce(bs.bank_name, left(sender_ifsc, 4))   AS sender_bank,
      coalesce(br.bank_name, left(receiver_ifsc, 4)) AS receiver_bank,
      regexp_matches(sender_acct, '{ACCT_REGEX}') AND regexp_matches(receiver_acct, '{ACCT_REGEX}') AS acct_valid,
      regexp_matches(sender_ifsc, '{IFSC_REGEX}') AND regexp_matches(receiver_ifsc, '{IFSC_REGEX}') AS ifsc_valid,
      CASE WHEN regexp_matches(ip, '{FOREIGN_IP_REGEX}') THEN 'FOREIGN_PROXY'
           WHEN regexp_matches(ip, '^[0-9]{{1,3}}(\\.[0-9]{{1,3}}){{3}}$') THEN 'DOMESTIC'
           ELSE 'INVALID' END AS ip_zone,
      upper(device) IN ({dev_list}) AS suspicious_device,
      split_part(narration, '/', 1) AS narr_rail,
      regexp_matches(upper(narration), 'CRYPTO|USDT|BINANCE|P2P') AS narr_crypto,
      regexp_matches(upper(narration), 'WALLET') AS narr_wallet,
      regexp_matches(upper(narration), 'TASK|EARNING') AS narr_task,
      regexp_matches(upper(narration), 'INTERNAL_SETTLEMENT|SETTLEMENT') AS narr_settlement,
      nullif(regexp_extract(narration, '_([0-9]+)$', 1), '') AS narr_ref_no,
      (sender_acct = receiver_acct) AS is_self_transfer
    FROM raw r
    LEFT JOIN dim_bank bs ON bs.prefix = left(r.sender_ifsc, 4)
    LEFT JOIN dim_bank br ON br.prefix = left(r.receiver_ifsc, 4)
    WHERE txn_id IS NOT NULL AND ts IS NOT NULL AND amount IS NOT NULL
    ORDER BY ts
    """)

    # Cheap per-row risk signals (inputs for Module B's 0-100 index)
    step("add signal count", """
    ALTER TABLE txn ADD COLUMN signal_count TINYINT;
    UPDATE txn SET signal_count =
        (ip_zone = 'FOREIGN_PROXY')::TINYINT + suspicious_device::TINYINT +
        narr_crypto::TINYINT + narr_wallet::TINYINT + narr_task::TINYINT
    """)

    step("account rollup", """
    CREATE TABLE accounts AS
    WITH o AS (
      SELECT sender_acct AS acct, count(*) AS out_cnt, sum(amount) AS out_amt,
             count(DISTINCT receiver_acct) AS out_peers,
             min(ts) AS first_out, max(ts) AS last_out,
             sum(suspicious_device::INT) AS susp_out_cnt,
             sum((ip_zone='FOREIGN_PROXY')::INT) AS foreign_out_cnt
      FROM txn GROUP BY 1),
    i AS (
      SELECT receiver_acct AS acct, count(*) AS in_cnt, sum(amount) AS in_amt,
             count(DISTINCT sender_acct) AS in_peers,
             min(ts) AS first_in, max(ts) AS last_in
      FROM txn GROUP BY 1)
    SELECT acct, left(acct, 4) AS bank_code,
           coalesce(in_cnt,0) AS in_cnt, coalesce(in_amt,0) AS in_amt, coalesce(in_peers,0) AS in_peers,
           coalesce(out_cnt,0) AS out_cnt, coalesce(out_amt,0) AS out_amt, coalesce(out_peers,0) AS out_peers,
           first_in, last_in, first_out, last_out,
           coalesce(susp_out_cnt,0) AS susp_out_cnt, coalesce(foreign_out_cnt,0) AS foreign_out_cnt
    FROM o FULL JOIN i USING (acct)
    """)

    if build_index:
        step("index sender_acct", "CREATE INDEX idx_txn_sender ON txn(sender_acct)")
        step("index receiver_acct", "CREATE INDEX idx_txn_receiver ON txn(receiver_acct)")
        step("index txn_id", "CREATE INDEX idx_txn_id ON txn(txn_id)")
        step("index accounts", "CREATE INDEX idx_acct ON accounts(acct)")

    con.execute("CHECKPOINT")
    total = round(time.perf_counter() - t_all, 2)

    # ---- data-quality + benchmark report ----
    q = rows(con, """
      SELECT count(*) AS rows, count(DISTINCT txn_id) AS distinct_txn_ids,
             sum((NOT acct_valid)::INT) AS bad_accounts, sum((NOT ifsc_valid)::INT) AS bad_ifsc,
             sum(is_self_transfer::INT) AS self_transfers,
             sum((ip_zone='INVALID')::INT) AS bad_ip,
             sum((payment_mode='OTHER')::INT) AS unknown_modes,
             min(ts) AS ts_min, max(ts) AS ts_max,
             min(amount) AS amt_min, max(amount) AS amt_max
      FROM txn""")[0]
    n_acct = con.execute("SELECT count(*) FROM accounts").fetchone()[0]
    report = {
        "rows_loaded": q["rows"], "distinct_accounts": n_acct,
        "total_seconds": total, "target_seconds": 60,
        "meets_60s_target": total <= 60 and q["rows"] >= 2_000_000 or total <= 60,
        "peak_rss_mb": round(peak_mem_mb()), "step_seconds": timings,
        "data_quality": {k: (str(v) if k.startswith(("ts_", "amt_")) else v) for k, v in q.items()},
        "payment_modes": dict(con.execute("SELECT payment_mode, count(*) FROM txn GROUP BY 1").fetchall()),
        "ip_zones": dict(con.execute("SELECT ip_zone, count(*) FROM txn GROUP BY 1").fetchall()),
    }
    with open(db + ".ingest_report.json", "w") as f:
        json.dump(report, f, indent=2, default=str)
    print("\n=== INGEST REPORT ===")
    print(json.dumps(report, indent=2, default=str))
    con.close()
    try:
        os.rmdir(tmp)
    except OSError:
        pass


# --------------------------------------------------------------------------
# Instant account search
# --------------------------------------------------------------------------
def account_flow(con, acct, limit=200, top_peers=15):
    """Complete historical flow of one account. Index lookups, no full scans."""
    acct = acct.strip().upper()
    t0 = time.perf_counter()
    summary = rows(con, "SELECT * FROM accounts WHERE acct = ?", [acct])
    cols = ("txn_id, ts, sender_acct, receiver_acct, sender_bank, receiver_bank, amount, payment_mode, "
            "narration, ip, ip_zone, device, signal_count")
    # UNION ALL of two indexed equality lookups (ART indexes don't help OR predicates)
    timeline = rows(con, f"""
      SELECT * FROM (
        SELECT 'OUT' AS direction, receiver_acct AS counterparty, {cols} FROM txn WHERE sender_acct = ?
        UNION ALL
        SELECT 'IN'  AS direction, sender_acct   AS counterparty, {cols} FROM txn WHERE receiver_acct = ?
      ) ORDER BY ts LIMIT {int(limit)}""", [acct, acct])
    peers = rows(con, f"""
      SELECT counterparty, sum(n) AS txn_count, sum(amt) AS total_amount,
             sum(CASE WHEN d='IN' THEN amt ELSE 0 END) AS received_from,
             sum(CASE WHEN d='OUT' THEN amt ELSE 0 END) AS sent_to
      FROM (
        SELECT 'OUT' AS d, receiver_acct AS counterparty, count(*) AS n, sum(amount) AS amt
          FROM txn WHERE sender_acct = ? GROUP BY 2
        UNION ALL
        SELECT 'IN', sender_acct, count(*), sum(amount) FROM txn WHERE receiver_acct = ? GROUP BY 2
      ) GROUP BY 1 ORDER BY total_amount DESC LIMIT {int(top_peers)}""", [acct, acct])
    ms = (time.perf_counter() - t0) * 1000
    return {"account": acct, "found": bool(summary), "summary": summary[0] if summary else None,
            "top_counterparties": peers, "timeline": timeline, "query_ms": round(ms, 1)}


def bench(db, n=30):
    con = connect(db, read_only=True)
    sample = [r[0] for r in con.execute(
        f"SELECT acct FROM accounts USING SAMPLE {int(n)} ROWS").fetchall()]
    lat = []
    for a in sample:
        lat.append(account_flow(con, a)["query_ms"])
    lat.sort()
    print(f"{len(lat)} random account lookups | p50={statistics.median(lat):.1f} ms | "
          f"p95={lat[int(len(lat) * 0.95) - 1]:.1f} ms | max={lat[-1]:.1f} ms  (target < 1000 ms)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("ingest"); a.add_argument("csv"); a.add_argument("--db", default="abhedya.duckdb")
    a.add_argument("--no-index", action="store_true"); a.add_argument("--memory-limit", default="8GB")
    b = sub.add_parser("query"); b.add_argument("account"); b.add_argument("--db", default="abhedya.duckdb")
    b.add_argument("--limit", type=int, default=200)
    c = sub.add_parser("bench"); c.add_argument("--db", default="abhedya.duckdb"); c.add_argument("--n", type=int, default=30)
    args = ap.parse_args()

    if args.cmd == "ingest":
        ingest(args.csv, args.db, not args.no_index, args.memory_limit)
    elif args.cmd == "query":
        con = connect(args.db, read_only=True)
        print(json.dumps(account_flow(con, args.account, args.limit), indent=2, default=str))
    else:
        bench(args.db, args.n)


if __name__ == "__main__":
    sys.exit(main())
