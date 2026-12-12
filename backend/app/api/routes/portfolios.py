from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from app.core.db import q, q1, execute
from app.security.auth import require, portfolio_scope, check_portfolio
from app.services import finance as f

router = APIRouter(prefix="/portfolios", tags=["portfolios"])


def _get(pid: int, user, request):
    d = q1("""SELECT d.*, s.Name StrategyName, g.Name GroupName, b.BenchMarkName, c.Name CustodianName
              FROM ims__DimPortfolio d LEFT JOIN ims__DimStrategy s ON s.Code=d.StrategyCode
              LEFT JOIN ims__DimPortfolio_Group g ON g.Code=d.PortfolioGroupCode
              LEFT JOIN ims__DimBenchmark b ON b.BenchmarkCode=d.PrimaryBenchmarkCode
              LEFT JOIN ims__DimCustodian c ON c.Code=d.CustodianCode WHERE d.PortfolioKey=?""", (pid,))
    if not d:
        raise HTTPException(404, "Portfolio not found")
    check_portfolio(user, pid, request.url.path)
    return d


@router.get("")
def list_portfolios(search: str = "", strategy: str | None = None, group: str | None = None, status: str | None = None,
                    user=Depends(require("portfolios"))):
    scope = portfolio_scope(user)
    w, p = f.in_clause("d.PortfolioKey", scope)
    as_of = f.aum_dates()[-1]
    pos_date = f.latest("ims__FactPosition", "AsOfDate")
    rows = q(f"""SELECT d.PortfolioKey id, d.PortfolioCode code, d.LongName name, d.PortfolioType type, d.StrategyCode strategy,
                 s.Name strategy_name, d.PortfolioGroupCode grp, d.PrimaryBenchmarkCode benchmark, b.BenchMarkName benchmark_name,
                 CASE WHEN d.IsActive=1 THEN 'Active' ELSE 'Inactive' END status,
                 a.Total_Aum aum, a.Cash_Aum cash, r.Net_Ytd ytd, r.Net_1_Month m1, bp.Return_1_Month bm1,
                 (SELECT count(*) FROM ims__FactPosition p WHERE p.PortfolioKey=d.PortfolioKey AND p.AsOfDate=?) holdings,
                 EXISTS(SELECT 1 FROM app_watchlist wl WHERE wl.user_id=? AND wl.portfolio_code=d.PortfolioCode) watched
                 FROM ims__DimPortfolio d LEFT JOIN ims__DimStrategy s ON s.Code=d.StrategyCode
                 LEFT JOIN ims__DimBenchmark b ON b.BenchmarkCode=d.PrimaryBenchmarkCode
                 LEFT JOIN ims__FactAUM a ON a.Portfolio_Code=d.PortfolioCode AND a.Effective_Date=?
                 LEFT JOIN ims__FactAUM_Performance r ON r.Portfolio_Key=d.PortfolioKey
                 LEFT JOIN ims__FactBenchmark_Performance bp ON bp.Benchmark_Key=b.BenchmarkKey
                   AND bp.Performance_Date=(SELECT max(Performance_Date) FROM ims__FactBenchmark_Performance)
                 WHERE (d.LongName LIKE ? OR d.PortfolioCode LIKE ?) {w}
                 ORDER BY a.Total_Aum DESC NULLS LAST""", (pos_date, user["id"], as_of, f"%{search}%", f"%{search}%", *p))
    for r in rows:
        r["relative"] = None if r["m1"] is None or r["bm1"] is None else r["m1"] - r["bm1"]
        r["cash_pct"] = f.safe_div(r["cash"], r["aum"]) and r["cash"] / r["aum"] * 100
    rows = [r for r in rows if (not strategy or r["strategy"] == strategy) and (not group or r["grp"] == group)
            and (not status or r["status"] == status)]
    return {"as_of": as_of, "items": rows}


@router.post("/{pid}/watch")
def toggle_watch(pid: int, request: Request, user=Depends(require("portfolios"))):
    d = _get(pid, user, request)
    if q1("SELECT 1 x FROM app_watchlist WHERE user_id=? AND portfolio_code=?", (user["id"], d["PortfolioCode"])):
        execute("DELETE FROM app_watchlist WHERE user_id=? AND portfolio_code=?", (user["id"], d["PortfolioCode"]))
        return {"watched": False}
    execute("INSERT INTO app_watchlist VALUES (?,?)", (user["id"], d["PortfolioCode"]))
    return {"watched": True}


@router.get("/{pid}")
def detail(pid: int, request: Request, user=Depends(require("portfolios"))):
    d = _get(pid, user, request)
    aum = q("SELECT Effective_Date date, Total_Aum aum, Cash_Aum cash, Flows_In flows_in, Flows_Out flows_out FROM ims__FactAUM WHERE Portfolio_Code=? ORDER BY 1", (d["PortfolioCode"],))
    subs = q("""SELECT m.Sleeve_Id, p.PortfolioKey id, p.PortfolioCode code, p.LongName name FROM ims__DimMaster_Subportfolio m
                JOIN ims__DimPortfolio p ON p.PortfolioKey=m.Sub_Portfolio_Key WHERE m.Master_Portfolio_Key=?""", (pid,))
    accounts = q("""SELECT a.Code account, a.Name name, c.Name client, a.AccountKey account_id FROM ims__FactAccountPortfolio fap
                    JOIN ims__DimAccount a ON a.AccountKey=fap.AccountKey LEFT JOIN ims__DimClient c ON c.ClientKey=a.ClientKey
                    WHERE fap.PortfolioKey=?""", (pid,)) if "clients" in user["modules"] else []
    return {"portfolio": d, "aum_history": aum, "sub_portfolios": subs, "accounts": accounts}


@router.get("/{pid}/holdings")
def holdings(pid: int, request: Request, user=Depends(require("portfolios"))):
    d = _get(pid, user, request)
    rows, as_of = f.holdings(d["PortfolioCode"])
    return {"as_of": as_of, "items": rows}


@router.get("/{pid}/allocation")
def allocation(pid: int, request: Request, user=Depends(require("portfolios"))):
    d = _get(pid, user, request)
    rows, as_of = f.holdings(d["PortfolioCode"])
    target = q("""SELECT AllocationType, Ticker, AllocationPercentage FROM ims__FactPortfolioAllocationDetails
                  WHERE PortfolioCode=? AND EffectiveDate=(SELECT max(EffectiveDate) FROM ims__FactPortfolioAllocationDetails WHERE PortfolioCode=?)""",
               (d["PortfolioCode"], d["PortfolioCode"]))
    return {"as_of": as_of, "asset_class": f.group_mv(rows, "AssetClassGroup"), "sub_asset_class": f.group_mv(rows, "AssetClassName"),
            "sector": f.group_mv(rows, "SectorGICS"), "country": f.group_mv(rows, "Country"), "currency": f.group_mv(rows, "Currency"),
            "model_allocation": target}


@router.get("/{pid}/performance")
def performance(pid: int, request: Request, user=Depends(require("portfolios"))):
    d = _get(pid, user, request)
    ret = next((r for r in f.portfolio_returns({pid})), None)
    bm = q("""SELECT bp.Performance_Date date, bp.Return_1_Month r1m FROM ims__FactBenchmark_Performance bp
              JOIN ims__DimBenchmark b ON b.BenchmarkKey=bp.Benchmark_Key WHERE b.BenchmarkCode=? ORDER BY 1""", (d["PrimaryBenchmarkCode"],))
    sec = q("""SELECT sp.Identifier, s.LongName, s.ShortName ticker, sp.Return_MTD, sp.Return_QTD, sp.Return_YTD, sp.Return_1Year
               FROM ims__FactPortfolioSecurityPerformance sp JOIN ims__DimSecurity s ON s.SecurityKey=sp.SecurityKey
               WHERE sp.PortfolioCode=? AND sp.PerformanceDate=(SELECT max(PerformanceDate) FROM ims__FactPortfolioSecurityPerformance WHERE PortfolioCode=?)
               ORDER BY sp.Return_YTD DESC""", (d["PortfolioCode"], d["PortfolioCode"]))
    return {"returns": ret, "benchmark_history": bm, "securities": sec,
            "methodology": "Net returns from FactAUM_Performance (as published); benchmark from FactBenchmark_Performance on the latest common date."}


@router.get("/{pid}/risk")
def risk(pid: int, request: Request, user=Depends(require("portfolios"))):
    d = _get(pid, user, request)
    rows, as_of = f.holdings(d["PortfolioCode"])
    rk, rdate = f.security_risk()
    metrics = {}
    for m in ("Beta", "ModifiedDur", "AdjustedDur", "Convexity", "OAS", "YTM", "SpreadDur"):
        metrics[m] = f.weighted([(rk.get(r["SecurityKey"], {}).get(m), r["MarketValue"]) for r in rows])
    top10 = sum(r["Weight"] or 0 for r in rows[:10])
    liq = q("SELECT Date date, HoldingsMarketValue mv, LiquidationAmount liquidation FROM ims__RptEndogenousLiquidity WHERE PortfolioCode=? ORDER BY 1", (d["PortfolioCode"],))
    return {"as_of": as_of, "risk_date": rdate, "metrics": metrics, "top10_concentration": top10,
            "sector": f.group_mv(rows, "SectorGICS"), "country": f.group_mv(rows, "Country"), "liquidity": liq,
            "methodology": "Market-value-weighted averages of security analytics; securities lacking a metric are excluded from that average."}


@router.get("/{pid}/transactions")
def transactions(pid: int, request: Request, limit: int = 200, user=Depends(require("portfolios"))):
    _get(pid, user, request)
    return q("""SELECT t.TransactKey, t.TradeDate, t.SettlementDate, t.TradeType, s.LongName, s.ShortName ticker, t.Quantity,
                t.PriceLocal, t.NetAmountUSD, t.CommissionUSD, t.FeesUSD, t.GainLossLocal
                FROM ims__FactTransact t LEFT JOIN ims__DimSecurity s ON s.SecurityKey=t.SecurityKey
                WHERE t.PortfolioKey=? AND t.CanceledDate IS NULL ORDER BY t.TradeDate DESC LIMIT ?""", (pid, min(limit, 1000)))


class Compare(BaseModel):
    ids: list[int]


@router.post("/compare")
def compare(body: Compare, request: Request, user=Depends(require("portfolios"))):
    out = []
    for pid in body.ids[:6]:
        d = _get(pid, user, request)
        rows, as_of = f.holdings(d["PortfolioCode"])
        rk, _ = f.security_risk()
        a = q1("SELECT Total_Aum, Cash_Aum FROM ims__FactAUM WHERE Portfolio_Code=? ORDER BY Effective_Date DESC LIMIT 1", (d["PortfolioCode"],))
        ret = next(iter(f.portfolio_returns({pid})), {})
        out.append({"id": pid, "code": d["PortfolioCode"], "name": d["LongName"], "aum": a and a["Total_Aum"],
                    "cash_pct": a and f.safe_div(a["Cash_Aum"], a["Total_Aum"]) and a["Cash_Aum"] / a["Total_Aum"] * 100,
                    "returns": ret, "asset_class": f.group_mv(rows, "AssetClassGroup"), "sector": f.group_mv(rows, "SectorGICS"),
                    "beta": f.weighted([(rk.get(r["SecurityKey"], {}).get("Beta"), r["MarketValue"]) for r in rows]),
                    "duration": f.weighted([(rk.get(r["SecurityKey"], {}).get("ModifiedDur"), r["MarketValue"]) for r in rows])})
    return out
