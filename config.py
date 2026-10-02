"""Module B settings. Change all thresholds / weights here."""
from pathlib import Path

OUT_DIR = Path(__file__).parent / "backend-data"

# Path to the transactions CSV. By default it is looked up next to this file.
# If data.csv is somewhere else, replace it with the full path, e.g.
# CSV_PATH = Path(r"C:\Users\SAMSUNG\OneDrive\Desktop\Pehra\data.csv")
CSV_PATH = Path(__file__).parent / "data.csv"

BANKS = {
    "SBIN": "State Bank of India",
    "HDFC": "HDFC Bank",
    "ICIC": "ICICI Bank",
    "AXIS": "Axis Bank",
    "KKBK": "Kotak Mahindra Bank",
    "PUNB": "Punjab National Bank",
    "BARB": "Bank of Baroda",
    "IPOS": "India Post Payments Bank",
    "PYTM": "Paytm Payments Bank",
    "AIRP": "Airtel Payments Bank",
}

CFG = dict(
    # ---- markers (from the dataset profile) ----
    foreign_prefixes=("185.", "194."),
    bot_devices=("Web_Emulator", "Linux_Script"),
    rx_task=r"TASK|EARNING",                    # victim -> L1 narration
    rx_settle=r"SETTLEMENT",                    # L1 -> L2 narration
    rx_cash=r"CRYPTO|USDT|BINANCE|WALLET|GATEWAY|OFFSHORE|(?:^|[^A-Z])ATM(?:[^A-Z]|$)",  # cash-out
    rare_tpl_frac=0.005,    # a narration template in <0.5% of rows counts as a "rare" (scam) marker
    max_templates=300,      # if there are more distinct templates than this, the rarity check is disabled (safety)

    # ---- pass-through ----
    big_amt=5000.0,
    min_case_amt=5000.0,  # SOS high-severity case threshold         # smaller transfers are not pass-through candidates (normal p99 ~ 12k, median ~ 900)
    pt_ratio=0.90,          # >= 90% of the inbound amount was forwarded onward
    link_min_ratio=0.50,    # a trace link is created when >= 50% was forwarded onward
    pt_window_s=3600,       # max window for forwarding
    pt_fast_s=900,          # <= 15 min  -> full credit
    pt_mid_s=1800,          # <= 30 min  -> 0.85 credit, above that 0.7
    link_out_min=500.0,     # outgoing transfers smaller than this are ignored in the trace
    link_out_frac=0.002,    # or smaller than 0.2% of the inbound amount are ignored

    # ---- fan-in / fan-out ----
    fan_window_s=1800,
    fanin_full=4,           # 4 large deposits within 30 min = full fan-in signal

    # ---- score weights (total 100) ----
    w_pt=30, w_marker=32, w_fan=8, w_cycle=10, w_nb=20,
    flag_threshold=50,      # risk >= 50 => flagged mule
    ring_min_risk=30,
    cycle_max_size=8,
    link_edge_needs_marker=True,   # neighbour/cycle/ring links only between marked edges or accounts that have markers

    # ---- trace ----
    trace_hops=4,
    trace_topk=30,
    trace_max_edges=5000,
    freeze_min=1.0,         # accounts holding less than this (Rs) are left out of the freeze list
)