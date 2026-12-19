# Demo readiness

**Verdict: GO for a data-driven walkthrough (dashboard, portfolios, holdings, risk, billing, cash, scenarios, role switcher, exports). NO-GO for showing the AI chat as conversational.**

## Demo script (about 10 min)
1. Dashboard as Admin: AUM $258.47M (68 portfolios, as-of 2026-12-08), YTD return 10.52%, fees $1.51M YTD.
2. Allocation views: asset class, sector, country, currency (each sums to 100%).
3. Portfolio list > one portfolio > holdings (weights 100%) > export CSV.
4. Risk and ESG, Cash, Billing (525 invoices, $2.70M).
5. Scenario Lab: run, save, compare.
6. Role switcher: PM sees 18 portfolios and is blocked from Billing; Viewer sees reduced modules.
7. Skip the AI chat, or say it is a summary stub.

## Known limitations
- AI chat is a fixed summary, not conversational.
- Data is a bundled snapshot of the workbook; changes need a re-export.
- Excel export is HTML-based `.xls`.
- 8 stale open orders from 2026-12-07; no VaR/Sharpe by design (METRICS.md).
- Old Fabric URL still runs the old build (and the old fee figure) until its owner redeploys.

## Likely tough questions
Why $1.51M fees, not $2.35M? (Invoices carry two tiers; revenue is counted once per invoice.) Why do cumulative returns exceed 250%? (10-year-old model portfolios, about 14% p.a.) Why do some portfolios show N/A performance? (No published performance; excluded from weighted averages.) Why do non-USD positions not equal qty x price? (Values are in USD; local price x FX.) Is the chat live? (No.)
