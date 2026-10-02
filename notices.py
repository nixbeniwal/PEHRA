"""Module D - case diary + bank-wise freeze notices, with QR verification codes.

Usage (after `python moduleb.py build`):
    python notices.py SBIN10000294             # separate PDFs: case diary + one per bank + ZIP
    python notices.py SBIN10000294 --combined  # one single PDF (diary + all banks)
Output: out/notices/<victim>/...  (or out/notices/<victim>.pdf)  and  out/notices/registry.json

Anti-hallucination design:
  * No free-text generation: every account number, amount and transaction ID is copied from
    the trace (graph data) into fixed templates.
  * verify() re-reads the finished text and refuses to build a PDF if it contains an account
    number or a Rs. amount that is not present in the trace.

QR / evidence hash:
  * Each PDF has its own hash: the case diary hashes the whole case; a bank requisition hashes
    only that bank's accounts, amounts and transactions (a bank never sees other banks' data).
  * notice ID = first 16 hex chars of the hash; the QR opens <PUBLIC_URL>/verify/<notice ID>.
  * The verify page recomputes the hash from the current trace and compares it, so it shows
    whether the data behind the notice is unchanged. It cannot detect edits made to a printed
    copy; the officer / bank should compare the figures and hash on the page with the paper copy.
  * Set PEHRA_PUBLIC_URL (e.g. http://192.168.1.5:8000) so that the QR works from a phone.

NOTE: notices are DRAFTS for the investigating officer. Station, officer, FIR number,
legal sections and signature must be filled / confirmed by the officer before sending.
"""
import hashlib
import json
import os
import re
import sys
import zipfile
from datetime import date, datetime
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

# ---- fill / confirm these before real use ----
STATION = "____________ Cyber Crime Police Station"
OFFICER = "Investigating Officer: ____________   Designation: ____________"
LEGAL_PRODUCE = "Section 91 of the Code of Criminal Procedure, 1973"      # summons to produce documents / records
LEGAL_FREEZE = "Section 102 of the Code of Criminal Procedure, 1973"      # power to seize / freeze bank accounts

# Base URL written into the QR code (change to the laptop's WiFi address to scan from a phone)
PUBLIC_URL = os.environ.get("PEHRA_PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")
REGISTRY_FILE = "registry.json"

ACC_RX = re.compile(r"\b[A-Z]{4}\d{8}\b")          # account number format seen in the dataset
AMT_RX = re.compile(r"Rs\. [\d,]+\.\d{2}")         # every amount is printed through rs()


def rs(x):
    """Rupee amount as plain text (default PDF fonts have no rupee symbol)."""
    return "Rs. " + format(round(float(x), 2) + 0.0, ",.2f")


def slug(text):
    """File-name friendly version of a bank name."""
    return re.sub(r"[^A-Za-z0-9]+", "_", text).strip("_")


def build_styles():
    ss = getSampleStyleSheet()
    return dict(
        title=ParagraphStyle("t", parent=ss["Title"], fontSize=17, spaceAfter=4),
        h2=ParagraphStyle("h2", parent=ss["Heading2"], fontSize=12, spaceBefore=10, spaceAfter=4),
        body=ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=13),
        cell=ParagraphStyle("c", parent=ss["BodyText"], fontSize=7.5, leading=9),
        note=ParagraphStyle("n", parent=ss["BodyText"], fontSize=8, leading=10, textColor=colors.HexColor("#6b7280")),
    )


# --------------------------------------------------------------------------------------
# Facts derived from the trace
# --------------------------------------------------------------------------------------
def held_by_layer(res):
    """Money still sitting in the trail, split by layer (upper bound)."""
    out = {"L1": 0.0, "L2": 0.0, "L3": 0.0}
    for n in res["freeze_list"]:
        out[n["layer"]] = out.get(n["layer"], 0.0) + n["held"]
    return out


def bank_groups(res):
    """Freeze-list accounts grouped by bank, biggest holder first."""
    g = {}
    for n in res["freeze_list"]:
        g.setdefault(n["bank"], []).append(n)
    return dict(sorted(g.items(), key=lambda kv: -sum(a["held"] for a in kv[1])))


def whitelist(res):
    """Every account number and amount that is allowed to appear in the documents."""
    accs = {n["account"] for n in res["nodes"]} | {res["victim"]}
    vals = [0.0, res["summary"]["total_siphoned"], res["summary"]["total_to_freeze"]]
    for n in res["nodes"]:
        vals += [n["received"], n["forwarded"], n["held"]]
    for e in res["edges"]:
        vals += [e["amount"], e["traced_amount"]]
    vals += list(held_by_layer(res).values())
    vals += [sum(a["held"] for a in v) for v in bank_groups(res).values()]
    return accs, {rs(v) for v in vals}


def verify(res, texts):
    """Guardrail: refuse to continue if any account number or amount is not in the trace."""
    accs, amts = whitelist(res)
    blob = "\n".join(texts)
    used_a, used_m = set(ACC_RX.findall(blob)), set(AMT_RX.findall(blob))
    bad_a, bad_m = sorted(used_a - accs), sorted(used_m - amts)
    if bad_a or bad_m:
        raise ValueError(f"Guardrail failed. Accounts not in graph: {bad_a} | amounts not in graph: {bad_m}")
    return len(used_a), len(used_m)


# --------------------------------------------------------------------------------------
# Evidence hashes + registry (used by the QR verification page)
# --------------------------------------------------------------------------------------
def _sha(payload):
    blob = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def facts_hash(res):
    """SHA-256 of the whole-case facts (used for the case diary)."""
    s = res["summary"]
    return _sha({
        "victim": res["victim"],
        "siphoned": round(float(s["total_siphoned"]), 2),
        "held": round(float(s["total_to_freeze"]), 2),
        "freeze": sorted([n["account"], n["bank"], n["layer"], round(float(n["held"]), 2)] for n in res["freeze_list"]),
        "edges": sorted([e["txn_id"], e["source"], e["target"], round(float(e["amount"]), 2), e["timestamp"]]
                        for e in res["edges"]),
    })


def bank_hash(res, bank):
    """SHA-256 of one bank's facts only: its accounts to freeze and the transactions into them."""
    accts = bank_groups(res).get(bank, [])
    names = {a["account"] for a in accts}
    return _sha({
        "victim": res["victim"], "bank": bank,
        "held": round(sum(a["held"] for a in accts), 2),
        "freeze": sorted([a["account"], a["ifsc"] or "", a["layer"], round(float(a["held"]), 2)] for a in accts),
        "edges": sorted([e["txn_id"], e["source"], e["target"], round(float(e["amount"]), 2), e["timestamp"]]
                        for e in res["edges"] if e["target"] in names),
    })


def recompute(res, rec):
    """Hash of the CURRENT trace for a registry record (scope 'bank' or 'case')."""
    return bank_hash(res, rec["bank"]) if rec.get("scope") == "bank" else facts_hash(res)


def load_registry(folder):
    """Registry of issued notices: {notice_id: record}. `folder` = out/notices."""
    p = Path(folder) / REGISTRY_FILE
    if p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except ValueError:
            return {}
    return {}


def register(res, digest, folder, pdf_name, scope="case", bank=None):
    """Save a notice record once; the first issue time is kept if the notice is regenerated."""
    reg = load_registry(folder)
    nid = digest[:16]
    if nid not in reg:
        if scope == "bank":
            accts = bank_groups(res).get(bank, [])
            siphoned, held, n_acc = None, round(sum(a["held"] for a in accts), 2), len(accts)
        else:
            siphoned = round(float(res["summary"]["total_siphoned"]), 2)
            held, n_acc = round(float(res["summary"]["total_to_freeze"]), 2), len(res["freeze_list"])
        reg[nid] = dict(victim=res["victim"], scope=scope, bank=bank, hash=digest,
                        created=datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                        siphoned=siphoned, held=held, accounts_to_freeze=n_acc, pdf=pdf_name)
        (Path(folder) / REGISTRY_FILE).write_text(json.dumps(reg, indent=2), encoding="utf-8")
    return nid


# --------------------------------------------------------------------------------------
# Document builder (records every printed text so verify() can check it)
# --------------------------------------------------------------------------------------
class Doc:
    def __init__(self, st):
        self.st, self.el, self.texts = st, [], []

    def p(self, text, style="body", gap=0):
        self.texts.append(re.sub(r"<[^>]+>", " ", text))
        self.el.append(Paragraph(text, self.st[style]))
        if gap:
            self.el.append(Spacer(1, gap))

    def table(self, rows, widths_mm, skip=()):
        """rows[0] is the header. Columns in `skip` (raw data such as transaction IDs / narration)
        are not part of the account/amount check."""
        data = []
        for r, row in enumerate(rows):
            for c, cell in enumerate(row):
                if c not in skip:
                    self.texts.append(str(cell))
            data.append([str(x) for x in row] if r == 0 else [Paragraph(escape(str(x)), self.st["cell"]) for x in row])
        t = Table(data, colWidths=[w * mm for w in widths_mm], repeatRows=1)
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111827")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTSIZE", (0, 0), (-1, 0), 8),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#d1d5db")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f9fafb")]),
            ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]))
        self.el.append(t)

    def qr_block(self, digest):
        """QR code (opens the verification page) next to the notice ID and the full hash."""
        nid = digest[:16]
        url = f"{PUBLIC_URL}/verify/{nid}"
        widget = QrCodeWidget(url)
        x0, y0, x1, y1 = widget.getBounds()
        size = 27 * mm
        qr = Drawing(size, size, transform=[size / (x1 - x0), 0, 0, size / (y1 - y0), 0, 0])
        qr.add(widget)
        lines = [f"<b>Verify this notice:</b> scan the QR code or open {escape(url)}",
                 f"Notice ID: {nid}",
                 f"SHA-256 of the notice data: {digest}",
                 "The page shows whether the data behind this notice is unchanged. Compare the figures on the page "
                 "with this paper copy."]
        self.texts += lines
        paras = [Paragraph(lines[0], self.st["cell"]), Paragraph(lines[1], self.st["cell"]),
                 Paragraph(lines[2], self.st["cell"]), Paragraph(lines[3], self.st["note"])]
        t = Table([[qr, paras]], colWidths=[30 * mm, 150 * mm])
        t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"),
                               ("BOX", (0, 0), (-1, -1), 0.4, colors.HexColor("#d1d5db"))]))
        self.el += [Spacer(1, 10), t]

    def gap(self, h=6):
        self.el.append(Spacer(1, h))

    def page_break(self):
        self.el.append(PageBreak())


def add_diary(d, res, digest):
    """Part A: FIR / case diary (internal document for the police)."""
    s, held = res["summary"], held_by_layer(res)
    ref = f"PEHRA/{res['victim']}/{date.today():%Y%m%d}"
    victim = escape(res["victim"])

    d.p("CASE DIARY", "title")
    d.p(f"Ref: {escape(ref)} | Date: {date.today():%d-%m-%Y} | {escape(STATION)}", "note")
    d.p("FIR No.: ____________ &nbsp;&nbsp; Section(s): ____________ &nbsp;&nbsp; Complainant account: " + victim, "note", 8)

    layers = ", ".join(f"{v['accounts']} at {k}" for k, v in sorted(res["layers"].items()))
    d.p(f"The victim account <b>{victim}</b> sent a total of <b>{rs(s['total_siphoned'])}</b> to suspected mule "
        f"accounts between {s['first_transfer']} and {s['last_transfer']}.", "body", 4)
    d.p(f"The money was traced through {s['accounts_in_trail']} accounts in {s['transactions']} transactions "
        f"({layers}).", "body", 4)
    d.p(f"Traced money still held in the trail: L1 {rs(held['L1'])}, L2 {rs(held['L2'])}, L3 {rs(held['L3'])}. "
        "L1/L2 balances should be frozen first. L3 accounts received cash-out marked transfers, so part of that "
        "money may already have been withdrawn; amounts are an upper bound until the banks confirm balances.", "body")

    d.p("Key figures", "h2")
    d.table([["Siphoned from victim", "Held at L1", "Held at L2", "Held at L3", "Total held (upper bound)"],
             [rs(s["total_siphoned"]), rs(held["L1"]), rs(held["L2"]), rs(held["L3"]), rs(s["total_to_freeze"])]],
            [38, 33, 33, 33, 43])

    d.p("Layer-wise accounts identified", "h2")
    rows = [["Layer", "Account", "Bank", "IFSC", "First seen", "Received", "Held"]]
    for n in sorted([n for n in res["nodes"] if n["layer"] != "VICTIM"],
                    key=lambda n: (n["hop"], n["first_seen"] or "")):
        rows.append([n["layer"], n["account"], n["bank"], n["ifsc"] or "-", n["first_seen"] or "-",
                     rs(n["received"]), rs(n["held"])])
    d.table(rows, [12, 28, 38, 24, 30, 24, 24])

    d.p("Chronological money trail", "h2")
    rows = [["Time", "From", "To", "Amount", "Traced amount", "Transaction ID"]]
    for e in sorted(res["edges"], key=lambda x: (x["timestamp"], x["hop"])):
        rows.append([e["timestamp"], e["source"], e["target"], rs(e["amount"]), rs(e["traced_amount"]), e["txn_id"]])
    d.table(rows, [27, 27, 27, 26, 26, 47], skip=(5,))

    d.p("Accounts recommended for immediate freezing (most money first)", "h2")
    rows = [["Account", "Bank", "Layer", "Hold up to"]]
    for n in res["freeze_list"]:
        rows.append([n["account"], n["bank"], n["layer"], rs(n["held"])])
    d.table(rows, [34, 60, 16, 34])
    d.gap()
    d.p("Generated automatically from transaction data by Pehra. All account numbers and amounts are copied from the "
        "traced graph and were machine-checked against it. Layers and balances are analytical findings and must be "
        "verified with the banks before action.", "note")
    d.qr_block(digest)


def add_bank(d, res, bank, accts, digest):
    """Part B: freeze requisition addressed to ONE bank (only that bank's accounts and transactions)."""
    ref = f"PEHRA/{res['victim']}/{date.today():%Y%m%d}"
    victim = escape(res["victim"])
    total = sum(a["held"] for a in accts)

    d.p("REQUISITION TO FREEZE ACCOUNTS AND PRODUCE RECORDS", "title")
    d.p(f"Ref: {escape(ref)} | Date: {date.today():%d-%m-%Y} | FIR No.: ____________", "note", 8)
    d.p(f"To,<br/>The Nodal Officer,<br/><b>{escape(bank)}</b>", "body", 6)
    d.p(f"<b>Subject:</b> Requisition under {escape(LEGAL_PRODUCE)} to produce records, and request to freeze "
        f"accounts under {escape(LEGAL_FREEZE)}, victim account {victim}.", "body", 6)
    d.p(f"It is requested that the following {len(accts)} account(s) at your bank be placed on hold up to the "
        f"amounts shown (total {rs(total)}). The accounts received funds traced from the victim account "
        f"{victim} (transactions listed below) and were flagged by transaction-pattern analysis. You are also "
        "required to produce and preserve the account-opening documents, KYC, statements, device and IP logs "
        "and CCTV / ATM records for the period of these transactions.", "body", 6)

    d.p("Accounts to be frozen", "h2")
    rows = [["Account", "IFSC", "Layer", "Hold up to", "Basis for flag"]]
    for a in sorted(accts, key=lambda x: -x["held"]):
        reasons = " | ".join((a["reasons"] or "").split(" | ")[:2])
        rows.append([a["account"], a["ifsc"] or "-", a["layer"], rs(a["held"]),
                     f"risk {a['risk']:.0f}/100. {reasons}"[:230]])
    d.table(rows, [32, 26, 12, 30, 80])

    d.p("Disputed transactions", "h2")
    names = {a["account"] for a in accts}
    rows = [["Transaction ID", "Time", "From account", "To account", "Amount"]]
    for e in sorted([e for e in res["edges"] if e["target"] in names], key=lambda x: x["timestamp"]):
        rows.append([e["txn_id"], e["timestamp"], e["source"], e["target"], rs(e["amount"])])
    d.table(rows, [52, 28, 30, 30, 30], skip=(0,))

    d.gap(10)
    d.p("Please acknowledge receipt and confirm the balances held.", "body", 22)
    d.p(escape(OFFICER), "body")
    d.p("Signature / Seal: ____________", "body")
    d.qr_block(digest)


# --------------------------------------------------------------------------------------
# Writers
# --------------------------------------------------------------------------------------
def _write(d, res, path):
    """Run the guardrail, then write the PDF. Returns (accounts_checked, amounts_checked)."""
    checked = verify(res, d.texts)
    doc = SimpleDocTemplate(str(path), pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm,
                            topMargin=14 * mm, bottomMargin=14 * mm, title=Path(path).stem)
    doc.build(d.el)
    return checked


def case_pdf(res, path):
    """ONE combined PDF: case diary + one requisition page-set per bank.
    Returns (path, (accounts_checked, amounts_checked)). Raises ValueError (and writes nothing)
    if the guardrail finds a value that is not in the graph."""
    path, st = Path(path), build_styles()
    d = Doc(st)
    case_digest = facts_hash(res)
    add_diary(d, res, case_digest)
    banks = []
    for bank, accts in bank_groups(res).items():
        d.page_break()
        bd = bank_hash(res, bank)
        add_bank(d, res, bank, accts, bd)
        banks.append((bank, bd))
    checked = _write(d, res, path)
    register(res, case_digest, path.parent, path.name, "case")
    for bank, bd in banks:
        register(res, bd, path.parent, path.name, "bank", bank)
    return path, checked


def notice_bundle(res, folder):
    """SEPARATE PDFs in <folder>/<victim>/: the internal case diary and one requisition per bank,
    plus a ZIP of everything. Returns dict(folder, files=[(label, Path)], zip=Path, checked=(a, m))."""
    root = Path(folder)
    out = root / res["victim"]
    out.mkdir(parents=True, exist_ok=True)
    st = build_styles()
    files, tot_a, tot_m = [], 0, 0

    d = Doc(st)
    digest = facts_hash(res)
    add_diary(d, res, digest)
    p = out / f"CASE_DIARY_{res['victim']}.pdf"
    a, m = _write(d, res, p)
    tot_a, tot_m = tot_a + a, tot_m + m
    register(res, digest, root, f"{res['victim']}/{p.name}", "case")
    files.append(("Case diary (internal)", p))

    for bank, accts in bank_groups(res).items():
        d = Doc(st)
        digest = bank_hash(res, bank)
        add_bank(d, res, bank, accts, digest)
        p = out / f"{slug(bank)}_{res['victim']}.pdf"
        a, m = _write(d, res, p)
        tot_a, tot_m = tot_a + a, tot_m + m
        register(res, digest, root, f"{res['victim']}/{p.name}", "bank", bank)
        files.append((bank, p))

    zp = out / f"{res['victim']}_notices.zip"
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
        for _, f in files:
            z.write(f, f.name)
    return dict(folder=out, files=files, zip=zp, checked=(tot_a, tot_m))


if __name__ == "__main__":
    from config import OUT_DIR
    from flowtrace import FlowStore, trace

    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        raise SystemExit("usage: python notices.py <victim_account> [--combined]")
    S = FlowStore(OUT_DIR)
    res = trace(S, args[0])
    if not res["ok"]:
        raise SystemExit(res["error"])
    out_dir = Path(OUT_DIR) / "notices"
    out_dir.mkdir(exist_ok=True)

    if "--combined" in sys.argv:
        p, (na, nm) = case_pdf(res, out_dir / f"{res['victim']}.pdf")
        print("saved:", p)
    else:
        b = notice_bundle(res, out_dir)
        for label, f in b["files"]:
            print(f"saved: {f.name}   ({label})")
        print("zip:", b["zip"])
        na, nm = b["checked"]
    print(f"guardrail passed: {na} account numbers and {nm} amounts checked against the graph, 0 unverified")
    print("registry:", out_dir / REGISTRY_FILE)