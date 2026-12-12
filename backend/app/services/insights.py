"""Rule-based insights: deterministic thresholds + fixed templates (no LLM)."""
from app.core.db import q
from app.services import finance as f

T = {"aum_move": 5.0, "outflow": 10.0, "underperf": -1.0, "sector": 35.0, "cash": 10.0}


def build_insights(scope):
    out = []
    dates = f.aum_dates()
    cur, prev = dates[-1], dates[-2]
    now = {r["Portfolio_Code"]: r for r in f.aum_by_portfolio(cur, scope)}
    old = {r["Portfolio_Code"]: r for r in f.aum_by_portfolio(prev, scope)}

    def add(title, sev, pf, values, link, text, ts=cur):
        out.append({"title": title, "severity": sev, "portfolio": pf, "values": values, "timestamp": ts, "link": link, "explanation": text})

    for code, r in now.items():
        o = old.get(code)
        ch = f.pct_change(r["Total_Aum"], o["Total_Aum"]) if o else None
        if ch is not None and abs(ch) >= T["aum_move"]:
            add(f"AUM {'rose' if ch > 0 else 'fell'} {abs(ch):.1f}% in {code}", "Medium", code,
                {"Current AUM": r["Total_Aum"], "Prior AUM": o["Total_Aum"]}, f"/portfolios/{r['PortfolioKey']}",
                f"{r['LongName']} AUM moved {ch:+.1f}% between {prev[:10]} and {cur[:10]}, above the {T['aum_move']}% threshold.")
        net = (r["Flows_In"] or 0) - (r["Flows_Out"] or 0)
        if r["Opening_Value"] and net < 0 and -net / r["Opening_Value"] * 100 >= T["outflow"]:
            add(f"Large net outflow in {code}", "High", code, {"Net flows": net, "Opening value": r["Opening_Value"]},
                f"/portfolios/{r['PortfolioKey']}", f"Net outflows equal {-net / r['Opening_Value'] * 100:.1f}% of opening value this period.")
        if r["Total_Aum"] and r["Cash_Aum"] and r["Cash_Aum"] / r["Total_Aum"] * 100 >= T["cash"]:
            add(f"Elevated cash in {code}", "Low", code, {"Cash": r["Cash_Aum"], "AUM": r["Total_Aum"]}, "/cash",
                f"Cash is {r['Cash_Aum'] / r['Total_Aum'] * 100:.1f}% of AUM, above the {T['cash']}% guideline.")
    for r in f.portfolio_returns(scope):
        if r["Net_1_Month"] is not None and r["Bm_1_Month"] is not None and r["Net_1_Month"] - r["Bm_1_Month"] <= T["underperf"]:
            d = r["Net_1_Month"] - r["Bm_1_Month"]
            add(f"{r['PortfolioCode']} trails benchmark by {abs(d):.2f}pp", "High" if d <= -3 else "Medium", r["PortfolioCode"],
                {"Portfolio 1M %": r["Net_1_Month"], "Benchmark 1M %": r["Bm_1_Month"]}, "/benchmarks",
                f"Net 1-month return {r['Net_1_Month']:.2f}% vs {r['BenchMarkName']} {r['Bm_1_Month']:.2f}%.")
    w, p = f.in_clause("p.PortfolioKey", scope)
    pos_date = f.latest("ims__FactPosition", "AsOfDate")
    for r in q(f"""WITH t AS (SELECT p.PortfolioCode pc, p.PortfolioKey pk, s.SectorGICS sec, sum(p.MarketValue) mv,
                     sum(sum(p.MarketValue)) OVER (PARTITION BY p.PortfolioCode) tot
                   FROM ims__FactPosition p JOIN ims__DimSecurity s ON s.SecurityKey=p.SecurityKey
                   WHERE p.AsOfDate=? AND s.SectorGICS IS NOT NULL {w} GROUP BY 1,2,3)
                   SELECT * FROM t WHERE mv*100.0/tot >= ?""", (pos_date, *p, T["sector"])):
        add(f"{r['sec']} concentration in {r['pc']}", "Medium", r["pc"], {"Sector MV": r["mv"], "Weight %": r["mv"] * 100 / r["tot"]},
            f"/portfolios/{r['pk']}", f"{r['sec']} is {r['mv'] * 100 / r['tot']:.1f}% of holdings, above the {T['sector']}% limit.", pos_date)
    w2, p2 = f.in_clause("Portfolio_Key", scope)
    for r in q(f"""SELECT Portfolio_Key, sum(Unsettled_Cash_Balance) u FROM ims__FactCash_Balances
                   WHERE As_Of_Date=? {w2} GROUP BY 1 HAVING u > 0""", (cur, *p2)):
        add(f"Unsettled cash in portfolio {r['Portfolio_Key']}", "Low", str(r["Portfolio_Key"]), {"Unsettled": r["u"]}, "/cash",
            "Cash awaiting settlement at the as-of date.")
    open_orders = q("SELECT count(*) n FROM ims__FactOrder WHERE Order_Status IN ('Open','Working','Partially Filled')")[0]["n"]
    if open_orders:
        add(f"{open_orders} orders not fully executed", "Medium", None, {"Open/working/partial orders": open_orders}, "/trading",
            "Orders remain open, working or partially filled and need follow-up.")
    wb, pb = f.in_clause("Portfolio_Id", scope)
    issued = q(f"SELECT count(*) n, sum(Invoice_Amount) v FROM ims__FactBilling_Invoice WHERE Invoice_Status='Issued' {wb}", pb)[0]
    if issued["n"]:
        add(f"{issued['n']} invoices issued but unpaid", "Low", None, {"Count": issued["n"], "Amount": issued["v"]}, "/billing",
            "Invoices in Issued status have not yet been marked Paid.")
    dq = q("SELECT count(*) n FROM ims__RptSecurityAnalytics WHERE ISIN LIKE '<bound method%'")[0]["n"]
    if dq:
        add("Malformed ISIN values in RptSecurityAnalytics", "Medium", None, {"Rows": dq}, "/data-quality",
            "ISIN column contains a serialised object instead of an identifier; use DimSecurityIdentifier for ISINs.")
    order = {"High": 0, "Medium": 1, "Low": 2}
    return sorted(out, key=lambda i: order[i["severity"]])
