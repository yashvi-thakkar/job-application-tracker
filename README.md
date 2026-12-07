# 💼 Job Application Tracker

Track every job you apply to: company, role, applied date, status and follow-up date.
The dashboard shows how many applications you sent, how many replies came back, your
reply rate, a status breakdown, applications per month, where your replies come from,
and which follow-ups are due or overdue.

![Dashboard](docs/screenshots/dashboard.png)

**Stack:** MongoDB · Express · Node.js REST API, with **two frontends** that use the same API:
**React** (Vite) and **Angular** (v22, standalone components + signals).
A **Python** script imports your existing CSV/Excel sheet (225+ rows is no problem).

```
job-tracker/
├── server/            Express + Mongoose REST API (port 5000)
├── client-react/      React app (dev: port 5173)
├── client-angular/    Angular app (dev: port 4200)
├── scripts/           Python importer + demo data generator
├── sample-data/       CSV template + 230-row demo dataset (CSV and XLSX)
├── Dockerfile         one image: API + both frontends
└── docker-compose.yml MongoDB + app
```

---

## 1. Quick start with Docker (easiest)

Needs Docker Desktop.

```bash
docker compose up --build
```

- React app: http://localhost:5000
- Angular app: http://localhost:5000/angular/
- API: http://localhost:5000/api/health

Then load your data (step 3).

## 2. Run without Docker (for development)

Needs **Node.js 20+**, **Python 3.9+** and **MongoDB** (install MongoDB Community Server locally,
or create a free cluster on MongoDB Atlas and use its connection string).

```bash
npm run install:all                 # installs server, React and Angular packages
cp server/.env.example server/.env  # then edit MONGODB_URI if you use Atlas

npm run dev:server     # API on http://localhost:5000/api
npm run dev:react      # React on http://localhost:5173   (new terminal)
npm run dev:angular    # Angular on http://localhost:4200 (new terminal)
```

Both dev servers proxy `/api` to port 5000, so no CORS setup is needed.

To serve everything from one port (like production):

```bash
npm run build   # builds React into client-react/dist and Angular into client-angular/dist
npm start       # http://localhost:5000 (React) and http://localhost:5000/angular/
```

## 3. Import your applications from CSV / Excel

```bash
cd scripts
pip install -r requirements.txt

# check how your file is read, without uploading anything
python import_applications.py "C:/path/to/my_applications.xlsx" --dry-run

# upload
python import_applications.py "C:/path/to/my_applications.xlsx"
```

What the importer handles for you:

| Feature | Details |
|---|---|
| File types | `.csv`, `.xlsx`, `.xls` (pick a sheet with `--sheet "Sheet1"`) |
| Column names | Matched loosely: `Company` / `Company Name` / `Organisation`, `Role` / `Position` / `Job Title`, `Applied Date` / `Date` / `Applied On`, `Follow-up Date` / `Reminder`, `Source` / `Platform`, `Notes` / `Remarks`, etc. Only **company, role and applied date** are required. |
| Dates | Excel dates, `2026-12-02`, `02/12/2026`, `2 Dec 2026`. Slash dates are read as **DD/MM/YYYY**; use `--monthfirst` if yours are MM/DD/YYYY. |
| Status words | Free text is mapped: "no response" → Ghosted, "interview scheduled" / "round 2" → Interview, "not selected" → Rejected, "selected" → Offer, etc. Unknown words become Applied and are kept in notes. |
| Follow-ups | `--followup-days 7` sets follow-up = applied date + 7 days where it is empty. |
| Re-running | Safe. Rows with the same company + role + applied date are updated, not duplicated. |
| Fresh start | `--replace` deletes everything first. |
| Remote API | `--api https://your-app.onrender.com/api` |

Use `sample-data/applications_template.csv` as a template if you are starting a sheet from scratch.

### Demo data

`sample-data/demo_applications.csv` / `.xlsx` hold 230 fictional applications so you can show the
dashboard without your private data:

```bash
python scripts/import_applications.py sample-data/demo_applications.xlsx
python scripts/generate_demo_data.py -n 300   # make a new demo set (dates relative to today)
```

## Statuses and "replies"

`Applied`, `Replied`, `Interview`, `Offer`, `Rejected`, `Ghosted`, `Withdrawn`.

A **reply** means the company answered in any way: Replied, Interview, Offer or Rejected.
Follow-ups are shown for active applications (Applied, Replied, Interview); one is **overdue**
when its date has passed.

## REST API

Base URL: `/api`

| Method | Path | What it does |
|---|---|---|
| GET | `/health` | Server and DB status |
| GET | `/applications` | List. Query: `search`, `status` (comma list), `source`, `from`, `to`, `followUp=due`, `sort` (`-appliedDate`, `company`, `status`, `followUpDate`...), `page`, `limit` (max 500) |
| GET | `/applications/:id` | One application |
| POST | `/applications` | Create |
| PUT / PATCH | `/applications/:id` | Update (send only the fields to change) |
| DELETE | `/applications/:id` | Delete one |
| POST | `/applications/bulk` | `{ "applications": [...] }`, upsert on company + role + appliedDate (used by the importer) |
| GET | `/applications/export.csv` | Download as CSV (same filters as the list) |
| DELETE | `/applications?confirm=yes` | Delete all |
| GET | `/stats` | Everything the dashboard needs: totals, reply rate, by status, by source, by month, follow-ups |

Application fields: `company`*, `role`*, `appliedDate`*, `status`, `followUpDate`, `location`,
`source`, `jobLink`, `contactName`, `contactEmail`, `salary`, `notes` (* required).

## Tests

```bash
npm --prefix server test          # API integration tests (needs MongoDB; uses the job_tracker_test DB)
npm --prefix client-angular test -- --watch=false
```

Set `MONGODB_TEST_URI` to point the API tests at another database.

## Deploying a live demo (free tiers)

**Quickest:** `render.yaml` is a Render Blueprint for a public, read-only demo. On Render choose
*New → Blueprint*, pick this repo, and paste your MongoDB Atlas connection string when asked.
`SEED_DEMO=true` fills the empty database with the 230 fictional demo applications on first start,
and `READ_ONLY=true` lets visitors look around without changing anything.

Manual setup:

1. Create a free **MongoDB Atlas** cluster and copy its connection string.
2. On **Render** (or Railway), create a *Web Service* from this repo with the **Dockerfile**,
   and set `MONGODB_URI` to the Atlas string. One service serves the API, the React app at `/`
   and the Angular app at `/angular/`.
3. Import your data into it: `python scripts/import_applications.py my.xlsx --api https://<your-app>/api`

To host the frontends separately (e.g. Vercel/Netlify), build React with
`VITE_API_URL=https://<api>/api`, set `apiUrl` in `client-angular/src/environments/environment.ts`,
and set `CORS_ORIGIN` on the server to the frontend URLs.

### Password login (keep your data private)

Set `APP_PASSWORD` on the server and the whole app is locked: every page redirects to `/login`,
and every `/api` route except `/api/health` returns `401` until you sign in. Sessions are signed
HttpOnly cookies that last 30 days; *Sign out* is in the top bar. Ten wrong passwords from one IP
lock that IP out for 15 minutes. Changing `APP_PASSWORD` signs everyone out.

In production (`NODE_ENV=production`, as in the Dockerfile) the server refuses to start without
`APP_PASSWORD`, so a deployment can't go public by accident. (`ALLOW_NO_PASSWORD=true` overrides
that for a demo-data-only deployment.)

The importer signs in too: it reads the password from `--password`, the `JT_PASSWORD` environment
variable, or asks for it:

```bash
JT_PASSWORD=... python scripts/import_applications.py my.csv --api https://<your-app>/api --replace
```

Locally, leave `APP_PASSWORD` empty and set `HOST=127.0.0.1` so only your own computer can open it.
