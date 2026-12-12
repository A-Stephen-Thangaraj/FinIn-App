# FinIn Intelligence

Asset-management and investment-intelligence workspace: React + FastAPI + SQLite, built on `data/FinIn_Warehouse_All_Tables.xlsx`.

## Quick start (local)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m app.scripts.import_excel --file ../data/FinIn_Warehouse_All_Tables.xlsx   # builds data/finin.db (~30 s, idempotent)
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

```powershell
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to :8000)
```

Or run `docker compose up --build`. The API container imports the workbook on first start.

## Demo accounts (development only)

Every active identity in `app.UserRole` can sign in with the password in `FININ_DEMO_PASSWORD` (default `FinIn!2026`, Argon2-hashed into `app_users` at startup). Examples: `priya.raman@` (Admin), `margaret.ellison@` (Exec), `david.rossi@` (PM), `hannah.brooks@` (Risk), `hannah.young@` (Trader), `julian.kendrick@` (Advisor), `tomas.lindqvist@` (Billing) and `aiko.tanaka@` (Steward). All are `@finin.example`. Set `FININ_JWT_SECRET` outside development.

## Tests

```powershell
cd backend; .venv\Scripts\python -m pytest -q          # ingestion, calculations, auth, RBAC, all endpoints
cd frontend; npx playwright test                       # e2e: needs both servers running
```

## Data import

`backend/app/scripts/import_excel.py` reads the Index sheet and writes each of the 102 tables to `<schema>__<table>` (for example `ims__FactPosition`). Truncated sheet names such as `FactPortfolioSecurityPerformanc` resolve to their full names through the Index. Strings stay strings, so leading zeros are kept. Dates become ISO text, blanks become NULL, and no rows are dropped. Results go to `meta__ImportReport`: expected vs actual row and column counts, exact-duplicate rows and null cells. The Data Quality page shows them. Current status: **102/102 tables, 0 count mismatches.**

Table prefixes: `ims__`, `dbo__`, `AssetCatalog__` and `app__` are imported warehouse data. `app_*` tables (`app_users`, `app_audit_log`, `app_scenarios`, `app_watchlist`) are application-managed. `meta__ImportReport` is the import report. `v_latest_aum` and `v_latest_position` are convenience views.

## Access control (server-side)

| Role | Portfolio scope |
|---|---|
| ADMIN, EXEC, RISK, ANALYST, STEWARD, ENG, TRADER, BILLING | firm-wide |
| PM | `app.UserPortfolioScope`, honouring EffectiveFrom/EffectiveTo |
| ADVISOR | `app.UserAdvisorMap` portfolios and clients |
| CLIENT_SVC | `app.UserBookScope` clients → their accounts' portfolios |

Module access is defined by `MODULES` in `backend/app/security/auth.py` and shown on the Access Management page. Traders see only their own orders and trades. Logins, permission denials, exports and client reads go to `app_audit_log`.

## FinIn AI

The FinIn AI page and drawer call `POST /api/v1/ai/chat`, which asks Google Gemini. To enable it, put a key from <https://aistudio.google.com/apikey> in `backend/.env` (git-ignored, see `backend/.env.example`). No restart is needed. For `docker compose`, set `GEMINI_API_KEY` in the shell instead. `GEMINI_MODEL` overrides the default `gemini-3.8-flash`; if a model is overloaded (503) or out of quota (429), `gemini-3.6-flash` and then `gemini-3.5-flash-lite` are tried. A free-tier key allows about 5 requests a minute and 20 a day per Flash model, and one question uses 2 to 4; enable billing for regular use.

Answers are mostly visual: KPI tiles, bar, line and donut charts, and tables. Gemini picks the chart and fields; the server copies the numbers from the tool results (`backend/app/services/visuals.py`). The assistant is guided by the instructions in `ai.py`; no model is trained or fine-tuned.

Gemini gets read-only tools (`backend/app/services/ai.py`) that call the same functions as the app's pages, so role and portfolio scope apply. Each question is logged to `app_audit_log` with the tables read, not the question text.

**What is sent to Google:** the question, earlier turns of that conversation, the user's role name and number of assigned portfolios, and the results of whichever tools Gemini calls (portfolio, performance, holdings, allocation, risk, cash, ESG, order, broker, billing and security figures the role can access). Client, contact, account, advisor and user records have no tool. Check Google's data-use terms for your key tier before using non-demo data.

## Known data notes

- `RptSecurityAnalytics.ISIN` contains a serialised pandas object instead of an ISIN. It is imported unchanged, flagged in Data Quality and insights, and hidden in the UI. Identifiers come from `DimSecurityIdentifier`.
- All cash and AUM records are in USD, so no FX conversion is applied. `FactFx_Rate` is shown for reference.
- `FactBenchmark_Performance` has no MTD, QTD or YTD columns. Those benchmark comparisons show N/A rather than mixing periods.

See `docs/METRICS.md` for how each metric is calculated.
