import csv, io, json
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from app.core.db import q, q1, execute
from app.security.auth import require, portfolio_scope, client_scope, check_portfolio, audit
from app.services import finance as f

router = APIRouter(tags=["modules"])


# ---------- performance & benchmarks ----------
@router.get("/performance")
def performance(user=Depends(require("performance"))):
    scope = portfolio_scope(user)
    rets = f.portfolio_returns(scope)
    w, p = f.in_clause("d.PortfolioKey", scope)
    aum = {r["PortfolioKey"]: r["Total_Aum"] for r in f.aum_by_portfolio(f.aum_dates()[-1], scope)}
    periods = ["Net_Mtd", "Net_Qtd", "Net_Ytd", "Net_1_Month", "Net_3_Month", "Net_6_Month", "Net_12_Month", "Net_3_Year", "Net_5_Year"]
    agg = {k: f.weighted([(r[k], aum.get(r["PortfolioKey"])) for r in rets]) for k in periods}
    share = q("""SELECT Shareclass_Name name, As_Of_Date date, Gross_Ytd gross_ytd, Net_Ytd net_ytd, Gross_1_Month gross_1m,
                 Net_1_Month net_1m, Benchmark_Name benchmark, Benchmark_Gross_Ytd bm_ytd FROM ims__FactShare_Class_Performance
                 WHERE As_Of_Date=(SELECT max(As_Of_Date) FROM ims__FactShare_Class_Performance)""")
    bm = q("""SELECT b.BenchmarkCode code, b.BenchMarkName name, bp.Performance_Date date, bp.Return_1_Month r1m,
              bp.Return_3_Months r3m, bp.Return_6_Months r6m, bp.Return_1_Year r1y, bp.Return_3_Years r3y, bp.Return_5_Years r5y
              FROM ims__FactBenchmark_Performance bp JOIN ims__DimBenchmark b ON b.BenchmarkKey=bp.Benchmark_Key ORDER BY 3""")
    attrib = q("""SELECT PFBMCode code, SectorGICS sector, max(EffectiveDt) date, sum(HoldingsMarketValue) mv,
                  avg(MarketValueReturnMonth) ret_m, avg(MarketValueReturnYear) ret_y FROM ims__RptPerformanceAttribution
                  WHERE EffectiveDt=(SELECT max(EffectiveDt) FROM ims__RptPerformanceAttribution) GROUP BY 1,2""")
    wp, pp = f.in_clause("d.PortfolioKey", scope)
    peers = q(f"""SELECT pc.* FROM ims__RptPortfolioPeerComparison pc JOIN ims__DimPortfolio d ON d.PortfolioCode=pc.PortfolioCode WHERE 1=1 {wp}""", pp)
    best = q(f"""SELECT s.LongName name, s.ShortName ticker, sp.PortfolioCode portfolio, sp.Return_YTD ytd
                 FROM ims__FactPortfolioSecurityPerformance sp JOIN ims__DimSecurity s ON s.SecurityKey=sp.SecurityKey
                 JOIN ims__DimPortfolio d ON d.PortfolioCode=sp.PortfolioCode
                 WHERE sp.PerformanceDate=(SELECT max(PerformanceDate) FROM ims__FactPortfolioSecurityPerformance) AND sp.Return_YTD IS NOT NULL {w}
                 ORDER BY sp.Return_YTD DESC""", p)
    return {"portfolios": rets, "aggregate": agg, "share_classes": share, "benchmarks": bm, "attribution": attrib,
            "peers": peers, "best": best[:10], "worst": best[-10:][::-1],
            "methodology": "Aggregate = AUM-weighted average of published net returns at the latest AUM date; returns are never summed across portfolios or periods. Benchmarks compared on identical periods."}


# ---------- risk ----------
@router.get("/risk")
def risk(user=Depends(require("risk"))):
    scope = portfolio_scope(user)
    w, p = f.in_clause("p.PortfolioKey", scope)
    rk, rdate = f.security_risk()
    pos_date = f.latest("ims__FactPosition", "AsOfDate")
    pos = q(f"""SELECT p.PortfolioKey, p.PortfolioCode, p.SecurityKey, p.MarketValue, s.SectorGICS, c.Name country, cur.Code currency,
                COALESCE(ac.ParentAssetClassName, ac.AssetClassName) ac FROM ims__FactPosition p
                JOIN ims__DimPortfolio d ON d.PortfolioKey=p.PortfolioKey AND d.PortfolioType='Client'
                JOIN ims__DimSecurity s ON s.SecurityKey=p.SecurityKey LEFT JOIN ims__DimCountry c ON c.CountryKey=s.CountryKey
                LEFT JOIN ims__DimCurrency cur ON cur.CurrencyKey=s.CurrencyKey
                LEFT JOIN ims__DimLinkAssetClass ac ON ac.LinkAssetClassKey=s.LinkAssetClassKey WHERE p.AsOfDate=? {w}""", (pos_date, *p))
    by_pf = {}
    for r in pos:
        by_pf.setdefault(r["PortfolioCode"], []).append(r)
    pfs = []
    for code, rows in by_pf.items():
        tot = sum(x["MarketValue"] or 0 for x in rows)
        sect = f.group_mv(rows, "SectorGICS")
        top = sorted(rows, key=lambda x: -(x["MarketValue"] or 0))[:10]
        g = lambda m: f.weighted([(rk.get(x["SecurityKey"], {}).get(m), x["MarketValue"]) for x in rows])
        pfs.append({"code": code, "id": rows[0]["PortfolioKey"], "mv": tot, "beta": g("Beta"), "mod_dur": g("ModifiedDur"),
                    "convexity": g("Convexity"), "oas": g("OAS"), "ytm": g("YTM"),
                    "top10": f.safe_div(sum(x["MarketValue"] or 0 for x in top), tot) and sum(x["MarketValue"] or 0 for x in top) / tot * 100,
                    "max_sector": sect[0]["name"] if sect else None, "max_sector_pct": sect[0]["weight"] if sect else None,
                    "sectors": {s["name"]: s["weight"] for s in sect}})
    krd = q("""SELECT avg(KeyRateDur6M) "6M", avg(KeyRateDur1Yr) "1Y", avg(KeyRateDur2y) "2Y", avg(KeyRateDur3y) "3Y",
               avg(KeyRateDur5y) "5Y", avg(KeyRateDur7y) "7Y", avg(KeyRateDur10y) "10Y" FROM ims__RptSecurityAnalytics
               WHERE EffectiveDt=? AND ModifiedDur IS NOT NULL""", (rdate,))[0]
    wl, pl = f.in_clause("d.PortfolioKey", scope)
    liq = q(f"""SELECT l.PortfolioCode code, l.Date date, l.HoldingsMarketValue mv, l.LiquidationAmount liquidation
                FROM ims__RptEndogenousLiquidity l JOIN ims__DimPortfolio d ON d.PortfolioCode=l.PortfolioCode
                WHERE l.Date=(SELECT max(Date) FROM ims__RptEndogenousLiquidity) {wl}""", pl)
    thresholds = q("SELECT * FROM ims__RptThresholdPeriod ORDER BY MVStartDate DESC")
    vol = q("""SELECT s.LongName name, s.ShortName ticker, r.EquityVolatility vol FROM ims__FactRiskAnalytics r
             JOIN ims__DimSecurity s ON s.SecurityKey=r.SecurityKey WHERE r.EffectiveDt=(SELECT max(EffectiveDt) FROM ims__FactRiskAnalytics)
             AND r.EquityVolatility IS NOT NULL ORDER BY r.EquityVolatility DESC LIMIT 15""")
    return {"as_of": pos_date, "risk_date": rdate, "portfolios": sorted(pfs, key=lambda x: -x["mv"]),
            "sector": f.group_mv(pos, "SectorGICS"), "country": f.group_mv(pos, "country"), "currency": f.group_mv(pos, "currency"),
            "key_rate_duration": krd, "liquidity": liq, "thresholds": thresholds, "volatility": vol,
            "methodology": "Portfolio metrics are market-value-weighted averages of RptSecurityAnalytics. No VaR or Sharpe ratios are shown: the warehouse has no return series long enough to support them."}


# ---------- trading ----------
@router.get("/orders")
def orders(status: str | None = None, limit: int = 500, user=Depends(require("trading"))):
    where, params = "", []
    if status:
        where = " AND o.Order_Status=?"; params.append(status)
    if user["role"] == "TRADER":
        where += " AND o.Trader_Code=?"; params.append(user["trader_code"])
    rows = q(f"""SELECT o.*, b.Name broker FROM ims__FactOrder o LEFT JOIN ims__DimBroker b ON b.BrokerKey=o.Executing_Broker_Key
                 WHERE 1=1 {where} ORDER BY o.Order_Created_Datetime DESC LIMIT ?""", (*params, min(limit, 3000)))
    summary = q(f"SELECT Order_Status status, count(*) n, sum(Ordered_Amount) amount FROM ims__FactOrder o WHERE 1=1 {where.replace(' AND o.Order_Status=?', '')} GROUP BY 1",
                tuple(x for x in params if x != status))
    brokers = q("""SELECT b.Name broker, count(*) trades, sum(t.Gross_Amount) gross, sum(t.Commission_Amount) commission
                   FROM ims__FactTrade t JOIN ims__DimBroker b ON b.BrokerKey=t.Executing_Broker_Key GROUP BY 1 ORDER BY 3 DESC""")
    return {"items": rows, "summary": summary, "brokers": brokers}


@router.get("/orders/{key}")
def order_detail(key: int, user=Depends(require("trading"))):
    o = q1("SELECT * FROM ims__FactOrder WHERE Order_Key=?", (key,))
    if not o:
        raise HTTPException(404)
    allocs = q("SELECT * FROM ims__FactOrder_Allocation WHERE Order_Key=?", (key,))
    trades = q("SELECT * FROM ims__FactTrade WHERE Trade_Block_Id=?", (f"BLK-{key}",))
    steps = [("Created", o["Order_Created_Datetime"]), ("Submitted", o["Submitted_Datetime"]), ("Placed", o["Placement_Datetime"])]
    steps += [("Executed", t["Last_Execution_Time"]) for t in trades]
    if o["Cancelled_Date"]:
        steps.append(("Cancelled", o["Cancelled_Date"]))
    steps.append(("Settlement", o["Settlement_Date"]))
    return {"order": o, "allocations": allocs, "trades": trades, "timeline": [{"step": s, "ts": t} for s, t in steps if t]}


@router.get("/trades")
def trades(limit: int = 500, user=Depends(require("trading"))):
    where, params = "", []
    if user["role"] == "TRADER":
        where = " AND t.Created_By=?"; params.append(user["trader_code"])
    rows = q(f"""SELECT t.Trade_Key, t.Trade_Id, t.Trade_Date, t.Settlement_Date, t.Transaction_Type, t.Trade_Status, t.Quantity,
                 t.Execution_Price, t.Gross_Amount, t.Net_Amount, t.Commission_Amount, t.Exchange, s.LongName security, b.Name broker
                 FROM ims__FactTrade t LEFT JOIN ims__DimSecurity s ON s.SecurityKey=t.Security_Key
                 LEFT JOIN ims__DimBroker b ON b.BrokerKey=t.Executing_Broker_Key WHERE 1=1 {where}
                 ORDER BY t.Trade_Date DESC LIMIT ?""", (*params, min(limit, 3000)))
    # only the current version of each trade allocation counts
    settle = q("""SELECT Trade_Status status, count(*) n, sum(Net_Money_Base) amount FROM ims__FactTrade_Allocation
                  WHERE Is_Current IN (1,'Y') GROUP BY 1""")
    return {"items": rows, "allocation_status": settle}


# ---------- cash ----------
@router.get("/cash")
def cash(user=Depends(require("cash"))):
    scope = portfolio_scope(user)
    w, p = f.in_clause("c.Portfolio_Key", scope)
    hist = q(f"""SELECT As_Of_Date date, sum(Closing_Balance) total, sum(Available_Cash_Balance) available, sum(Settled_Cash_Balance) settled,
                 sum(Unsettled_Cash_Balance) unsettled, sum(Cash_In_Amount) cash_in, sum(Cash_Out_Amount) cash_out, sum(Net_Cash_Movement) net
                 FROM ims__FactCash_Balances c WHERE 1=1 {w} GROUP BY 1 ORDER BY 1""", p)
    as_of = hist[-1]["date"] if hist else None
    pfs = q(f"""SELECT d.PortfolioKey id, d.PortfolioCode code, d.LongName name, cur.Code currency, c.Closing_Balance balance,
                c.Available_Cash_Balance available, c.Unsettled_Cash_Balance unsettled, c.Net_Cash_Movement net
                FROM ims__FactCash_Balances c JOIN ims__DimPortfolio d ON d.PortfolioKey=c.Portfolio_Key
                LEFT JOIN ims__DimCurrency cur ON cur.CurrencyKey=c.Currency_Key WHERE c.As_Of_Date=? {w} ORDER BY balance DESC""", (as_of, *p))
    fx = q("""SELECT As_Of_Date date, Currency_Pair pair, Fx_Rate_In_Base_Currency rate FROM ims__FactFx_Rate
              WHERE As_Of_Date >= date((SELECT max(As_Of_Date) FROM ims__FactFx_Rate), '-3 years') ORDER BY 1""")
    return {"as_of": as_of, "history": hist, "portfolios": pfs, "fx": fx,
            "note": "All cash balances are USD (Currency_Key=1), so no FX conversion is applied."}


# ---------- ESG ----------
@router.get("/esg")
def esg(user=Depends(require("esg"))):
    scope = portfolio_scope(user)
    w, p = f.in_clause("d.PortfolioKey", scope)
    summ = q(f"""SELECT r.PFBMCode code, sum(r.MarketValue) mv, sum(r.MarketValue*r.ESG)/sum(CASE WHEN r.ESG IS NOT NULL THEN r.MarketValue END) esg,
                 sum(CASE WHEN r.ESG IS NOT NULL THEN r.MarketValue ELSE 0 END)*100.0/sum(r.MarketValue) coverage
                 FROM ims__RptPortfolioSummary r JOIN ims__DimPortfolio d ON d.PortfolioCode=r.PFBMCode
                 WHERE r.EffectiveDt=(SELECT max(EffectiveDt) FROM ims__RptPortfolioSummary) {w} GROUP BY 1 ORDER BY 2 DESC""", p)
    groups = q(f"""SELECT ESGGroup name, ESGGroupSortOrder o, sum(MarketValue) value FROM ims__RptPortfolioSummary r
                   JOIN ims__DimPortfolio d ON d.PortfolioCode=r.PFBMCode WHERE r.EffectiveDt=(SELECT max(EffectiveDt) FROM ims__RptPortfolioSummary) {w}
                   GROUP BY 1,2 ORDER BY 2""", p)
    em = q("""SELECT e.Long_Comp_Name name, e.Gics_Sector_Kar sector, e.Effective_Date date, e.Scope1_Est_Watrfll scope1,
              e.Scope2_Est_Watrfll scope2, e.Scope3_Estmte_Watrfll scope3, e.Scope12_Per_Sale intensity, e.Scope12_Per_Evic per_evic,
              e.Scope1_Emissns_Data_Type s1_type, e.Scope2_Emissns_Data_Type s2_type, e.Scope3_Emissns_Data_Type s3_type
              FROM ims__FactCarbon_Emission e WHERE e.Effective_Date=(SELECT max(Effective_Date) FROM ims__FactCarbon_Emission e2 WHERE e2.Id_Bb_Global=e.Id_Bb_Global)
              ORDER BY scope1 DESC""")
    sectors = {}
    for e in em:
        s = sectors.setdefault(e["sector"] or "Unclassified", {"name": e["sector"] or "Unclassified", "scope1": 0, "scope2": 0, "scope3": 0})
        for k in ("scope1", "scope2", "scope3"):
            s[k] += e[k] or 0
    types = q("SELECT Scope1_Emissns_Data_Type t, count(*) n FROM ims__FactCarbon_Emission GROUP BY 1")
    return {"portfolios": summ, "esg_groups": groups, "emissions": em, "sector_emissions": list(sectors.values()), "data_types": types,
            "note": "Emissions data type codes come from the source (FactCarbon_Emission *_Emissns_Data_Type): 1 = reported, other codes = estimated. Missing values shown as N/A."}


# ---------- clients & advisors ----------
@router.get("/clients")
def clients(search: str = "", user=Depends(require("clients"))):
    cs = client_scope(user)
    w, p = f.in_clause("c.ClientKey", cs)
    as_of = f.aum_dates()[-1]
    rows = q(f"""SELECT c.ClientKey id, c.ClientId code, c.Name name, c.Description segment,
                 (SELECT count(*) FROM ims__DimAccount a WHERE a.ClientKey=c.ClientKey) accounts,
                 (SELECT group_concat(a.AccountKey || ':' || a.Code) FROM ims__DimAccount a WHERE a.ClientKey=c.ClientKey) account_list,
                 (SELECT sum(fa.Total_Aum) FROM ims__DimAccount a JOIN ims__FactAccountPortfolio fap ON fap.AccountKey=a.AccountKey
                    JOIN ims__DimPortfolio d ON d.PortfolioKey=fap.PortfolioKey JOIN ims__FactAUM fa ON fa.Portfolio_Code=d.PortfolioCode AND fa.Effective_Date=?
                    WHERE a.ClientKey=c.ClientKey) aum,
                 ct.Investment_Objective objective, ct.Investment_Horizon horizon, ct.Risk_Tolerance_Type risk_tolerance, h.Household_Name household
                 FROM ims__DimClient c LEFT JOIN ims__DimContact ct ON ct.Client_Key=c.ClientKey AND ct.Is_Client IN (1,'Y')
                 LEFT JOIN ims__DimHouseHold h ON h.Household_Key=ct.Household_Key
                 WHERE c.Name LIKE ? {w} GROUP BY c.ClientKey ORDER BY aum DESC NULLS LAST""", (as_of, f"%{search}%", *p))
    audit(user["email"], "SensitiveRead", "/clients", "Allowed", f"{len(rows)} clients")
    return {"as_of": as_of, "items": rows}


@router.get("/clients/{cid}")
def client_detail(cid: int, user=Depends(require("clients"))):
    cs = client_scope(user)
    if cs is not None and cid not in cs:
        audit(user["email"], "PermissionDenied", f"/clients/{cid}", "Denied")
        raise HTTPException(403, "Client not in your book")
    c = q1("SELECT * FROM ims__DimClient WHERE ClientKey=?", (cid,))
    if not c:
        raise HTTPException(404)
    contacts = q("""SELECT First_Name, Last_Name, Business_Title, Client_Segment, Investment_Objective, Investment_Horizon,
                    Risk_Tolerance_Type, Risk_Score, Relationship_Start, Report_Currency_Code FROM ims__DimContact WHERE Client_Key=?""", (cid,))
    accts = q("""SELECT a.AccountKey, a.Code, a.Name, a.InceptionDate, a.IsActive, d.PortfolioKey, d.PortfolioCode, d.LongName portfolio,
                 pl.Name plan, r.Net_Ytd ytd FROM ims__DimAccount a LEFT JOIN ims__FactAccountPortfolio fap ON fap.AccountKey=a.AccountKey
                 LEFT JOIN ims__DimPortfolio d ON d.PortfolioKey=fap.PortfolioKey LEFT JOIN ims__DimPlan pl ON pl.PlanKey=a.PlanKey
                 LEFT JOIN ims__FactAUM_Performance r ON r.Portfolio_Key=d.PortfolioKey WHERE a.ClientKey=?""", (cid,))
    audit(user["email"], "SensitiveRead", f"/clients/{cid}")
    return {"client": c, "contacts": contacts, "accounts": accts}


@router.get("/accounts/{aid}")
def account_detail(aid: int, user=Depends(require("clients"))):
    a = q1("""SELECT a.AccountKey, a.AccountId, a.Code, a.Name, a.InceptionDate, a.TerminationDate, a.IsActive, a.ExternalSystemAccountNumber,
              a.ClientKey, c.Name client, pl.Name plan, pl.IsTaxable FROM ims__DimAccount a
              LEFT JOIN ims__DimClient c ON c.ClientKey=a.ClientKey LEFT JOIN ims__DimPlan pl ON pl.PlanKey=a.PlanKey WHERE a.AccountKey=?""", (aid,))
    if not a:
        raise HTTPException(404)
    cs = client_scope(user)
    if cs is not None and a["ClientKey"] not in cs:
        audit(user["email"], "PermissionDenied", f"/accounts/{aid}", "Denied")
        raise HTTPException(403, "Account not in your book")
    portfolios = q("""SELECT d.PortfolioKey, d.PortfolioCode, d.LongName name, r.Net_Mtd mtd, r.Net_Ytd ytd, r.Net_12_Month year
                      FROM ims__FactAccountPortfolio fap JOIN ims__DimPortfolio d ON d.PortfolioKey=fap.PortfolioKey
                      LEFT JOIN ims__FactAUM_Performance r ON r.Portfolio_Key=d.PortfolioKey WHERE fap.AccountKey=?""", (aid,))
    audit(user["email"], "SensitiveRead", f"/accounts/{aid}")
    return {"account": a, "portfolios": portfolios}


@router.get("/advisors")
def advisors(user=Depends(require("advisors"))):
    as_of = f.aum_dates()[-1]
    rows = q("""SELECT ad.Advisor_Key id, ad.Advisor_Id code, ad.Advisor_Name name, ad.Hire_Date hire_date,
                count(a.Portfolio_Code) portfolios, sum(a.Total_Aum) aum, sum(a.Flows_In - a.Flows_Out) net_flows
                FROM ims__DimAdvisor ad LEFT JOIN ims__FactAUM a ON a.Advisor=ad.Advisor_Id AND a.Effective_Date=?
                GROUP BY ad.Advisor_Key ORDER BY aum DESC""", (as_of,))
    if user["role"] == "ADVISOR":
        mine = {r["AdvisorKey"] for r in q("SELECT DISTINCT AdvisorKey FROM app__UserAdvisorMap WHERE UserId=?", (user["id"],))}
        rows = [r for r in rows if r["id"] in mine]
    start = f"{int(as_of[:4]) - 1}{as_of[4:]}"
    hist = q("""SELECT ad.Advisor_Name name, ad.Advisor_Id code, a.Effective_Date date, sum(a.Total_Aum) aum, sum(a.Flows_In - a.Flows_Out) flows
                FROM ims__FactAUM a JOIN ims__DimAdvisor ad ON ad.Advisor_Id=a.Advisor WHERE a.Effective_Date>=? AND a.Effective_Date<=?
                GROUP BY ad.Advisor_Id, a.Effective_Date ORDER BY a.Effective_Date""", (start, as_of))
    codes = {r["code"] for r in rows}
    hist = [h for h in hist if h["code"] in codes]
    for r in rows:
        mine_h = [h for h in hist if h["code"] == r["code"]]
        first = mine_h[0]["aum"] if mine_h else None
        r["flows_12m"] = sum(h["flows"] or 0 for h in mine_h[1:]) if mine_h else None
        r["change_12m"] = (r["aum"] / first - 1) * 100 if first and r["aum"] is not None else None
    return {"as_of": as_of, "items": rows, "history": hist}


# ---------- billing ----------
@router.get("/billing")
def billing(user=Depends(require("billing"))):
    inv = q("""SELECT Invoice_Number, Invoice_Date, Portfolio_Code, Portfolio_Name, Billing_Group_Name, Billing_Profile_Name,
               Fee_Component, Invoice_Category, Market_Value, Calculated_Fees, Discount_Amount, Adjustments, Taxes, Invoice_Amount,
               Invoice_Status FROM ims__FactBilling_Invoice ORDER BY Invoice_Date DESC""")
    monthly = q("""SELECT substr(Invoice_Date,1,7) month, sum(Invoice_Amount) amount, sum(Taxes) taxes, sum(Discount_Amount) discounts,
                   sum(Adjustments) adjustments, count(*) n FROM ims__FactBilling_Invoice GROUP BY 1 ORDER BY 1""")
    by_pf = q("SELECT Portfolio_Code code, Portfolio_Name name, sum(Invoice_Amount) amount FROM ims__FactBilling_Invoice GROUP BY 1 ORDER BY 3 DESC")
    by_profile = q("SELECT Billing_Profile_Name name, sum(Invoice_Amount) value FROM ims__FactBilling_Invoice GROUP BY 1 ORDER BY 2 DESC")
    by_comp = q("SELECT Fee_Component name, sum(Invoice_Amount) value FROM ims__FactBilling_Invoice GROUP BY 1")
    status = q("SELECT Invoice_Status name, count(*) n, sum(Invoice_Amount) value FROM ims__FactBilling_Invoice GROUP BY 1")
    profiles = q("SELECT * FROM ims__DimBilling_Profile")
    return {"invoices": inv, "monthly": monthly, "by_portfolio": by_pf, "by_profile": by_profile, "by_component": by_comp,
            "status": status, "profiles": profiles,
            "note": "Each FactBilling_Invoice row is one fee component (TIER1/TIER2) with its own unique invoice number; totals sum components once."}


# ---------- securities ----------
@router.get("/securities")
def securities(search: str = "", asset_class: str | None = None, user=Depends(require("securities"))):
    rdate = f.latest("ims__RptSecurityAnalytics", "EffectiveDt")
    where, params = "", [rdate, f"%{search}%", f"%{search}%"]
    if asset_class:
        where = " AND COALESCE(ac.ParentAssetClassName, ac.AssetClassName)=?"; params.append(asset_class)
    return q(f"""SELECT s.SecurityKey id, s.LongName name, s.ShortName ticker, s.ProductType, s.SectorGICS sector, s.IndustryGICS industry,
                 c.Name country, cur.Code currency, COALESCE(ac.ParentAssetClassName, ac.AssetClassName) asset_class,
                 r.MarketPrice price, r.DividendYield, r.PE, r.Beta, r.ModifiedDur, r.YTM, r.ESG, r.TwelveMCPR ret_12m
                 FROM ims__DimSecurity s LEFT JOIN ims__RptSecurityAnalytics r ON r.SecurityKey=s.SecurityKey AND r.EffectiveDt=?
                 LEFT JOIN ims__DimCountry c ON c.CountryKey=s.CountryKey LEFT JOIN ims__DimCurrency cur ON cur.CurrencyKey=s.CurrencyKey
                 LEFT JOIN ims__DimLinkAssetClass ac ON ac.LinkAssetClassKey=s.LinkAssetClassKey
                 WHERE (s.LongName LIKE ? OR s.ShortName LIKE ?) {where} ORDER BY s.LongName""", params)


@router.get("/securities/{sid}")
def security(sid: int, user=Depends(require("securities"))):
    s = q1("""SELECT s.*, i.Name issuer, c.Name country, cur.Code currency, ac.AssetClassName, st.* FROM ims__DimSecurity s
              LEFT JOIN ims__DimIssuer i ON i.IssuerKey=s.IssuerKey LEFT JOIN ims__DimCountry c ON c.CountryKey=s.CountryKey
              LEFT JOIN ims__DimCurrency cur ON cur.CurrencyKey=s.CurrencyKey
              LEFT JOIN ims__DimLinkAssetClass ac ON ac.LinkAssetClassKey=s.LinkAssetClassKey
              LEFT JOIN ims__DimLinkSecurityType st ON st.LinkSecurityTypeKey=s.LinkSecurityTypeKey WHERE s.SecurityKey=?""", (sid,))
    if not s:
        raise HTTPException(404)
    ids = q("SELECT IdentifierType type, CASE WHEN Identifier NOT LIKE '<%' THEN Identifier END value FROM ims__DimSecurityIdentifier WHERE SecurityKey=?", (sid,))
    analytics = q1("SELECT * FROM ims__RptSecurityAnalytics WHERE SecurityKey=? ORDER BY EffectiveDt DESC LIMIT 1", (sid,))
    if analytics:
        analytics.pop("ISIN", None)  # malformed in source; identifiers come from DimSecurityIdentifier
    prices = q("""SELECT EffectiveDt date, MarketPrice price FROM ims__FactDollarAnalyticsTickHistory WHERE SecurityKey=? ORDER BY 1""", (sid,))
    scope = portfolio_scope(user)
    w, p = f.in_clause("p.PortfolioKey", scope)
    held = q(f"""SELECT d.PortfolioKey id, d.PortfolioCode code, d.LongName name, p.Quantity, p.MarketValue FROM ims__FactPosition p
                 JOIN ims__DimPortfolio d ON d.PortfolioKey=p.PortfolioKey WHERE p.SecurityKey=? AND p.AsOfDate=(SELECT max(AsOfDate) FROM ims__FactPosition) {w}
                 ORDER BY p.MarketValue DESC""", (sid, *p))
    return {"security": s, "identifiers": ids, "analytics": analytics, "prices": prices, "portfolios": held}


# ---------- scenarios ----------
class ScenarioIn(BaseModel):
    portfolio_id: int
    equity_pct: float = Field(0, ge=-80, le=80)
    rate_bp: float = Field(0, ge=-500, le=500)
    spread_bp: float = Field(0, ge=-500, le=1000)
    fx_pct: float = Field(0, ge=-50, le=50)
    redemption_pct: float = Field(0, ge=0, le=50)   # client outflows as % of AUM
    sector_shocks: dict[str, float] = {}
    allocation: dict[str, float] | None = None
    name: str | None = None


def _scenario(body: ScenarioIn, user, request):
    d = q1("SELECT PortfolioCode FROM ims__DimPortfolio WHERE PortfolioKey=?", (body.portfolio_id,))
    if not d:
        raise HTTPException(404)
    check_portfolio(user, body.portfolio_id, request.url.path)
    if body.allocation and abs(sum(body.allocation.values()) - 100) > 0.5:
        raise HTTPException(422, "Allocation weights must sum to 100%")
    return d["PortfolioCode"]


@router.post("/scenarios/calculate")
def scenario_calc(body: ScenarioIn, request: Request, user=Depends(require("scenarios"))):
    code = _scenario(body, user, request)
    inp = f.scenario_inputs(code)
    res = f.scenario(code, body.equity_pct, body.rate_bp, body.spread_bp, body.fx_pct, body.sector_shocks, body.allocation, inp)
    # 3D landscape: equity shock x rate shock grid, other inputs held
    grid = []
    for e in range(-30, 31, 10):
        for r in range(-200, 201, 100):
            v = f.scenario(code, e, r, body.spread_bp, body.fx_pct, body.sector_shocks, body.allocation, inp)
            grid.append({"equity_pct": e, "rate_bp": r, "pnl_pct": v["pnl_pct"]})
    res["landscape"] = grid
    res["metrics"] = _scenario_metrics(code, body, res, inp)
    return res


def _scenario_metrics(code, body, res, inp):
    """Asset-manager view of the scenario: AUM and fee revenue at risk, liquidity against redemptions, sensitivities."""
    rows, _, risk = inp
    base, after_mkt = res["baseline_value"], res["scenario_value"]
    # sensitivities on today's holdings, in dollars
    dv01 = cs01 = eq_delta = fx_exp = 0.0
    for r in rows:
        v, rk = r["MarketValue"] or 0, risk.get(r["SecurityKey"], {})
        dv01 += v * (rk.get("ModifiedDur") or 0) / 10000
        cs01 += v * (rk.get("SpreadDur") or 0) / 10000
        if r["ProductType"] in ("Equity", "Fund") or (r["AssetClassGroup"] or "").startswith(("Equity", "Funds")):
            eq_delta += v * (rk.get("Beta") or 1) / 100
        if r["Currency"] and r["Currency"] != "USD":
            fx_exp += v
    # fee rate: last 12 months of calculated fees over average billed market value
    # fee rate: fees actually charged over the last 12 months (all components, any billing frequency) over average billed market value
    fee = q1("""SELECT sum(Calculated_Fees) fees, avg(Market_Value) mv FROM ims__FactBilling_Invoice WHERE Portfolio_Code=?
                AND Invoice_Date >= date((SELECT max(Invoice_Date) FROM ims__FactBilling_Invoice), '-12 months')""", (code,)) or {}
    fee_bps = fee["fees"] / fee["mv"] * 10000 if fee.get("fees") and fee.get("mv") else None
    cash_row = q1("""SELECT Available_Cash_Balance avail FROM ims__FactCash_Balances c JOIN ims__DimPortfolio d ON d.PortfolioKey=c.Portfolio_Key
                     WHERE d.PortfolioCode=? ORDER BY As_Of_Date DESC LIMIT 1""", (code,))
    cash = (cash_row or {}).get("avail") or 0
    redemption = after_mkt * body.redemption_pct / 100
    aum_after = after_mkt - redemption
    liquid = sum((r["MarketValue"] or 0) for r in rows if (r["AssetClassGroup"] or "").startswith(("Cash", "Money")))
    rev = lambda aum: aum * fee_bps / 10000 if fee_bps is not None else None
    return {
        "aum_before": base, "aum_after": aum_after, "market_pnl": after_mkt - base, "redemptions": -redemption,
        "fee_bps": fee_bps, "revenue_before": rev(base), "revenue_after": rev(aum_after),
        "revenue_change": (rev(aum_after) - rev(base)) if fee_bps is not None else None,
        "cash": cash, "liquid_assets": cash + liquid,
        "liquidity_coverage": ((cash + liquid) / redemption) if redemption else None,
        "dv01": dv01, "cs01": cs01, "equity_delta": eq_delta, "fx_exposure": fx_exp,
        "fx_exposure_pct": fx_exp / base * 100 if base else None,
        "notes": ["Fee rate = fees charged over the last 12 months ÷ average billed market value",
                  "Revenue figures are annual run-rates at the new AUM, before any change in fee schedule",
                  "Redemptions are taken after the market move; liquidity coverage = available cash and cash-like holdings ÷ redemptions",
                  "DV01 / CS01 = dollar change for a 1bp move in rates / credit spreads; equity delta = dollar change for a 1% market move"]}


@router.post("/scenarios")
def scenario_save(body: ScenarioIn, request: Request, user=Depends(require("scenarios"))):
    code = _scenario(body, user, request)
    res = f.scenario(code, body.equity_pct, body.rate_bp, body.spread_bp, body.fx_pct, body.sector_shocks, body.allocation)
    sid = execute("INSERT INTO app_scenarios(user_id,name,portfolio_code,params_json,result_json) VALUES (?,?,?,?,?)",
                  (user["id"], body.name or f"{code} scenario", code, body.model_dump_json(),
                   json.dumps({k: res[k] for k in ("baseline_value", "scenario_value", "pnl", "pnl_pct", "as_of")})))
    return {"id": sid}


@router.get("/scenarios")
def scenario_list(user=Depends(require("scenarios"))):
    return q("SELECT * FROM app_scenarios WHERE user_id=? ORDER BY id DESC", (user["id"],))


# ---------- exports ----------
EXPORTS = {
    "portfolios": ("portfolios", lambda u: __import__("app.api.routes.portfolios", fromlist=["x"]).list_portfolios(user=u)["items"]),
    "billing": ("billing", lambda u: billing(user=u)["invoices"]),
    "orders": ("trading", lambda u: orders(user=u)["items"]),
    "cash": ("cash", lambda u: cash(user=u)["portfolios"]),
}


@router.get("/exports/{name}")
def export(name: str, fmt: str = "csv", user=Depends(require("export"))):
    if name not in EXPORTS or EXPORTS[name][0] not in user["modules"]:
        audit(user["email"], "Export", name, "Denied")
        raise HTTPException(403, "Export not permitted")
    rows = EXPORTS[name][1](user)
    audit(user["email"], "Export", name, "Allowed", f"{len(rows)} rows {fmt}")
    if fmt == "xlsx":
        import openpyxl
        wb = openpyxl.Workbook(); ws = wb.active
        if rows:
            ws.append(list(rows[0])); [ws.append(list(r.values())) for r in rows]
        buf = io.BytesIO(); wb.save(buf); buf.seek(0)
        return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                                 headers={"Content-Disposition": f"attachment; filename={name}.xlsx"})
    buf = io.StringIO()
    if rows:
        wr = csv.DictWriter(buf, fieldnames=list(rows[0])); wr.writeheader(); wr.writerows(rows)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": f"attachment; filename={name}.csv"})
