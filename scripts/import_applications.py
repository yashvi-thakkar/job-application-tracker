#!/usr/bin/env python3
"""
Import job applications from a CSV or Excel file into the Job Tracker.

Usage:
    python import_applications.py my_applications.xlsx
    python import_applications.py my_applications.csv --api http://localhost:5000/api
    python import_applications.py data.xlsx --sheet "Applications" --dry-run
    python import_applications.py data.csv --monthfirst          # if dates are MM/DD/YYYY
    python import_applications.py data.csv --followup-days 7     # auto follow-up for rows without one
    python import_applications.py data.csv --api https://my-app.onrender.com/api  # live site: asks for the password

Column names are matched loosely (case/spaces ignored), e.g. "Company Name",
"Organisation" -> company; "Position", "Job Title" -> role; "Applied On",
"Date" -> appliedDate. Only company, role and applied date are required.
Re-running the same file is safe: rows with the same company + role + date
are updated instead of duplicated.
"""
import argparse
import getpass
import os
import math
import re
import sys
from datetime import datetime, timedelta

import pandas as pd
import requests

STATUSES = ["Applied", "Replied", "Interview", "Offer", "Rejected", "Ghosted", "Withdrawn"]

# canonical field -> accepted header names (normalised: lowercase, letters/digits only)
ALIASES = {
    "company": ["company", "companyname", "organisation", "organization", "employer", "firm"],
    "role": ["role", "position", "jobtitle", "title", "designation", "job", "jobrole", "profile"],
    "appliedDate": ["applieddate", "dateapplied", "appliedon", "applicationdate", "date", "applied"],
    "status": ["status", "applicationstatus", "stage", "result", "response"],
    "followUpDate": ["followupdate", "followup", "followupon", "nextfollowup", "reminder", "followupdt"],
    "location": ["location", "city", "place", "joblocation"],
    "source": ["source", "platform", "portal", "appliedvia", "via", "website", "channel"],
    "jobLink": ["joblink", "link", "url", "joburl", "postinglink"],
    "contactName": ["contactname", "contact", "recruiter", "hr", "hrname", "recruitername"],
    "contactEmail": ["contactemail", "email", "hremail", "recruiteremail"],
    "salary": ["salary", "ctc", "package", "expectedctc", "stipend"],
    "notes": ["notes", "note", "comments", "comment", "remarks", "remark", "description"],
}

# free-text status -> canonical status (checked in order, substring match)
STATUS_RULES = [
    (("offer", "selected", "hired", "accepted"), "Offer"),
    (("interview", "round", "shortlist", "assessment", "test", "assignment", "screening", "call scheduled"), "Interview"),
    (("reject", "declin", "not selected", "regret", "closed", "unsuccessful", "no longer"), "Rejected"),
    (("ghost", "no response", "no reply", "noresponse", "didn't hear", "did not hear"), "Ghosted"),
    (("withdraw", "withdrew", "not interested", "cancel"), "Withdrawn"),
    (("replied", "reply", "responded", "response received", "in touch", "contacted", "hr call", "callback"), "Replied"),
    (("applied", "submitted", "pending", "sent", "waiting", "in process", "in progress", "under review"), "Applied"),
]


def norm(s):
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def map_columns(columns):
    mapping = {}
    used = set()
    normed = {c: norm(c) for c in columns}
    for field, aliases in ALIASES.items():
        for alias in aliases:  # alias order = priority
            hit = next((c for c, n in normed.items() if n == alias and c not in used), None)
            if hit is not None:
                mapping[field] = hit
                used.add(hit)
                break
    return mapping


def normalize_status(value):
    if is_blank(value):
        return "Applied"
    s = str(value).strip()
    for canon in STATUSES:
        if s.lower() == canon.lower():
            return canon
    low = s.lower()
    for keys, canon in STATUS_RULES:
        if any(k in low for k in keys):
            return canon
    return None


def is_blank(v):
    if v is None:
        return True
    if isinstance(v, float) and math.isnan(v):
        return True
    if v is pd.NaT:
        return True
    return str(v).strip() in ("", "nan", "NaT", "None", "-", "N/A", "n/a", "NA")


def parse_date(value, dayfirst=True):
    if is_blank(value):
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        return pd.Timestamp(value).strftime("%Y-%m-%d")
    if isinstance(value, (int, float)) and 20000 < float(value) < 80000:  # Excel serial number
        return (datetime(1899, 12, 30) + timedelta(days=float(value))).strftime("%Y-%m-%d")
    s = str(value).strip()
    if re.match(r"^\d{4}-\d{1,2}-\d{1,2}", s):  # ISO: never day-first
        ts = pd.to_datetime(s[:10], errors="coerce")
    else:
        ts = pd.to_datetime(s, dayfirst=dayfirst, errors="coerce")
    return None if pd.isna(ts) else ts.strftime("%Y-%m-%d")


def read_file(path, sheet=None):
    lower = path.lower()
    if lower.endswith((".xlsx", ".xlsm", ".xls")):
        return pd.read_excel(path, sheet_name=sheet if sheet is not None else 0, dtype=object)
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return pd.read_csv(path, dtype=str, encoding=enc, skipinitialspace=True)
        except UnicodeDecodeError:
            continue
    raise ValueError(f"Could not read {path}")


def build_records(df, dayfirst=True, followup_days=None):
    mapping = map_columns(df.columns)
    missing = [f for f in ("company", "role", "appliedDate") if f not in mapping]
    if missing:
        raise SystemExit(
            f"Could not find column(s) for {missing}. Columns in file: {list(df.columns)}\n"
            "Rename them (e.g. 'Company', 'Role', 'Applied Date') or see sample-data/applications_template.csv"
        )
    records, problems = [], []
    for i, row in df.iterrows():
        line = i + 2  # header is line 1
        get = lambda f: row[mapping[f]] if f in mapping else None  # noqa: E731
        if all(is_blank(v) for v in row.values):
            continue
        rec = {}
        for field in ALIASES:
            if field in ("appliedDate", "followUpDate", "status"):
                continue
            v = get(field)
            rec[field] = "" if is_blank(v) else str(v).strip()
        rec["appliedDate"] = parse_date(get("appliedDate"), dayfirst)
        rec["followUpDate"] = parse_date(get("followUpDate"), dayfirst)
        raw_status = get("status")
        status = normalize_status(raw_status)
        if status is None:
            problems.append(f"line {line}: unknown status '{raw_status}' -> saved as Applied (original kept in notes)")
            status = "Applied"
            rec["notes"] = (rec.get("notes", "") + f" [original status: {raw_status}]").strip()
        rec["status"] = status
        if not rec["company"] or not rec["role"]:
            problems.append(f"line {line}: missing company or role -> skipped")
            continue
        if not rec["appliedDate"]:
            problems.append(f"line {line}: bad/missing applied date '{get('appliedDate')}' -> skipped")
            continue
        if not rec["followUpDate"] and followup_days and status in ("Applied", "Replied"):
            d = datetime.strptime(rec["appliedDate"], "%Y-%m-%d") + timedelta(days=followup_days)
            rec["followUpDate"] = d.strftime("%Y-%m-%d")
        if not rec["followUpDate"]:
            rec["followUpDate"] = None
        records.append(rec)
    return records, problems, mapping


def main():
    p = argparse.ArgumentParser(description="Import job applications from CSV/Excel into the Job Tracker API")
    p.add_argument("file", help="Path to .csv, .xlsx or .xls file")
    p.add_argument("--api", default="http://localhost:5000/api", help="API base URL (default: %(default)s)")
    p.add_argument("--sheet", help="Excel sheet name (default: first sheet)")
    p.add_argument("--monthfirst", action="store_true", help="Dates like 03/04/2025 mean March 4 (default: day first, 3 April)")
    p.add_argument("--followup-days", type=int, default=None, help="Set follow-up = applied date + N days where missing")
    p.add_argument("--batch", type=int, default=200, help="Rows per API request")
    p.add_argument("--replace", action="store_true", help="Delete ALL existing applications before importing")
    p.add_argument("--password", help="App password if the server has login on (default: JT_PASSWORD env var, else asks)")
    p.add_argument("--dry-run", action="store_true", help="Only parse and show a preview, do not upload")
    args = p.parse_args()

    df = read_file(args.file, args.sheet)
    records, problems, mapping = build_records(df, dayfirst=not args.monthfirst, followup_days=args.followup_days)

    print(f"Read {len(df)} rows from {args.file}")
    print("Column mapping: " + ", ".join(f"{k} <- '{v}'" for k, v in mapping.items()))
    counts = pd.Series([r["status"] for r in records]).value_counts().to_dict() if records else {}
    print(f"Valid rows: {len(records)}   Status counts: {counts}")
    for msg in problems[:30]:
        print("  ! " + msg)
    if len(problems) > 30:
        print(f"  ... and {len(problems) - 30} more")

    if args.dry_run:
        print("\nPreview (first 5):")
        print(pd.DataFrame(records[:5])[["company", "role", "appliedDate", "status", "followUpDate"]].to_string(index=False))
        print("\nDry run: nothing uploaded.")
        return
    if not records:
        sys.exit("Nothing to import.")

    api = args.api.rstrip("/")
    try:
        requests.get(f"{api}/health", timeout=5).raise_for_status()
    except requests.RequestException as e:
        sys.exit(f"Cannot reach the API at {api} ({e}). Is the server running?")

    http = requests.Session()
    status = http.get(f"{api}/auth/status", timeout=10)
    if status.ok and status.json().get("enabled") and not status.json().get("authenticated"):
        password = args.password or os.environ.get("JT_PASSWORD") or getpass.getpass("Job Tracker password: ")
        http.headers["Authorization"] = f"Bearer {password}"
        if http.get(f"{api}/auth/status", timeout=10).json().get("authenticated") is not True:
            sys.exit("Wrong password.")

    if args.replace:
        r = http.delete(f"{api}/applications", params={"confirm": "yes"}, timeout=30)
        r.raise_for_status()
        print(f"Deleted {r.json()['deleted']} existing applications")

    totals = {"inserted": 0, "updated": 0, "failed": 0}
    for start in range(0, len(records), args.batch):
        chunk = records[start:start + args.batch]
        r = http.post(f"{api}/applications/bulk", json={"applications": chunk}, timeout=120)
        if r.status_code >= 400:
            sys.exit(f"API error {r.status_code}: {r.text}")
        res = r.json()
        for k in totals:
            totals[k] += res.get(k, 0)
        for e in res.get("errors", []):
            print(f"  ! row {start + e['index'] + 1} ({e.get('company')}): {e['message']}")
        print(f"  uploaded rows {start + 1}-{start + len(chunk)}")
    print(f"\nDone. Inserted {totals['inserted']}, updated {totals['updated']}, failed {totals['failed']}.")


if __name__ == "__main__":
    main()
