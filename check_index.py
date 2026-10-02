import time, duckdb

con = duckdb.connect("abhedya.duckdb", read_only=True)

print("=== 1. INDEXES THAT EXIST (expect 4) ===")
for r in con.execute("SELECT index_name, table_name FROM duckdb_indexes() ORDER BY 1").fetchall():
    print("  ", r)

# pick a real account with a modest number of rows, so the index is eligible
acct, n = con.execute(
    "SELECT acct, out_cnt FROM accounts WHERE out_cnt BETWEEN 5 AND 500 LIMIT 1"
).fetchone()
tid = con.execute("SELECT txn_id FROM txn LIMIT 1").fetchone()[0]
print(f"\nTest account: {acct} ({n} outgoing txns)")

print("\n=== 2. DOES THE QUERY PLAN USE THE INDEX? ===")
for label, sql in [
    ("sender_acct", f"SELECT * FROM txn WHERE sender_acct = '{acct}'"),
    ("receiver_acct", f"SELECT * FROM txn WHERE receiver_acct = '{acct}'"),
    ("txn_id", f"SELECT * FROM txn WHERE txn_id = '{tid}'"),
]:
    plan = "\n".join(str(x[1]) for x in con.execute("EXPLAIN " + sql).fetchall())
    print(f"  {label:14} index used: {'INDEX' in plan.upper()}")

print("\n=== 3. SPEED: INDEXED LOOKUP vs FULL SCAN ===")
def timeit(sql):
    t = time.perf_counter(); con.execute(sql).fetchall()
    return (time.perf_counter() - t) * 1000
timeit(f"SELECT * FROM txn WHERE sender_acct = '{acct}'")  # warm-up
print(f"  indexed lookup : {timeit(f'SELECT * FROM txn WHERE sender_acct = ' + repr(acct)):.1f} ms")
print(f"  forced scan    : {timeit(f'SELECT * FROM txn WHERE lower(sender_acct) = lower(' + repr(acct) + ')'):.1f} ms")