# Data reconciliation report

Raw: `finin.db` (workbook import) - App: `snapshot` snapshot (firm-wide user). As-of AUM 2026-12-08.

**56 pass - 1 warn - 0 fail**

| ID | Area | Check | Result | Detail |
|---|---|---|---|---|
| ORD-6 | Trading | 8 orders still Open/Working past their expiry date | WARN | Stale open orders will draw a question on the Trading page |
| ADV-1 | Advisors | Sum of advisor AUM does not exceed firm AUM | PASS | advisors=258472327.61 firm=258472327.61 |
| AUM-1 | AUM | Dashboard total AUM equals sum of FactAUM.Total_Aum at 2026-12-08 | PASS | app=258472327.61 raw=258472327.61 |
| AUM-2 | AUM | No duplicate (portfolio, date) rows in FactAUM (no double counting) | PASS | 0 duplicates |
| AUM-3 | AUM | Total AUM = security + cash + accrued income (component sum) | PASS | abs diff=0.00 of 258472327.61 |
| AUM-4 | AUM | No negative AUM or cash AUM | PASS | 0 rows |
| AUM-5 | AUM | Active portfolios KPI = portfolios with FactAUM at as-of | PASS | app=68 raw=68 |
| AUM-6 | AUM | AUM history chart: all 25 month-ends equal raw sums | PASS | mismatches: [] |
| AUM-7 | AUM | Sum of portfolio-list AUM = firm total (portfolios reconcile to firm) | PASS | list=258472327.61 firm=258472327.61 |
| BM-1 | Benchmark | Benchmark-relative 1M KPI recomputed (AUM-weighted, identical period) | PASS | app=-0.1884 raw=-0.1884 over 68 portfolios |
| CLI-1 | Clients | Total clients KPI = distinct clients with active account-portfolio link | PASS | app=54 raw=54 |
| CLI-2 | Clients | Sum of client AUM = AUM of portfolios linked to active accounts | PASS | 258472327.61 |
| CSH-1 | Cash | Cash page available/total = raw FactCash_Balances at latest date | PASS | app=16553490.33/16553490.33 raw=16553490.33/16553490.33 |
| CSH-2 | Cash | Cash roll-forward: opening + net movement = closing | PASS | 0 rows off |
| CSH-4 | Cash | Dashboard available cash KPI = Cash page available | PASS | dash=16553490.33 cash=16553490.33 |
| DQ-1 | Data quality | No orphan positions (portfolio exists) | PASS | 0 |
| DQ-2 | Data quality | No orphan positions (security exists) | PASS | 0 |
| DQ-3 | Data quality | No orphan AUM rows | PASS | 0 |
| DQ-5 | Data quality | No AUM rows dated in the future relative to today | PASS | demo data is dated 2024-2026; as-of is explicit in the UI |
| DQ-6 | Data quality | No NULL portfolio code/name | PASS |  |
| DQ-7 | Data quality | No placeholder names (test/lorem/foo/dummy/sample) in portfolios or securities | PASS | [] |
| FEE-1 | Fees | Management fee revenue (YTD) KPI = net invoice amounts counted once per invoice | PASS | app=1506964.17 correct=1506964.17 (naive row-sum would be 2351346.33) |
| FEE-1b | Fees | Independent cross-check: sum of net fee per component = deduplicated invoice revenue (1%) | PASS | invoices=1506964.17 components=1506964.17 |
| FEE-2 | Fees | (Invoice number, fee component) is unique | PASS | 0 duplicated |
| FEE-3 | Fees | Billing page total invoiced = sum of distinct invoices | PASS | app=2698901.60 correct=2698901.60 |
| FEE-3b | Fees | Billing page lists one row per invoice and invoice list sums to the same total | PASS | rows=525 expected=525 |
| FEE-3c | Fees | Invoice status breakdown sums to total invoiced | PASS |  |
| FEE-3d | Fees | Top-portfolio fee ranking sums to total invoiced | PASS |  |
| FEE-4 | Fees | No negative invoice amounts | PASS | 0 rows |
| FEE-5 | Fees | Quarterly fee rate plausible: no invoice above 2% of market value per quarter (8% p.a.) | PASS | 0 invoices |
| HLD-1 | Holdings | Dashboard allocation total = client-portfolio position market value | PASS | app=241483041.66 raw=241483041.66 |
| HLD-2a | Holdings | Dashboard asset_class view reconciles to total and weights sum to 100% | PASS | value=241483041.66 weights=100.000 |
| HLD-2c | Holdings | Dashboard country view reconciles to total and weights sum to 100% | PASS | value=241483041.66 weights=100.000 |
| HLD-2c | Holdings | Dashboard currency view reconciles to total and weights sum to 100% | PASS | value=241483041.66 weights=100.000 |
| HLD-2s | Holdings | Dashboard sector view reconciles to total and weights sum to 100% | PASS | value=241483041.66 weights=100.000 |
| HLD-3 | Holdings | Every portfolio: holding weights sum to 100% (+/-0.05) | PASS | 0 off: [] |
| HLD-4 | Holdings | Every portfolio: holdings MV = raw FactPosition MV | PASS | 0 off: [] |
| HLD-5 | Holdings | No negative weights (no shorts in this book) | PASS | 0: [] |
| HLD-6 | Holdings | USD equity/fund positions: quantity x price = market value (1%) | PASS | 0 of 1064 off |
| HLD-6b | Holdings | Non-USD positions: implied FX rate (USD MV / local qty x price) is one consistent rate per currency | PASS | JPY=0.0067 (spread 0.00%); EUR=1.0840 (spread 0.00%); CAD=0.7392 (spread 0.00%); GBP=1.2653 (spread 0.00%); CHF=1.1170 (spread 0.00%) |
| HLD-7 | Holdings | USD non-equity positions: quantity x price (or per 100 face) = market value (2%) | PASS | 0 of 363 off: [] |
| HLD-8 | Holdings | Positions MV = FactAUM Security_Aum within 2% per portfolio | PASS |  |
| ORD-1 | Trading | No order executed above its ordered quantity | PASS | 0: [] |
| ORD-2 | Trading | Filled orders: executed quantity = ordered quantity | PASS | 0 of 432 filled orders off |
| ORD-3 | Trading | Partially filled orders: 0 < executed < ordered | PASS | 0 off |
| ORD-4 | Trading | Gross amount = executed quantity x average price (per 100 face for bonds), 2% | PASS |  |
| ORD-5 | Trading | Order blotter row count = FactOrder row count (firm-wide user) | PASS | app=500 raw=2360 (blotter is capped at 500 by the API) |
| RET-1 | Returns | No implausible period returns (MTD/QTD/YTD/1M/12M above +60% or below -50%) | PASS | [] |
| RET-1b | Returns | Since-inception returns annualise to a plausible range (-10%..+30% p.a.) for portfolios older than 1 year | PASS | 72 checked; max 19.9% min 3.1% |
| RET-1c | Returns | Portfolios under 1 year old have no extreme since-inception returns (>25%) | PASS | [] |
| RET-2 | Returns | AUM-weighted YTD return (Performance page) recomputed independently | PASS | app=10.5173 raw=10.5173; dashboard KPI=10.5173 |
| RET-3 | Returns | Dashboard YTD KPI = Performance-page AUM-weighted YTD (same number everywhere) | PASS | dash=10.5173 perf=10.5173 |
| RSK-1 | Risk | Portfolio beta = market-value-weighted beta, recomputed independently (first 40 portfolios) | PASS | 0 off: [] |
| RSK-2 | Risk | Top-10 concentration between 0 and 100% | PASS |  |
| RSK-3 | Risk | Portfolio betas in a plausible range (0.2 to 2.0) | PASS | [] |
| TRD-1 | Trading | Trade gross = quantity x price (per 100 face for bonds), 2% | PASS |  |
| TRD-2 | Trading | No trade settles before its trade date | PASS | 0 |