#!/usr/bin/env python3
"""Generate a realistic demo dataset (default 230 rows) so the dashboard can be shown
without real data. Writes sample-data/demo_applications.csv and .xlsx.
All companies here are fictional."""
import argparse
import os
import random
from datetime import date, timedelta

import pandas as pd

PREFIX = ["Nova", "Blue", "Pixel", "Quantum", "Bright", "Cloud", "Swift", "Green", "Data", "Byte", "Spark",
          "Orbit", "Prime", "Zen", "Apex", "Lotus", "Indigo", "Saffron", "Peak", "Vertex", "Neon", "Silver"]
SUFFIX = ["Labs", "Technologies", "Softwares", "Systems", "Infotech", "Solutions", "Digital", "Analytics",
          "Works", "Tech", "Networks", "AI"]
ROLES = ["Frontend Developer", "React Developer", "Angular Developer", "Full Stack Developer (MERN)",
         "Node.js Developer", "Software Engineer", "Junior Web Developer", "MEAN Stack Developer",
         "Backend Developer", "Software Developer Intern", "UI Developer", "JavaScript Developer"]
CITIES = ["Ahmedabad", "Bengaluru", "Pune", "Hyderabad", "Mumbai", "Gandhinagar", "Vadodara", "Surat",
          "Noida", "Chennai", "Remote"]
SOURCES = ["LinkedIn"] * 5 + ["Naukri"] * 4 + ["Indeed"] * 2 + ["Company Website"] * 2 + ["Referral", "Internshala", "Wellfound"]
STATUS_W = {"Applied": 38, "Ghosted": 22, "Rejected": 18, "Replied": 9, "Interview": 9, "Offer": 2, "Withdrawn": 2}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("-n", type=int, default=230)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "sample-data"))
    a = ap.parse_args()
    random.seed(a.seed)
    today = date.today()
    rows = []
    for _ in range(a.n):
        applied = today - timedelta(days=int(random.triangular(0, 300, 40)))
        status = random.choices(list(STATUS_W), weights=STATUS_W.values())[0]
        age = (today - applied).days
        if status == "Applied" and age > 45:
            status = random.choice(["Ghosted", "Rejected", "Applied"])
        follow = ""
        if status == "Interview" or (status in ("Applied", "Replied") and age <= 35):
            follow = (applied + timedelta(days=random.choice([7, 10, 14]))).isoformat()
            if status == "Interview":
                follow = (today + timedelta(days=random.randint(-2, 6))).isoformat()
        company = f"{random.choice(PREFIX)} {random.choice(SUFFIX)}"
        rows.append({
            "Company": company,
            "Role": random.choice(ROLES),
            "Location": random.choice(CITIES),
            "Source": random.choice(SOURCES),
            "Applied Date": applied.strftime("%d/%m/%Y"),
            "Status": status,
            "Follow-up Date": follow and date.fromisoformat(follow).strftime("%d/%m/%Y"),
            "Salary": random.choice(["", "", "3-5 LPA", "4-6 LPA", "6-8 LPA", "8-12 LPA"]),
            "Notes": random.choice(["", "", "", "Applied with updated resume", "HR said they will call back",
                                    "Assignment submitted", "Referral from college senior"]),
        })
    df = pd.DataFrame(rows).sort_values("Applied Date", key=lambda s: pd.to_datetime(s, dayfirst=True))
    os.makedirs(a.out, exist_ok=True)
    csv_path = os.path.join(a.out, "demo_applications.csv")
    df.to_csv(csv_path, index=False)
    df.to_excel(os.path.join(a.out, "demo_applications.xlsx"), index=False, sheet_name="Applications")
    print(f"Wrote {len(df)} rows to {csv_path} (+ .xlsx)")


if __name__ == "__main__":
    main()
