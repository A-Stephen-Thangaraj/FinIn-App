# Metric methodology

Implementation: `backend/app/services/finance.py`, `backend/app/api/routes/dashboard.py`, `backend/app/services/insights.py`.

| Metric | Source | Calculation |
|---|---|---|
| Total AUM | FactAUM | Sum of `Total_Aum` on one `Effective_Date` (default: latest). Never summed across dates. Only client portfolios carry FactAUM rows, so master and sub-portfolios are not double counted. |
| Net fund flows | FactAUM | `Flows_In − Flows_Out` for the period ending on the as-of date. YTD = sum of that year's monthly periods (flows are additive). |
| YTD / period returns | FactAUM_Performance | Published net returns. Firm or group aggregates are **AUM-weighted averages**. Missing values are excluded from both numerator and weights. Returns are never summed. |
| Benchmark-relative | FactAUM_Performance, FactBenchmark_Performance | Portfolio `Net_1_Month` − primary benchmark `Return_1_Month` on the latest benchmark date (identical period), then AUM-weighted. |
| Active portfolios | FactAUM | Portfolios with a FactAUM row at the as-of date. |
| Total clients | FactAccountPortfolio → DimAccount | Distinct `ClientKey` among active account–portfolio links in scope. |
| Available cash | FactCash_Balances | Sum of `Available_Cash_Balance` at the as-of date (all USD). |
| Management fee revenue | FactBilling_Invoice | Sum of `Invoice_Amount` where category = Management Fee. Each row is one fee component with a unique invoice number (verified: no duplicate numbers), so summing does not double count. |
| Holding weight | FactPosition | Position MV ÷ portfolio total MV on the same `AsOfDate`. |
| Portfolio beta, duration, convexity, OAS, YTM | RptSecurityAnalytics × FactPosition | Market-value-weighted average over securities that have the metric. |
| ESG score | RptPortfolioSummary | MV-weighted ESG. Coverage = MV with a score ÷ total MV. |
| Emissions | FactCarbon_Emission | Latest record per company. `*_Emissns_Data_Type` 1 = reported, any other code = estimated, NULL = missing. |
| Scenario P&L | Positions + RptSecurityAnalytics | Equity/fund: `V·β·Δeq` (β = 1 if missing). Rates: `V·(−ModDur·Δy + ½·Convexity·Δy²)`. Spread: `V·(−SpreadDur·Δs)`. FX: `−V·Δfx` for non-USD. Sector shock: `V·Δsector`. Read-only. |

Not provided, by design: VaR, Sharpe and similar metrics. The warehouse has no return series long enough to support them. Division by zero and missing inputs return `None`, which the UI shows as N/A.

Insight thresholds: AUM move ≥ 5% MoM, net outflow ≥ 10% of opening value, 1M relative return ≤ −1pp (High at ≤ −3pp), sector weight ≥ 35%, cash ≥ 10% of AUM.
