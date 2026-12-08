from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware

from config import OUT_DIR
from flowtrace import FlowStore, trace, account_view, ring_view

# Module A — DuckDB ingestion + indexed account search
from abhedya_ingest import connect, account_flow


app = FastAPI(title="PEHRA Forensics API")


# =========================================================
# CORS
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://pehra.pages.dev",
        "https://3208ad91.pehra.pages.dev",
        "https://a6d8271c.pehra.pages.dev",
        "https://928f60fc.pehra.pages.dev",
        "https://cbe9e9d9.pehra.pages.dev",
        "https://85475a2e.pehra.pages.dev",
        "https://pehra-six.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =========================================================
# PATHS
# =========================================================

BASE_DIR = Path(__file__).resolve().parent

DUCKDB_FILE = BASE_DIR / "abhedya.duckdb"
OUT = Path(OUT_DIR)
CASES_FILE = OUT / "cases.csv"


# =========================================================
# DATASTORE — MODULE B/C/D
# =========================================================

try:
    store = FlowStore()
    print("PEHRA DATASTORE LOADED")
except Exception as e:
    store = None
    print("DATASTORE LOAD FAILED:", e)


# =========================================================
# DATASTORE — MODULE A / DUCKDB
# =========================================================

try:
    if DUCKDB_FILE.exists():
        duckdb_conn = connect(
            str(DUCKDB_FILE),
            read_only=True,
        )
        print("PEHRA DUCKDB LOADED")
    else:
        duckdb_conn = None
        print("DUCKDB FILE NOT FOUND:", DUCKDB_FILE)

except Exception as e:
    duckdb_conn = None
    print("DUCKDB LOAD FAILED:", e)


# =========================================================
# HELPERS
# =========================================================

def require_store():
    if store is None:
        raise HTTPException(
            status_code=503,
            detail="PEHRA datastore is not loaded",
        )


def require_duckdb():
    if duckdb_conn is None:
        raise HTTPException(
            status_code=503,
            detail="PEHRA DuckDB database is not loaded",
        )


def to_records(df):
    """
    Convert pandas DataFrame to JSON-safe records.
    NaN values become None.
    """
    return (
        df.astype(object)
        .where(df.notna(), None)
        .to_dict("records")
    )


def read_out(name, limit=None):
    """
    Read one analysis output CSV from ./out.
    """
    path = OUT / name

    if not path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"{name} not found",
        )

    df = pd.read_csv(path)

    if limit is not None:
        df = df.head(limit)

    return to_records(df)


def load_cases():
    if not CASES_FILE.exists():
        raise HTTPException(
            status_code=503,
            detail="Case database is not available",
        )

    try:
        return pd.read_csv(CASES_FILE)

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to read case database: {e}",
        )


# =========================================================
# ROOT
# =========================================================

@app.get("/")
def root():
    return {
        "service": "PEHRA Forensics API",
        "status": "online",
        "modules": {
            "module_a_duckdb": duckdb_conn is not None,
            "module_b_detection": store is not None,
            "module_c_trace": store is not None,
            "module_d_case_evidence": store is not None,
        },
        "endpoints": [
            "/health",
            "/stats",
            "/flagged",
            "/victims",
            "/trace/{account}",
            "/account/{account}",
            "/ring/{account}",
            "/case/{account}",
            "/cases",
            "/shared",
            "/banks",
            "/recovery",
            "/evaluation",
            "/sensitivity",
            "/ml/review",
            "/account-flow/{account}",
        ],
    }


# =========================================================
# HEALTH
# =========================================================

@app.get("/health")
def health():
    files = [
        "cases.csv",
        "shared_accounts.csv",
        "bank_freeze.csv",
        "recovery_summary.csv",
        "evaluation.csv",
        "sensitivity.csv",
        "ml_review_queue.csv",
    ]

    return {
        "status": "healthy",
        "duckdb": duckdb_conn is not None,
        "flowstore": store is not None,
        "files": {
            f: (OUT / f).exists()
            for f in files
        },
    }


# =========================================================
# DASHBOARD STATS
# =========================================================

@app.get("/stats")
def stats():
    """
    Headline statistics for PEHRA Command Center.
    """

    require_store()

    F = store.F

    flagged_df = F[F["flag"]]

    return {
        "accounts": int(len(F)),
        "flagged": int(len(flagged_df)),
        "by_role": {
            str(k): int(v)
            for k, v in flagged_df["role"]
            .value_counts()
            .items()
        },
        "victims": int(len(store.victims)),
        "total_victim_amount": (
            float(store.victims["total_amount"].sum())
            if len(store.victims)
            else 0.0
        ),
    }


# =========================================================
# FLAGGED ACCOUNTS
# =========================================================

FLAGGED_COLS = [
    "acc",
    "bank",
    "risk",
    "role",
    "ring_id",
    "pt_hits",
    "pt_amt",
    "in_cnt",
    "out_cnt",
    "in_amt",
    "out_amt",
    "reasons",
]


@app.get("/flagged")
def flagged(
    role: str = "",
    q: str = "",
    min_risk: float = 50.0,
    limit: int = Query(100, le=1000),
    offset: int = 0,
):
    """
    Suspicious/flagged account intelligence.
    """

    require_store()

    df = store.F[
        store.F["risk"] >= min_risk
    ]

    if role:
        df = df[
            df["role"] == role.upper()
        ]

    if q:
        hit = (
            df["acc"]
            .astype(str)
            .str.contains(
                q.upper(),
                regex=False,
            )
            |
            df["bank"]
            .astype(str)
            .str.contains(
                q,
                case=False,
                regex=False,
            )
        )

        df = df[hit]

    df = df.sort_values(
        "risk",
        ascending=False,
    )

    available_cols = [
        c for c in FLAGGED_COLS
        if c in df.columns
    ]

    return {
        "total": int(len(df)),
        "rows": to_records(
            df.iloc[
                offset:offset + limit
            ][available_cols]
        ),
    }


# =========================================================
# VICTIMS
# =========================================================

@app.get("/victims")
def victims(
    limit: int = Query(
        500,
        le=5000,
    )
):
    """
    Victim candidates / investigation entry points.
    """

    require_store()

    return {
        "total": int(len(store.victims)),
        "rows": to_records(
            store.victims.head(limit)
        ),
    }


# =========================================================
# TRACE — MODULE B/C
# =========================================================

@app.get("/trace/{account}")
def get_trace(
    account: str,
    hops: int = 4,
):
    """
    Full money trail for a victim/account.

    Default:
        4 hops
    """

    require_store()

    account = account.strip().upper()

    if hops < 1:
        hops = 1

    if hops > 4:
        hops = 4

    result = trace(
        store,
        account,
        max_hops=hops,
    )

    if not result.get("ok"):
        raise HTTPException(
            status_code=404,
            detail=result.get(
                "error",
                "Trace failed",
            ),
        )

    return result


# =========================================================
# ACCOUNT INTELLIGENCE
# =========================================================

@app.get("/account/{account}")
def get_account(account: str):

    require_store()

    account = account.strip().upper()

    result = account_view(
        store,
        account,
    )

    if result is None:
        raise HTTPException(
            status_code=404,
            detail=f"Account {account} not found",
        )

    return result


# =========================================================
# RING NETWORK
# =========================================================

@app.get("/ring/{account}")
def get_ring(account: str):

    require_store()

    account = account.strip().upper()

    result = ring_view(
        store,
        account,
    )

    if result is None:
        raise HTTPException(
            status_code=404,
            detail=f"Account {account} not found",
        )

    return result


# =========================================================
# MODULE A — ACCOUNT HISTORICAL FLOW
# =========================================================

@app.get("/account-flow/{account}")
def get_account_flow(
    account: str,
    limit: int = 200,
):
    """
    Indexed historical account transaction search
    through DuckDB.
    """

    require_duckdb()

    account = account.strip().upper()

    if not account:
        raise HTTPException(
            status_code=400,
            detail="Account ID cannot be empty",
        )

    limit = max(1, min(limit, 1000))

    try:
        result = account_flow(
            duckdb_conn,
            account,
            limit=limit,
        )

        if not result:
            raise HTTPException(
                status_code=404,
                detail=f"Account {account} not found",
            )

        return {
            "ok": True,
            "account": account,
            "source": "Module A / DuckDB",
            "limit": limit,
            "result": result,
        }

    except HTTPException:
        raise

    except Exception as e:
        print(
            "ACCOUNT FLOW ERROR:",
            e,
        )

        raise HTTPException(
            status_code=500,
            detail=f"Unable to query account history: {e}",
        )


# =========================================================
# CASE EVIDENCE
# =========================================================

@app.get("/case/{account}")
def get_case(account: str):

    require_store()

    account = account.strip().upper()

    cases_df = load_cases()

    if "victim" not in cases_df.columns:
        raise HTTPException(
            status_code=500,
            detail="cases.csv does not contain victim column",
        )

    match = cases_df[
        cases_df["victim"]
        .astype(str)
        .str.upper()
        == account
    ]

    if match.empty:
        raise HTTPException(
            status_code=404,
            detail=f"No case found for victim {account}",
        )

    row = match.iloc[0]

    result = trace(
        store,
        account,
        max_hops=4,
    )

    if not result.get("ok"):
        raise HTTPException(
            status_code=404,
            detail=result.get(
                "error",
                "Unable to build case trace",
            ),
        )

    def num(key, default=0):
        value = row.get(
            key,
            default,
        )

        try:
            return float(value)
        except Exception:
            return default

    def integer(key, default=0):
        value = row.get(
            key,
            default,
        )

        try:
            return int(value)
        except Exception:
            return default

    return {
        "case": {
            "case_id": str(
                row.get(
                    "case_id",
                    "",
                )
            ),
            "victim": str(
                row.get(
                    "victim",
                    account,
                )
            ),
            "siphoned": num(
                "siphoned"
            ),
            "first_transfer": str(
                row.get(
                    "first_transfer",
                    "",
                )
            ),
            "last_transfer": str(
                row.get(
                    "last_transfer",
                    "",
                )
            ),
            "accounts_in_trail": integer(
                "accounts_in_trail"
            ),
            "transactions": integer(
                "transactions"
            ),
            "L1": integer("L1"),
            "L2": integer("L2"),
            "L3": integer("L3"),
            "sub_rings": integer(
                "sub_rings"
            ),
            "total_to_freeze": num(
                "total_to_freeze"
            ),
        },
        "trace": result,
        "freeze_list": result.get(
            "freeze_list",
            [],
        ),
    }


# =========================================================
# ALL CASES
# =========================================================

@app.get("/cases")
def cases():
    """
    One row per generated victim case.
    """

    return {
        "rows": read_out(
            "cases.csv"
        )
    }


# =========================================================
# SHARED ACCOUNTS
# =========================================================

@app.get("/shared")
def shared(
    limit: int = Query(
        100,
        le=1000,
    )
):
    """
    Accounts appearing in multiple cases.
    """

    return {
        "rows": read_out(
            "shared_accounts.csv",
            limit,
        )
    }


# =========================================================
# BANK FREEZE
# =========================================================

@app.get("/banks")
def banks():
    """
    Bank-wise freeze intelligence.
    """

    return {
        "rows": read_out(
            "bank_freeze.csv"
        )
    }


# =========================================================
# RECOVERY
# =========================================================

@app.get("/recovery")
def recovery():
    """
    Siphoned vs currently held amounts.
    """

    path = OUT / "recovery_summary.csv"

    if not path.exists():
        raise HTTPException(
            status_code=404,
            detail="recovery_summary.csv not found",
        )

    R = pd.read_csv(path)

    return {
        "cases": int(len(R)),
        "siphoned": float(
            R["siphoned"].sum()
        ),
        "held": float(
            R["held"].sum()
        ),
        "held_L1": float(
            R["held_L1"].sum()
        ),
        "held_L2": float(
            R["held_L2"].sum()
        ),
        "held_L3": float(
            R["held_L3"].sum()
        ),
        "note": (
            "Held is an upper bound; "
            "L3 money may already be withdrawn."
        ),
    }


# =========================================================
# EVALUATION
# =========================================================

@app.get("/evaluation")
def evaluation():
    return {
        "note": (
            "Labels are narration-based proxies, "
            "not ground truth."
        ),
        "rows": read_out(
            "evaluation.csv"
        ),
    }


# =========================================================
# SENSITIVITY
# =========================================================

@app.get("/sensitivity")
def sensitivity():
    return {
        "rows": read_out(
            "sensitivity.csv"
        )
    }


# =========================================================
# ML REVIEW
# =========================================================

@app.get("/ml/review")
def ml_review(
    limit: int = Query(
        200,
        le=1000,
    )
):
    """
    Accounts suspected by ML but not flagged
    by deterministic rules.
    """

    return {
        "rows": read_out(
            "ml_review_queue.csv",
            limit,
        )
    }
# ---------- syndicates ----------

@app.get("/syndicates")
def syndicates():
    path = OUT / "syndicates.csv"
    if not path.exists():
        raise HTTPException(
            status_code=404,
            detail="syndicates.csv not found - run python3 syndicates.py first"
        )
    return {"rows": to_records(pd.read_csv(path))}


@app.get("/syndicates/{sid}")
def syndicate_detail(sid: str):
    sid = sid.upper()

    syn_path = OUT / "syndicates.csv"
    cases_path = OUT / "syndicate_cases.csv"
    accounts_path = OUT / "syndicate_accounts.csv"
    links_path = OUT / "syndicate_links.csv"

    if not syn_path.exists():
        raise HTTPException(
            status_code=404,
            detail="syndicates.csv not found"
        )

    syn_df = pd.read_csv(syn_path)

    row = syn_df[
        syn_df["syndicate_id"].astype(str).str.upper() == sid
    ]

    if row.empty:
        raise HTTPException(
            status_code=404,
            detail=f"Syndicate {sid} not found"
        )

    syn = row.iloc[0].to_dict()

    def read_filtered(path):
        if not path.exists():
            return []

        df = pd.read_csv(path)

        if "syndicate_id" not in df.columns:
            return []

        df = df[
            df["syndicate_id"].astype(str).str.upper() == sid
        ]

        return to_records(df)

    return {
        "syndicate": syn,
        "cases": read_filtered(cases_path),
        "accounts": read_filtered(accounts_path),
        "links": read_filtered(links_path),
    }


# =========================================================
# MODULE D — CASE DIARY / BANK FREEZE NOTICES
# =========================================================

@app.post("/notices/{victim}")
def generate_notices(victim: str):
    """
    Generate the complete Module D notice bundle for a victim:
    case diary + bank-wise freeze notices + ZIP + evidence registry.
    """
    from notices import notice_bundle

    victim = victim.strip()

    try:
        result = trace(FlowStore(OUT), victim)
    except Exception as e:
        raise HTTPException(
            status_code=404,
            detail=f"Unable to trace {victim}: {e}"
        )

    if not result:
        raise HTTPException(
            status_code=404,
            detail=f"No trace found for {victim}"
        )

    notice_root = OUT / "notices" / victim
    notice_root.mkdir(parents=True, exist_ok=True)

    try:
        bundle = notice_bundle(result, notice_root)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Notice generation failed: {e}"
        )

    return {
        "status": "generated",
        "victim": victim,
        "directory": str(notice_root),
        "bundle": bundle,
    }


@app.get("/notices/{victim}")
def get_notice_files(victim: str):
    """List generated notice PDFs and ZIP bundle for a victim."""
    notice_root = OUT / "notices" / victim

    if not notice_root.exists():
        raise HTTPException(
            status_code=404,
            detail="No notices generated for this victim"
        )

    files = []
    for p in sorted(notice_root.iterdir()):
        if p.is_file() and p.suffix.lower() in {".pdf", ".zip"}:
            files.append({
                "name": p.name,
                "type": p.suffix.lower().lstrip("."),
                "url": f"/notices/{victim}/file/{p.name}",
            })

    return {
        "victim": victim,
        "files": files,
    }


@app.get("/notices/{victim}/file/{filename}")
def download_notice(victim: str, filename: str):
    """Serve a generated Module D PDF/ZIP."""
    notice_root = (OUT / "notices" / victim).resolve()
    requested = (notice_root / filename).resolve()

    # Prevent path traversal.
    if notice_root not in requested.parents:
        raise HTTPException(status_code=400, detail="Invalid file path")

    if not requested.exists() or not requested.is_file():
        raise HTTPException(
            status_code=404,
            detail="Notice file not found"
        )

    if requested.suffix.lower() not in {".pdf", ".zip"}:
        raise HTTPException(
            status_code=400,
            detail="Only PDF and ZIP notice files are available"
        )

    return FileResponse(
        requested,
        filename=requested.name,
    )



# =========================================================
# SOS — REAL-TIME / REPLAY ALERTS
# =========================================================

@app.get("/sos/alerts")
def sos_alerts(
    limit: int = Query(100, ge=1, le=1000)
):
    """Read SOS alerts generated by monitor.py."""
    import sqlite3

    db_path = OUT / "sos.db"

    if not db_path.exists():
        return {
            "alerts": [],
            "total": 0,
            "status": "no_alert_database"
        }

    db = sqlite3.connect(str(db_path))
    db.row_factory = sqlite3.Row

    rows = db.execute(
        """
        SELECT
            id, ts, ts_text, type, severity, score,
            account, counterparty, amount, txn_id,
            reasons, status, created_wall
        FROM alerts
        ORDER BY id DESC
        LIMIT ?
        """,
        (limit,)
    ).fetchall()

    total = db.execute(
        "SELECT COUNT(*) FROM alerts"
    ).fetchone()[0]

    db.close()

    return {
        "alerts": [dict(row) for row in rows],
        "total": total,
        "status": "operational"
    }

