from fastapi import APIRouter, Depends
from app.core.db import q
from app.security.auth import require, portfolio_scope
from app.services import finance as f
from app.services.insights import build_insights

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def filt(strategy=None, group=None):
    extra, params = "", []
    if strategy:
        extra += " AND d.StrategyCode=?"; params.append(strategy)
    if group:
        extra += " AND d.PortfolioGroupCode=?"; params.append(group)
    return extra, tuple(params)


@router.get("/filters")
def filters(user=Depends(require("dashboard"))):
    return {"dates": f.aum_dates()[::-1],
            "strategies": q("SELECT Code code, Name name FROM ims__DimStrategy WHERE ParentId IS NOT NULL ORDER BY Name"),
            "groups": q("SELECT Code code, Name name FROM ims__DimPortfolio_Group ORDER BY 2"),
            "benchmarks": q("SELECT BenchmarkCode code, BenchMarkName name FROM ims__DimBenchmark ORDER BY 2"),
            "currencies": ["USD"]}


@router.get("/aum-history")
def aum_history(strategy: str | None = None, group: str | None = None, user=Depends(require("dashboard"))):
    scope = portfolio_scope(user)
    w, p = f.in_clause("d.PortfolioKey", scope)
    extra, ep = filt(strategy, group)
    return q(f"""SELECT a.Effective_Date date, sum(a.Total_Aum) aum, sum(a.Security_Aum) security_aum, sum(a.Cash_Aum) cash_aum,
                 sum(a.Flows_In) flows_in, sum(a.Flows_Out) flows_out, sum(a.Flows_In - a.Flows_Out) net_flows,
                 count(*) portfolios
                 FROM ims__FactAUM a JOIN ims__DimPortfolio d ON d.PortfolioCode=a.Portfolio_Code
                 WHERE 1=1 {w} {extra} GROUP BY 1 ORDER BY 1""", (*p, *ep))


@router.get("/flows")
def flows(strategy: str | None = None, group: str | None = None, user=Depends(require("dashboard"))):
    return [{k: r[k] for k in ("date", "flows_in", "flows_out", "net_flows")} for r in aum_history(strategy, group, user)]


@router.get("/overview")
def overview(as_of: str | None = None, strategy: str | None = None, group: str | None = None, user=Depends(require("dashboard"))):
    scope = portfolio_scope(user)
    dates = f.aum_dates()
    as_of = as_of if as_of in dates else dates[-1]
    prev = dates[dates.index(as_of) - 1] if dates.index(as_of) > 0 else None
    extra, ep = filt(strategy, group)
    cur = f.aum_by_portfolio(as_of, scope, extra, ep)
    old = f.aum_by_portfolio(prev, scope, extra, ep) if prev else []
    hist = [h for h in aum_history(strategy, group, user) if h["date"] <= as_of]
    keys = {r["PortfolioKey"] for r in cur}
    aum = sum(r["Total_Aum"] or 0 for r in cur)
    aum_prev = sum(r["Total_Aum"] or 0 for r in old)
    net = sum((r["Flows_In"] or 0) - (r["Flows_Out"] or 0) for r in cur)
    ytd_flows = sum(h["net_flows"] for h in hist if h["date"][:4] == as_of[:4])
    rets = [r for r in f.portfolio_returns(scope) if r["PortfolioKey"] in keys]
    w = {r["PortfolioKey"]: r["Total_Aum"] for r in cur}
    ytd = f.weighted([(r["Net_Ytd"], w.get(r["PortfolioKey"])) for r in rets])
    rel = f.weighted([(None if r["Net_1_Month"] is None or r["Bm_1_Month"] is None else r["Net_1_Month"] - r["Bm_1_Month"],
                       w.get(r["PortfolioKey"])) for r in rets])
    wc, pc = f.in_clause("Portfolio_Key", scope)
    cash = q(f"SELECT As_Of_Date date, sum(Available_Cash_Balance) v FROM ims__FactCash_Balances WHERE 1=1 {wc} GROUP BY 1 ORDER BY 1", pc)
    cash_now = next((c["v"] for c in cash if c["date"] == as_of), None)
    cash_prev = next((c["v"] for c in cash if c["date"] == prev), None)
    wb, pb = f.in_clause("Portfolio_Id", scope)
    fees = q(f"""SELECT substr(Invoice_Date,1,7) m, sum(Invoice_Amount) v FROM ims__FactBilling_Invoice
                 WHERE Invoice_Category='Management Fee' {wb} GROUP BY 1 ORDER BY 1""", pb)
    fee_ytd = sum(x["v"] for x in fees if x["m"][:4] == as_of[:4])
    fee_prev_ytd = sum(x["v"] for x in fees if x["m"][:4] == str(int(as_of[:4]) - 1) and x["m"][5:7] <= as_of[5:7])
    wa, pa = f.in_clause("fap.PortfolioKey", scope)
    clients = q(f"""SELECT count(DISTINCT a.ClientKey) n FROM ims__FactAccountPortfolio fap JOIN ims__DimAccount a
                    ON a.AccountKey=fap.AccountKey WHERE fap.IsActive=1 {wa}""", pa)[0]["n"]
    alerts = [i for i in build_insights(scope) if i["severity"] == "High"]
    spark = lambda key: [h[key] for h in hist][-12:]
    kpis = [
        {"id": "aum", "label": "Total Assets Under Management", "value": aum, "format": "currency",
         "change": f.pct_change(aum, aum_prev), "change_type": "pct", "comparison": f"vs {prev[:10] if prev else 'N/A'}",
         "spark": spark("aum"), "link": "/portfolios",
         "definition": "Sum of FactAUM.Total_Aum for client portfolios at the selected as-of date. Master/model portfolios carry no FactAUM rows, so no double counting."},
        {"id": "flows", "label": "Net Fund Flows", "value": net, "format": "currency", "change": ytd_flows, "change_type": "abs",
         "comparison": "YTD net flows", "spark": spark("net_flows"), "link": "/cash",
         "definition": "Flows_In minus Flows_Out for the period ending on the as-of date (FactAUM). Flows are summable; YTD sums the monthly periods."},
        {"id": "ytd", "label": "YTD Return (net)", "value": ytd, "format": "pct", "change": None, "comparison": "AUM-weighted",
         "spark": [], "link": "/performance",
         "definition": "AUM-weighted average of FactAUM_Performance.Net_Ytd. Portfolios without a YTD figure are excluded from numerator and weights. Returns are never summed."},
        {"id": "rel", "label": "Benchmark-relative Return (1M)", "value": rel, "format": "pct", "change": None,
         "comparison": "vs primary benchmark, same 1-month period", "spark": [], "link": "/benchmarks",
         "definition": "AUM-weighted average of (portfolio Net_1_Month − primary benchmark Return_1_Month) on the latest benchmark date."},
        {"id": "active", "label": "Active Portfolios", "value": len(cur), "format": "int",
         "change": len(cur) - len(old) if old else None, "change_type": "abs", "comparison": "vs prior period",
         "spark": spark("portfolios"), "link": "/portfolios", "definition": "Client portfolios with a FactAUM record at the as-of date."},
        {"id": "clients", "label": "Total Clients", "value": clients, "format": "int", "change": None, "comparison": "active account links",
         "spark": [], "link": "/clients", "definition": "Distinct DimAccount.ClientKey linked to in-scope portfolios via active FactAccountPortfolio rows."},
        {"id": "cash", "label": "Available Cash", "value": cash_now, "format": "currency", "change": f.pct_change(cash_now, cash_prev),
         "change_type": "pct", "comparison": "vs prior period", "spark": [c["v"] for c in cash if c["date"] <= as_of][-12:],
         "link": "/cash", "definition": "Sum of FactCash_Balances.Available_Cash_Balance at the as-of date (all balances USD)."},
        {"id": "fees", "label": "Management Fee Revenue (YTD)", "value": fee_ytd, "format": "currency",
         "change": f.pct_change(fee_ytd, fee_prev_ytd), "change_type": "pct", "comparison": "vs same period last year",
         "spark": [x["v"] for x in fees][-12:], "link": "/billing",
         "definition": "Sum of FactBilling_Invoice.Invoice_Amount (Management Fee) by invoice date. Each row is one fee component with a unique invoice number, so no double counting."},
        {"id": "alerts", "label": "Risk Alerts", "value": len(alerts), "format": "int", "change": None, "comparison": "high-severity rules",
         "spark": [], "link": "/insights", "definition": "Count of high-severity rule-based insights (see Investment Insights)."},
    ]
    return {"as_of": as_of, "previous": prev, "kpis": kpis}


@router.get("/allocation")
def allocation(as_of: str | None = None, user=Depends(require("dashboard"))):
    scope = portfolio_scope(user)
    w, p = f.in_clause("p.PortfolioKey", scope)
    as_of = as_of or f.latest("ims__FactPosition", "AsOfDate")
    rows = q(f"""SELECT COALESCE(ac.ParentAssetClassName, ac.AssetClassName) asset_class, s.SectorGICS sector,
                 c.Name country, c.Code country_code, cur.Code currency, p.MarketValue
                 FROM ims__FactPosition p JOIN ims__DimPortfolio d ON d.PortfolioKey=p.PortfolioKey AND d.PortfolioType='Client'
                 JOIN ims__DimSecurity s ON s.SecurityKey=p.SecurityKey
                 LEFT JOIN ims__DimLinkAssetClass ac ON ac.LinkAssetClassKey=s.LinkAssetClassKey
                 LEFT JOIN ims__DimCountry c ON c.CountryKey=s.CountryKey
                 LEFT JOIN ims__DimCurrency cur ON cur.CurrencyKey=s.CurrencyKey
                 WHERE p.AsOfDate=? {w}""", (as_of, *p))
    top = q(f"""SELECT s.LongName name, s.ShortName ticker, sum(p.MarketValue) value FROM ims__FactPosition p
                JOIN ims__DimPortfolio d ON d.PortfolioKey=p.PortfolioKey AND d.PortfolioType='Client'
                JOIN ims__DimSecurity s ON s.SecurityKey=p.SecurityKey WHERE p.AsOfDate=? {w}
                GROUP BY s.SecurityKey ORDER BY value DESC LIMIT 10""", (as_of, *p))
    return {"as_of": as_of, "asset_class": f.group_mv(rows, "asset_class"), "sector": f.group_mv(rows, "sector"),
            "country": [{**g, "code": next((r["country_code"] for r in rows if r["country"] == g["name"]), None)}
                        for g in f.group_mv(rows, "country")],
            "currency": f.group_mv(rows, "currency"), "top_holdings": top,
            "note": "Client portfolios only (master/model portfolios excluded to avoid double counting)."}


@router.get("/insights")
def insights(user=Depends(require("insights"))):
    return build_insights(portfolio_scope(user))
