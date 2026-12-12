"""Centralised financial calculations. Methodology for each metric is in docs/METRICS.md.

Rules: AUM uses one as-of date; returns are AUM-weighted averages, never sums; None means N/A.
"""
from app.core.db import q, q1


def in_clause(col: str, keys):
    """SQL fragment restricting col to authorised keys (None = unrestricted)."""
    if keys is None:
        return "", ()
    keys = sorted(keys)
    if not keys:
        return " AND 1=0", ()
    return f" AND {col} IN ({','.join('?' * len(keys))})", tuple(keys)


def safe_div(a, b):
    return None if a is None or not b else a / b


def pct_change(new, old):
    return None if new is None or not old else (new - old) / abs(old) * 100


def weighted(pairs):
    """AUM-weighted average of (value, weight); missing values excluded from both sides."""
    pairs = [(v, w) for v, w in pairs if v is not None and w]
    tw = sum(w for _, w in pairs)
    return safe_div(sum(v * w for v, w in pairs), tw)


def aum_dates():
    return [r["d"] for r in q("SELECT DISTINCT Effective_Date d FROM ims__FactAUM ORDER BY 1")]


def latest(table, col):
    return q1(f'SELECT max({col}) d FROM "{table}"')["d"]


def aum_by_portfolio(as_of, scope, extra="", params=()):
    w, p = in_clause("d.PortfolioKey", scope)
    return q(f"""SELECT a.*, d.PortfolioKey, d.LongName, d.StrategyCode, d.PortfolioGroupCode, d.PrimaryBenchmarkCode
                 FROM ims__FactAUM a JOIN ims__DimPortfolio d ON d.PortfolioCode=a.Portfolio_Code
                 WHERE a.Effective_Date=? {w} {extra}""", (as_of, *p, *params))


def portfolio_returns(scope):
    """Latest net returns per portfolio with its primary benchmark's same-period returns."""
    w, p = in_clause("d.PortfolioKey", scope)
    bdate = latest("ims__FactBenchmark_Performance", "Performance_Date")
    return q(f"""SELECT d.PortfolioKey, d.PortfolioCode, d.LongName, d.PrimaryBenchmarkCode, b.BenchMarkName,
                   r.Net_Mtd, r.Net_Qtd, r.Net_Ytd, r.Net_1_Month, r.Net_3_Month, r.Net_6_Month, r.Net_12_Month,
                   r.Net_3_Year, r.Net_5_Year, r.Net_Cumulative_Since_Inception,
                   bp.Return_1_Month AS Bm_1_Month, bp.Return_3_Months AS Bm_3_Month, bp.Return_6_Months AS Bm_6_Month,
                   bp.Return_1_Year AS Bm_12_Month, bp.Return_3_Years AS Bm_3_Year, bp.Return_5_Years AS Bm_5_Year
                 FROM ims__FactAUM_Performance r JOIN ims__DimPortfolio d ON d.PortfolioKey=r.Portfolio_Key
                 LEFT JOIN ims__DimBenchmark b ON b.BenchmarkCode=d.PrimaryBenchmarkCode
                 LEFT JOIN ims__FactBenchmark_Performance bp ON bp.Benchmark_Key=b.BenchmarkKey AND bp.Performance_Date=?
                 WHERE 1=1 {w}""", (bdate, *p))


def holdings(portfolio_code, as_of=None):
    as_of = as_of or latest("ims__FactPosition", "AsOfDate")
    rows = q("""SELECT p.SecurityKey, s.LongName, s.ShortName AS Ticker, p.Identifier, ac.AssetClassName,
                  COALESCE(ac.ParentAssetClassName, ac.AssetClassName) AS AssetClassGroup, s.SectorGICS, s.ProductType,
                  p.Quantity, p.MarketPrice, p.MarketValue, p.BookValue, p.UnrealizedNetGain,
                  cur.Code AS Currency, COALESCE(p.MaturityDate, s.MaturityDate) AS MaturityDate,
                  COALESCE(p.Coupon, s.Coupon) AS Coupon, c.Name AS Country, c.Code AS CountryCode
                FROM ims__FactPosition p JOIN ims__DimSecurity s ON s.SecurityKey=p.SecurityKey
                LEFT JOIN ims__DimLinkAssetClass ac ON ac.LinkAssetClassKey=s.LinkAssetClassKey
                LEFT JOIN ims__DimCountry c ON c.CountryKey=s.CountryKey
                LEFT JOIN ims__DimCurrency cur ON cur.CurrencyKey=s.CurrencyKey
                WHERE p.PortfolioCode=? AND p.AsOfDate=? ORDER BY p.MarketValue DESC""", (portfolio_code, as_of))
    total = sum(r["MarketValue"] or 0 for r in rows)
    for r in rows:  # weights share one market-value denominator
        r["Weight"] = safe_div(r["MarketValue"], total) and r["MarketValue"] / total * 100
    return rows, as_of


def group_mv(rows, key):
    out = {}
    for r in rows:
        k = r.get(key) or "Unclassified"
        out[k] = out.get(k, 0) + (r["MarketValue"] or 0)
    total = sum(out.values())
    return [{"name": k, "value": v, "weight": safe_div(v, total) and v / total * 100}
            for k, v in sorted(out.items(), key=lambda x: -x[1])]


def security_risk(as_of=None):
    """Latest per-security risk analytics keyed by SecurityKey."""
    as_of = as_of or latest("ims__RptSecurityAnalytics", "EffectiveDt")
    rows = q("""SELECT SecurityKey, Beta, ModifiedDur, AdjustedDur, Convexity, SpreadDur, OAS, YTM, PE, DividendYield,
                ESG, ENV, SOC, GOV, OneMCPR, ThreeMCPR, TwelveMCPR, DTC FROM ims__RptSecurityAnalytics WHERE EffectiveDt=?""", (as_of,))
    return {r["SecurityKey"]: r for r in rows}, as_of


def scenario_inputs(portfolio_code):
    rows, as_of = holdings(portfolio_code)
    return rows, as_of, security_risk()[0]


def scenario(portfolio_code, equity_pct=0.0, rate_bp=0.0, spread_bp=0.0, fx_pct=0.0, sector_shocks=None, alloc=None, inputs=None):
    """Deterministic revaluation of current holdings. Never writes to warehouse tables.

    equity: dV = V * beta * equity_pct (beta missing -> 1)
    rates:  dV = V * (-ModDur * dy + 0.5 * Convexity * dy^2)   dy = rate_bp/10000
    spread: dV = V * (-SpreadDur * ds)                         ds = spread_bp/10000
    fx:     non-USD positions: dV = V * (-fx_pct)              (USD depreciation shown as negative fx_pct)
    sector: extra dV = V * sector_shock_pct for that GICS sector
    alloc:  asset-class weight overrides (hypothetical rebalance at current prices, before shocks)
    """
    rows, as_of, risk = inputs or scenario_inputs(portfolio_code)
    sector_shocks = sector_shocks or {}
    total = sum(r["MarketValue"] or 0 for r in rows)
    scale = {}
    if alloc:
        cur = {g["name"]: g["value"] for g in group_mv(rows, "AssetClassGroup")}
        scale = {k: (alloc[k] / 100 * total) / cur[k] for k in alloc if cur.get(k)}
    out = []
    dy, ds = rate_bp / 10000, spread_bp / 10000
    for r in rows:
        v = (r["MarketValue"] or 0) * scale.get(r["AssetClassGroup"], 1)
        rk = risk.get(r["SecurityKey"], {})
        d = 0.0
        if r["ProductType"] in ("Equity", "Fund") or (r["AssetClassGroup"] or "").startswith(("Equity", "Funds")):
            d += v * (rk.get("Beta") or 1) * equity_pct / 100
        if rk.get("ModifiedDur"):
            d += v * (-rk["ModifiedDur"] * dy + 0.5 * (rk.get("Convexity") or 0) * dy * dy)
        if rk.get("SpreadDur"):
            d += v * (-rk["SpreadDur"] * ds)
        if r["Currency"] and r["Currency"] != "USD":
            d += v * -fx_pct / 100
        d += v * sector_shocks.get(r["SectorGICS"] or "", 0) / 100
        out.append({"SecurityKey": r["SecurityKey"], "LongName": r["LongName"], "Ticker": r["Ticker"],
                    "AssetClassGroup": r["AssetClassGroup"], "SectorGICS": r["SectorGICS"],
                    "baseline": r["MarketValue"] or 0, "adjusted": v, "scenario": v + d, "pnl": v + d - (r["MarketValue"] or 0)})
    base = sum(o["baseline"] for o in out)
    new = sum(o["scenario"] for o in out)
    by_ac = {}
    for o in out:
        a = by_ac.setdefault(o["AssetClassGroup"] or "Unclassified", {"name": o["AssetClassGroup"] or "Unclassified", "baseline": 0, "scenario": 0})
        a["baseline"] += o["baseline"]; a["scenario"] += o["scenario"]
    return {"as_of": as_of, "portfolio_code": portfolio_code, "baseline_value": base, "scenario_value": new,
            "pnl": new - base, "pnl_pct": pct_change(new, base), "by_security": sorted(out, key=lambda o: o["pnl"]),
            "by_asset_class": list(by_ac.values()),
            "assumptions": ["Prices as of the latest FactPosition snapshot", "Equity/fund sensitivity uses RptSecurityAnalytics beta (1.0 if missing)",
                            "Rate impact uses modified duration and convexity", "Spread impact uses spread duration",
                            "FX shock applies to non-USD denominated securities", "Hypothetical only: no warehouse writes, no trades"]}
