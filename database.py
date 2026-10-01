import duckdb
con = duckdb.connect()
F = "data.csv"   
con.execute(f"CREATE VIEW t AS SELECT * FROM read_csv('{F}', header=true, sample_size=-1)")

def show(title, q):
    print(f"\n=== {title} ===")
    print(con.execute(q).df().to_string(index=False))

show("columns", "DESCRIBE t")
show("first 8 rows", "SELECT * FROM t LIMIT 8")
show("rows / unique txn ids / accounts / time range", """
 SELECT count(*) n_rows, count(DISTINCT Transaction_ID) uniq_ids,
         count(DISTINCT Sender_Account) senders, count(DISTINCT Receiver_Account) receivers,
         min(Timestamp) t_min, max(Timestamp) t_max FROM t""")
show("nulls", """SELECT count(*) - count(Transaction_ID) id_null,
         count(*) - count(Sender_Account) s_null, count(*) - count(Receiver_Account) r_null,
         count(*) - count(Amount) amt_null, count(*) - count(Narration) narr_null,
         count(*) - count(IP_Address) ip_null, count(*) - count(Device_Type) dev_null FROM t""")
show("amount stats", """SELECT min(Amount) mn, quantile_cont(Amount,0.5) med,
         quantile_cont(Amount,0.99) p99, max(Amount) mx FROM t""")
show("payment mode", "SELECT Payment_Mode, count(*) c FROM t GROUP BY 1 ORDER BY c DESC")
show("device type", "SELECT Device_Type, count(*) c FROM t GROUP BY 1 ORDER BY c DESC")
show("sender IFSC prefix", "SELECT left(Sender_IFSC,4) p, count(*) c FROM t GROUP BY 1 ORDER BY c DESC")
show("IP first octet (top 25)", """SELECT split_part(IP_Address,'.',1) o1, count(*) c
         FROM t GROUP BY 1 ORDER BY c DESC LIMIT 25""")
show("IP 185/194 by device", """SELECT Device_Type, count(*) c FROM t
         WHERE IP_Address LIKE '185.%' OR IP_Address LIKE '194.%' GROUP BY 1 ORDER BY c DESC""")
show("narration top 60", "SELECT Narration, count(*) c FROM t GROUP BY 1 ORDER BY c DESC LIMIT 60")
show("rare narrations (c<=50) sample", """SELECT Narration, count(*) c FROM t GROUP BY 1
         HAVING c <= 50 ORDER BY c LIMIT 40""")
show("bad account format", r"""SELECT count(*) bad FROM t
         WHERE NOT regexp_matches(Sender_Account, '^[A-Z]{4}[0-9]{8}$')
            OR NOT regexp_matches(Receiver_Account, '^[A-Z]{4}[0-9]{8}$')""")
show("self transfers", "SELECT count(*) self_tx FROM t WHERE Sender_Account = Receiver_Account")
show("top 15 by distinct senders (fan-in)", """SELECT Receiver_Account acc, count(DISTINCT Sender_Account) senders, count(*) txns
         FROM t GROUP BY 1 ORDER BY senders DESC LIMIT 15""")
show("top 15 by distinct receivers (fan-out)", """SELECT Sender_Account acc, count(DISTINCT Receiver_Account) recv, count(*) txns
         FROM t GROUP BY 1 ORDER BY recv DESC LIMIT 15""")
show("pass-through candidates (inbound ke 15 min me outbound)", """
  SELECT count(DISTINCT i.Receiver_Account) accounts_with_fast_forward
  FROM t o ASOF JOIN t i ON o.Sender_Account = i.Receiver_Account AND o.Timestamp >= i.Timestamp
  WHERE date_diff('second', i.Timestamp, o.Timestamp) <= 900""")