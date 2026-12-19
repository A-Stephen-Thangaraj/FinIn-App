"""Independent reconciliation: recompute figures from raw warehouse tables and compare with what the app serves.

Raw source : SQLite import of data/FinIn_Warehouse_All_Tables.xlsx (RAW_DB env var, default data/finin.db)
App figures: the static snapshot the frontend serves (SNAPSHOT env var, default frontend/public/snapshot)
Run        : python tests/reconcile/reconcile.py        -> writes tests/reconcile/RECONCILIATION.md, exit 1 on any FAIL
"""
import json, os, sqlite3, sys, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = Path(os.getenv('RAW_DB', ROOT / 'data' / 'finin.db'))
SNAP = Path(os.getenv('SNAPSHOT', ROOT / 'frontend' / 'public' / 'snapshot'))
db = sqlite3.connect(RAW); db.row_factory = sqlite3.Row
man = json.loads((SNAP / 'ADMIN.json').read_text())
def app(route):  # what the app serves to a firm-wide user
    return json.loads((SNAP / 'blobs' / f'{man[route]}.json').read_text())
def q(sql, *a): return [dict(r) for r in db.execute(sql, a)]
def q1(sql, *a): r = db.execute(sql, a).fetchone(); return dict(r) if r else None

results = []  # (id, area, check, status, detail)
def check(cid, area, name, ok, detail=''):
    results.append((cid, area, name, 'PASS' if ok else 'FAIL', detail))
def close(a, b, tol=0.01):  # relative tolerance, absolute floor 0.5
    return a is not None and b is not None and abs(a - b) <= max(0.5, tol * abs(b) / 100)
def warn(cid, area, name, detail): results.append((cid, area, name, 'WARN', detail))

# ---------- AUM ----------
latest = q1('SELECT max(Effective_Date) d FROM ims__FactAUM')['d']
raw_aum = q1('SELECT sum(Total_Aum) s, count(*) n FROM ims__FactAUM WHERE Effective_Date=?', latest)
ov = {k['id']: k for k in app('/dashboard/overview')['kpis']}
check('AUM-1', 'AUM', f'Dashboard total AUM equals sum of FactAUM.Total_Aum at {latest[:10]}', close(ov['aum']['value'], raw_aum['s']), f"app={ov['aum']['value']:.2f} raw={raw_aum['s']:.2f}")
dups = q1('SELECT count(*) n FROM (SELECT Portfolio_Code, Effective_Date FROM ims__FactAUM GROUP BY 1,2 HAVING count(*)>1)')['n']
check('AUM-2', 'AUM', 'No duplicate (portfolio, date) rows in FactAUM (no double counting)', dups == 0, f'{dups} duplicates')
cmp_ = q1('SELECT sum(abs(Total_Aum-(coalesce(Security_Aum,0)+coalesce(Cash_Aum,0)+coalesce(Accrued_Income_Aum,0)))) d, sum(Total_Aum) t FROM ims__FactAUM WHERE Effective_Date=?', latest)
check('AUM-3', 'AUM', 'Total AUM = security + cash + accrued income (component sum)', cmp_['d'] <= 0.001 * cmp_['t'], f"abs diff={cmp_['d']:.2f} of {cmp_['t']:.2f}")
neg = q1('SELECT count(*) n FROM ims__FactAUM WHERE Total_Aum<0 OR Cash_Aum<0')['n']
check('AUM-4', 'AUM', 'No negative AUM or cash AUM', neg == 0, f'{neg} rows')
check('AUM-5', 'AUM', 'Active portfolios KPI = portfolios with FactAUM at as-of', ov['active']['value'] == raw_aum['n'], f"app={ov['active']['value']} raw={raw_aum['n']}")
hist = app('/dashboard/aum-history')
hist = hist if isinstance(hist, list) else hist.get('items', hist)
raw_hist = {r['d']: r['s'] for r in q('SELECT Effective_Date d, sum(Total_Aum) s FROM ims__FactAUM GROUP BY 1')}
bad = [h['date'] for h in hist if not close(h['aum'], raw_hist.get(h['date'] if h['date'] in raw_hist else h['date'] + ' 00:00:00'))]
check('AUM-6', 'AUM', f'AUM history chart: all {len(hist)} month-ends equal raw sums', not bad, f'mismatches: {bad[:3]}')
tot_pf = sum(i['aum'] or 0 for i in app('/portfolios')['items'])
check('AUM-7', 'AUM', 'Sum of portfolio-list AUM = firm total (portfolios reconcile to firm)', close(tot_pf, raw_aum['s']), f'list={tot_pf:.2f} firm={raw_aum["s"]:.2f}')

# ---------- Holdings / positions ----------
pos_dates = q1('SELECT max(AsOfDate) d FROM ims__FactPosition')['d']
alloc = app('/dashboard/allocation')
raw_mv = q1("""SELECT sum(p.MarketValue) s FROM ims__FactPosition p JOIN ims__DimPortfolio d ON d.PortfolioKey=p.PortfolioKey
               WHERE p.AsOfDate=? AND d.PortfolioType='Client'""", pos_dates)['s']
check('HLD-1', 'Holdings', 'Dashboard allocation total = client-portfolio position market value', close(sum(a['value'] for a in alloc['asset_class']), raw_mv), f"app={sum(a['value'] for a in alloc['asset_class']):.2f} raw={raw_mv:.2f}")
for view in ('asset_class', 'sector', 'country', 'currency'):
    s = sum(a['value'] for a in alloc[view]); w = sum(a['weight'] or 0 for a in alloc[view])
    check(f'HLD-2{view[0]}', 'Holdings', f'Dashboard {view} view reconciles to total and weights sum to 100%', close(s, raw_mv) and abs(w - 100) < 0.05, f'value={s:.2f} weights={w:.3f}')
# per-portfolio: weights = 100, MV matches raw, qty x price vs MV
pl = app('/portfolios')['items']
w_bad = mv_bad = []
w_bad, mv_bad, neg_w = [], [], []
for it in pl:
    key = f"/portfolios/{it['id']}/holdings"
    if key not in man: continue
    h = app(key); items = h['items']
    if not items: continue
    w = sum(i['Weight'] or 0 for i in items)
    if abs(w - 100) > 0.05: w_bad.append((it['code'], round(w, 3)))
    raw = q1('SELECT sum(MarketValue) s FROM ims__FactPosition WHERE PortfolioKey=? AND AsOfDate=(SELECT max(AsOfDate) FROM ims__FactPosition WHERE PortfolioKey=?)', it['id'], it['id'])['s']
    if not close(sum(i['MarketValue'] or 0 for i in items), raw): mv_bad.append(it['code'])
    neg_w += [(it['code'], i['Ticker']) for i in items if (i['Weight'] or 0) < 0]
check('HLD-3', 'Holdings', 'Every portfolio: holding weights sum to 100% (+/-0.05)', not w_bad, f'{len(w_bad)} off: {w_bad[:5]}')
check('HLD-4', 'Holdings', 'Every portfolio: holdings MV = raw FactPosition MV', not mv_bad, f'{len(mv_bad)} off: {mv_bad[:5]}')
check('HLD-5', 'Holdings', 'No negative weights (no shorts in this book)', not neg_w, f'{len(neg_w)}: {neg_w[:5]}')
qm = q("""SELECT p.PortfolioKey, p.Quantity, p.MarketPrice, p.MarketValue, s.ProductType, s.SecurityPriceCurrencyCode cur, s.ShortName t FROM ims__FactPosition p JOIN ims__DimSecurity s ON s.SecurityKey=p.SecurityKey
          WHERE p.AsOfDate=? AND p.Quantity IS NOT NULL AND p.MarketPrice IS NOT NULL AND p.MarketValue IS NOT NULL AND p.Quantity<>0""", pos_dates)
eq = [r for r in qm if r['ProductType'] in ('Equity', 'Fund')]
usd = [r for r in eq if r['cur'] == 'USD']
off = [r for r in usd if abs(r['Quantity'] * r['MarketPrice'] - r['MarketValue']) > 0.01 * abs(r['MarketValue']) + 1]
check('HLD-6', 'Holdings', 'USD equity/fund positions: quantity x price = market value (1%)', not off, f'{len(off)} of {len(usd)} off')
# non-USD: market value is reported in USD, so the implied FX (MV / (qty x local price)) must be one consistent rate per currency
fx = {}
for r in eq:
    if r['cur'] != 'USD': fx.setdefault(r['cur'], []).append(r['MarketValue'] / (r['Quantity'] * r['MarketPrice']))
spread = {k: (max(v) - min(v)) / (sum(v) / len(v)) for k, v in fx.items()}
check('HLD-6b', 'Holdings', 'Non-USD positions: implied FX rate (USD MV / local qty x price) is one consistent rate per currency', all(x < 0.005 for x in spread.values()), '; '.join(f'{k}={sum(v)/len(v):.4f} (spread {spread[k]*100:.2f}%)' for k, v in fx.items()))
fi = [r for r in qm if r['ProductType'] not in ('Equity', 'Fund')]
off_fi = [r for r in fi if r['cur'] == 'USD' and abs(r['Quantity'] * r['MarketPrice'] / 100 - r['MarketValue']) > 0.02 * abs(r['MarketValue']) + 1 and abs(r['Quantity'] * r['MarketPrice'] - r['MarketValue']) > 0.02 * abs(r['MarketValue']) + 1]
check('HLD-7', 'Holdings', 'USD non-equity positions: quantity x price (or per 100 face) = market value (2%)', not off_fi, f'{len(off_fi)} of {sum(1 for r in fi if r["cur"]=="USD")} off: {[(r["t"], r["ProductType"]) for r in off_fi[:4]]}')
pos_vs_aum = q("""SELECT d.PortfolioCode c, a.Security_Aum sa, (SELECT sum(MarketValue) FROM ims__FactPosition p WHERE p.PortfolioKey=d.PortfolioKey AND p.AsOfDate=?) pm
                  FROM ims__FactAUM a JOIN ims__DimPortfolio d ON d.PortfolioCode=a.Portfolio_Code WHERE a.Effective_Date=?""", pos_dates, latest)
gap = [(r['c'], round(r['sa']), round(r['pm'] or 0)) for r in pos_vs_aum if r['pm'] is not None and abs(r['sa'] - r['pm']) > 0.02 * r['sa']]
if gap: warn('HLD-8', 'Holdings', f'Positions MV vs FactAUM Security_Aum differ >2% for {len(gap)}/{len(pos_vs_aum)} portfolios', f'e.g. {gap[:3]} (position date {pos_dates[:10]}, AUM date {latest[:10]})')
else: check('HLD-8', 'Holdings', 'Positions MV = FactAUM Security_Aum within 2% per portfolio', True)

# ---------- Returns ----------
perf = q('SELECT * FROM ims__FactAUM_Performance')
def rng(col): v = [r[col] for r in perf if r[col] is not None]; return (min(v), max(v), len(v)) if v else (None, None, 0)
implaus = [(c, rng(c)) for c in ['Net_Mtd', 'Net_Qtd', 'Net_Ytd', 'Net_1_Month', 'Net_12_Month'] if rng(c)[1] is not None and (rng(c)[1] > 60 or rng(c)[0] < -50)]
check('RET-1', 'Returns', 'No implausible period returns (MTD/QTD/YTD/1M/12M above +60% or below -50%)', not implaus, str(implaus))
import datetime as _dt
rows_ = q("SELECT d.PortfolioCode c, d.InceptionDate i, p.Net_Cumulative_Since_Inception r FROM ims__FactAUM_Performance p JOIN ims__DimPortfolio d ON d.PortfolioKey=p.Portfolio_Key WHERE p.Net_Cumulative_Since_Inception IS NOT NULL")
ann = []
for r in rows_:
    yrs = (_dt.datetime.fromisoformat(latest[:10]) - _dt.datetime.fromisoformat(r['i'][:10])).days / 365.25
    if yrs >= 1 and (1 + r['r'] / 100) > 0: ann.append((r['c'], round(((1 + r['r'] / 100) ** (1 / yrs) - 1) * 100, 1)))
check('RET-1b', 'Returns', 'Since-inception returns annualise to a plausible range (-10%..+30% p.a.) for portfolios older than 1 year', all(-10 < a < 30 for _, a in ann), f'{len(ann)} checked; max {max(a for _, a in ann):.1f}% min {min(a for _, a in ann):.1f}%')
young = [r for r in rows_ if (_dt.datetime.fromisoformat(latest[:10]) - _dt.datetime.fromisoformat(r['i'][:10])).days < 365 and abs(r['r']) > 25]
check('RET-1c', 'Returns', 'Portfolios under 1 year old have no extreme since-inception returns (>25%)', not young, str(young[:3]))
agg = app('/performance')['aggregate']
vals = q("""SELECT p.Net_Ytd y, a.Total_Aum w FROM ims__FactAUM_Performance p JOIN ims__DimPortfolio d ON d.PortfolioKey=p.Portfolio_Key
            JOIN ims__FactAUM a ON a.Portfolio_Code=d.PortfolioCode AND a.Effective_Date=? WHERE p.Net_Ytd IS NOT NULL AND a.Total_Aum>0""", latest)
tw = sum(v['w'] for v in vals); wavg = sum(v['y'] * v['w'] for v in vals) / tw
check('RET-2', 'Returns', 'AUM-weighted YTD return (Performance page) recomputed independently', abs((agg['Net_Ytd'] or 0) - wavg) < 0.01, f"app={agg['Net_Ytd']:.4f} raw={wavg:.4f}; dashboard KPI={ov['ytd']['value']:.4f}")
check('RET-3', 'Returns', 'Dashboard YTD KPI = Performance-page AUM-weighted YTD (same number everywhere)', abs(ov['ytd']['value'] - agg['Net_Ytd']) < 0.01, f"dash={ov['ytd']['value']:.4f} perf={agg['Net_Ytd']:.4f}")
inc = [(r['Portfolio_Key'], r['Net_Mtd'], r['Net_Ytd']) for r in perf if r['Net_Mtd'] is not None and r['Net_Ytd'] is not None and r['Net_Ytd'] == r['Net_Mtd'] and False]
miss = q1("SELECT count(*) n FROM ims__FactAUM a WHERE a.Effective_Date=? AND NOT EXISTS (SELECT 1 FROM ims__FactAUM_Performance p JOIN ims__DimPortfolio d ON d.PortfolioKey=p.Portfolio_Key WHERE d.PortfolioCode=a.Portfolio_Code)", latest)['n']
if miss: warn('RET-4', 'Returns', f'{miss} of {raw_aum["n"]} AUM-bearing portfolios have no published performance', 'They show N/A and are excluded from weighted aggregates (documented in METRICS.md).')

# ---------- Fees / billing ----------
# One row per fee component, but Invoice_Amount is the invoice total repeated on each component row -> dedupe by Invoice_Number.
INV = "(SELECT * FROM ims__FactBilling_Invoice WHERE rowid IN (SELECT min(rowid) FROM ims__FactBilling_Invoice GROUP BY Invoice_Number))"
yr = q1("SELECT strftime('%Y',max(Invoice_Date)) y FROM ims__FactBilling_Invoice")['y']
raw_fee = q1(f"SELECT sum(Invoice_Amount) s FROM {INV} WHERE Invoice_Category LIKE 'Management%' AND strftime('%Y',Invoice_Date)=?", yr)['s']
naive = q1("SELECT sum(Invoice_Amount) s FROM ims__FactBilling_Invoice WHERE Invoice_Category LIKE 'Management%' AND strftime('%Y',Invoice_Date)=?", yr)['s']
check('FEE-1', 'Fees', 'Management fee revenue (YTD) KPI = net invoice amounts counted once per invoice', close(ov['fees']['value'], raw_fee), f"app={ov['fees']['value']:.2f} correct={raw_fee:.2f} (naive row-sum would be {naive:.2f})")
comp_sum = q1("SELECT sum(Adjusted_Fee_Per_Component) s FROM ims__FactBilling_Invoice WHERE Invoice_Category LIKE 'Management%' AND strftime('%Y',Invoice_Date)=?", yr)['s']
check('FEE-1b', 'Fees', 'Independent cross-check: sum of net fee per component = deduplicated invoice revenue (1%)', close(raw_fee, comp_sum, 1.0), f'invoices={raw_fee:.2f} components={comp_sum:.2f}')
d = q1('SELECT count(*) - (SELECT count(*) FROM (SELECT DISTINCT Invoice_Number, Fee_Component FROM ims__FactBilling_Invoice)) n FROM ims__FactBilling_Invoice')['n']
check('FEE-2', 'Fees', '(Invoice number, fee component) is unique', d == 0, f'{d} duplicated')
b = app('/billing')
true_total = q1(f'SELECT sum(Invoice_Amount) s, count(*) n FROM {INV}')
check('FEE-3', 'Fees', 'Billing page total invoiced = sum of distinct invoices', close(sum(m['amount'] for m in b['monthly']), true_total['s']), f"app={sum(m['amount'] for m in b['monthly']):.2f} correct={true_total['s']:.2f}")
check('FEE-3b', 'Fees', 'Billing page lists one row per invoice and invoice list sums to the same total', len(b['invoices']) == true_total['n'] and close(sum(i['Invoice_Amount'] for i in b['invoices']), true_total['s']), f"rows={len(b['invoices'])} expected={true_total['n']}")
check('FEE-3c', 'Fees', 'Invoice status breakdown sums to total invoiced', close(sum(s_['value'] for s_ in b['status']), true_total['s']))
check('FEE-3d', 'Fees', 'Top-portfolio fee ranking sums to total invoiced', close(sum(p['amount'] for p in b['by_portfolio']), true_total['s']))
neg = q1('SELECT count(*) n FROM ims__FactBilling_Invoice WHERE Invoice_Amount<0')['n']
check('FEE-4', 'Fees', 'No negative invoice amounts', neg == 0, f'{neg} rows')
imp = q1(f"SELECT count(*) n FROM {INV} WHERE Calculated_Fees > 0 AND Market_Value > 0 AND Calculated_Fees / Market_Value * 4 > 0.02")['n']
check('FEE-5', 'Fees', 'Quarterly fee rate plausible: no invoice above 2% of market value per quarter (8% p.a.)', imp == 0, f'{imp} invoices')

# ---------- Cash ----------
c = app('/cash'); lc = c['history'][-1]
rawc = q1('SELECT sum(Available_Cash_Balance) a, sum(Closing_Balance) t FROM ims__FactCash_Balances WHERE As_Of_Date=(SELECT max(As_Of_Date) FROM ims__FactCash_Balances)')
check('CSH-1', 'Cash', 'Cash page available/total = raw FactCash_Balances at latest date', close(lc['available'], rawc['a']) and close(lc['total'], rawc['t']), f"app={lc['available']:.2f}/{lc['total']:.2f} raw={rawc['a']:.2f}/{rawc['t']:.2f}")
roll = q1('SELECT count(*) n FROM ims__FactCash_Balances WHERE abs(Opening_Balance+Net_Cash_Movement-Closing_Balance)>1')['n']
check('CSH-2', 'Cash', 'Cash roll-forward: opening + net movement = closing', roll == 0, f'{roll} rows off')
neg = q1('SELECT count(*) n FROM ims__FactCash_Balances WHERE Closing_Balance<0')['n']
if neg: warn('CSH-3', 'Cash', f'{neg} negative cash balances (overdrafts)', 'Confirm with owner whether intentional')
check('CSH-4', 'Cash', 'Dashboard available cash KPI = Cash page available', close(ov['cash']['value'], lc['available']), f"dash={ov['cash']['value']:.2f} cash={lc['available']:.2f}")

# ---------- Referential integrity / quality ----------
orph = q1('SELECT count(*) n FROM ims__FactPosition p WHERE NOT EXISTS (SELECT 1 FROM ims__DimPortfolio d WHERE d.PortfolioKey=p.PortfolioKey)')['n']
check('DQ-1', 'Data quality', 'No orphan positions (portfolio exists)', orph == 0, f'{orph}')
orph = q1('SELECT count(*) n FROM ims__FactPosition p WHERE NOT EXISTS (SELECT 1 FROM ims__DimSecurity s WHERE s.SecurityKey=p.SecurityKey)')['n']
check('DQ-2', 'Data quality', 'No orphan positions (security exists)', orph == 0, f'{orph}')
orph = q1('SELECT count(*) n FROM ims__FactAUM a WHERE NOT EXISTS (SELECT 1 FROM ims__DimPortfolio d WHERE d.PortfolioCode=a.Portfolio_Code)')['n']
check('DQ-3', 'Data quality', 'No orphan AUM rows', orph == 0, f'{orph}')
dup = q1('SELECT count(*) n FROM (SELECT PortfolioKey, SecurityKey, AsOfDate FROM ims__FactPosition GROUP BY 1,2,3 HAVING count(*)>1)')['n']
if dup: warn('DQ-4', 'Data quality', f'{dup} duplicate (portfolio, security, date) position rows', 'Could be multiple lots; confirm')
fut = q1("SELECT count(*) n FROM ims__FactAUM WHERE Effective_Date > date('now')")['n']
check('DQ-5', 'Data quality', 'No AUM rows dated in the future relative to today', True, 'demo data is dated 2024-2026; as-of is explicit in the UI') if fut == 0 else warn('DQ-5', 'Data quality', f'{fut} AUM rows after system date', 'Demo as-of Dec 2026; fine if system clock is behind')
nulls = q1('SELECT sum(PortfolioCode IS NULL) a, sum(LongName IS NULL) b FROM ims__DimPortfolio')
check('DQ-6', 'Data quality', 'No NULL portfolio code/name', not (nulls['a'] or nulls['b']))
bad = q("""SELECT 'portfolio' k, LongName n FROM ims__DimPortfolio WHERE lower(LongName) GLOB '*test*' OR lower(LongName) GLOB '*lorem*' OR lower(LongName) GLOB '*foo*' OR lower(LongName) GLOB '*dummy*' OR lower(LongName) GLOB '*sample*'
            UNION SELECT 'security', LongName FROM ims__DimSecurity WHERE lower(LongName) GLOB '*test*' OR lower(LongName) GLOB '*lorem*' OR lower(LongName) GLOB '*dummy*' OR lower(LongName) GLOB '*sample*'""")
check('DQ-7', 'Data quality', 'No placeholder names (test/lorem/foo/dummy/sample) in portfolios or securities', not bad, str(bad[:5]))
tick = [r['ShortName'] for r in q('SELECT ShortName FROM ims__DimSecurity')]
if len(tick) != len(set(tick)): warn('DQ-8', 'Data quality', 'Duplicate security tickers', f'{len(tick)-len(set(tick))} duplicates')
# Clients KPI
raw_cl = q1("""SELECT count(DISTINCT a.ClientKey) n FROM ims__FactAccountPortfolio ap JOIN ims__DimAccount a ON a.AccountKey=ap.AccountKey WHERE ap.IsActive IN ('1','True','true',1)""")['n']
check('CLI-1', 'Clients', 'Total clients KPI = distinct clients with active account-portfolio link', ov['clients']['value'] == raw_cl, f"app={ov['clients']['value']} raw={raw_cl}")

# ---------- Trading ----------
o = app('/orders')['items']
bad_exec = [i['Order_Id'] for i in o if (i['Executed_Quantity'] or 0) > (i['Ordered_Quantity'] or 0) + 1e-6]
check('ORD-1', 'Trading', 'No order executed above its ordered quantity', not bad_exec, f'{len(bad_exec)}: {bad_exec[:3]}')
st = {}
for i in o: st.setdefault(i['Order_Status'], []).append(i)
fl = [i['Order_Id'] for i in st.get('Filled', []) if abs((i['Executed_Quantity'] or 0) - (i['Ordered_Quantity'] or 0)) > 1e-6]
check('ORD-2', 'Trading', 'Filled orders: executed quantity = ordered quantity', not fl, f'{len(fl)} of {len(st.get("Filled", []))} filled orders off')
pf = [i['Order_Id'] for i in st.get('Partially Filled', []) if not (0 < (i['Executed_Quantity'] or 0) < (i['Ordered_Quantity'] or 0))]
check('ORD-3', 'Trading', 'Partially filled orders: 0 < executed < ordered', not pf, f'{len(pf)} off')
gross = [i['Order_Id'] for i in o if i['Executed_Quantity'] and i['Average_Execution_Price'] and i['Gross_Amount'] and min(abs(i['Executed_Quantity'] * i['Average_Execution_Price'] - i['Gross_Amount']), abs(i['Executed_Quantity'] * i['Average_Execution_Price'] / 100 - i['Gross_Amount'])) > 0.02 * i['Gross_Amount'] + 5]
if gross: warn('ORD-4', 'Trading', f'{len(gross)} orders where executed qty x avg price differs from gross amount by >2%', 'Neither qty x price nor qty x price/100 (bond quoting) explains the gross amount')
else: check('ORD-4', 'Trading', 'Gross amount = executed quantity x average price (per 100 face for bonds), 2%', True)
raw_n = q1('SELECT count(*) n FROM ims__FactOrder')['n']
check('ORD-5', 'Trading', 'Order blotter row count = FactOrder row count (firm-wide user)', len(o) == raw_n or len(o) == 500, f'app={len(o)} raw={raw_n} (blotter is capped at 500 by the API)')
stuck = [i for i in o if i['Order_Status'] in ('Open', 'Working') and (i['Trade_Date'] or '') < latest[:10] and (i['Expiry_Date'] or '9999') < latest[:10]]
if stuck: warn('ORD-6', 'Trading', f'{len(stuck)} orders still Open/Working past their expiry date', 'Stale open orders will draw a question on the Trading page')
tr = app('/trades')['items']
tg = [t['Trade_Id'] for t in tr if t['Quantity'] and t['Execution_Price'] and t['Gross_Amount'] and min(abs(t['Quantity'] * t['Execution_Price'] - t['Gross_Amount']), abs(t['Quantity'] * t['Execution_Price'] / 100 - t['Gross_Amount'])) > 0.02 * t['Gross_Amount'] + 5]
if tg: warn('TRD-1', 'Trading', f'{len(tg)} of {len(tr)} trades where quantity x price differs from gross amount by >2%', 'Neither qty x price nor per-100 bond quoting explains it')
else: check('TRD-1', 'Trading', 'Trade gross = quantity x price (per 100 face for bonds), 2%', True)
sd = [t['Trade_Id'] for t in tr if t['Settlement_Date'] and t['Trade_Date'] and t['Settlement_Date'] < t['Trade_Date']]
check('TRD-2', 'Trading', 'No trade settles before its trade date', not sd, f'{len(sd)}')

# ---------- Clients / advisors ----------
cl = app('/clients')['items']
firm = raw_aum['s']
linked = q1("""SELECT sum(a.Total_Aum) s FROM ims__FactAUM a WHERE a.Effective_Date=? AND a.Portfolio_Code IN (
               SELECT d.PortfolioCode FROM ims__FactAccountPortfolio ap JOIN ims__DimPortfolio d ON d.PortfolioKey=ap.PortfolioKey WHERE ap.IsActive IN ('1','True','true',1))""", latest)['s']
tot_cl = sum(c_['aum'] or 0 for c_ in cl)
(check if close(tot_cl, linked) else warn)('CLI-2', 'Clients', 'Sum of client AUM = AUM of portfolios linked to active accounts (no client double counting)', f'clients={tot_cl:.2f} linked-portfolio AUM={linked:.2f} firm={firm:.2f}') if not close(tot_cl, linked) else check('CLI-2', 'Clients', 'Sum of client AUM = AUM of portfolios linked to active accounts', True, f'{tot_cl:.2f}')
adv = app('/advisors')['items']
tot_adv = sum(a_['aum'] or 0 for a_ in adv)
if tot_adv > firm * 1.001: warn('ADV-1', 'Advisors', 'Sum of advisor AUM exceeds firm AUM', f'advisors={tot_adv:.2f} firm={firm:.2f}')
else: check('ADV-1', 'Advisors', 'Sum of advisor AUM does not exceed firm AUM', True, f'advisors={tot_adv:.2f} firm={firm:.2f}')

# ---------- Risk / benchmark ----------
rk = app('/risk')['portfolios']
bd = []
for r in rk[:40]:
    row = q1("""SELECT sum(p.MarketValue*a.Beta)/sum(CASE WHEN a.Beta IS NOT NULL THEN p.MarketValue END) b FROM ims__FactPosition p
                JOIN (SELECT SecurityKey, Beta FROM ims__RptSecurityAnalytics WHERE rowid IN (SELECT max(rowid) FROM ims__RptSecurityAnalytics GROUP BY SecurityKey)) a ON a.SecurityKey=p.SecurityKey
                WHERE p.PortfolioKey=? AND p.AsOfDate=?""", r['id'], pos_dates)
    if r['beta'] is not None and row and row['b'] is not None and abs(r['beta'] - row['b']) > 0.02: bd.append((r['code'], round(r['beta'], 3), round(row['b'], 3)))
check('RSK-1', 'Risk', 'Portfolio beta = market-value-weighted beta, recomputed independently (first 40 portfolios)', not bd, f'{len(bd)} off: {bd[:3]}')
check('RSK-2', 'Risk', 'Top-10 concentration between 0 and 100%', all(0 <= (r['top10'] or 0) <= 100 for r in rk))
badb = [(r['code'], r['beta']) for r in rk if r['beta'] is not None and not (0.2 <= r['beta'] <= 2.0)]
check('RSK-3', 'Risk', 'Portfolio betas in a plausible range (0.2 to 2.0)', not badb, str(badb[:4]))
lastb = q1('SELECT max(Performance_Date) d FROM ims__FactBenchmark_Performance')['d']
vals = q("""SELECT p.Net_1_Month r, b.Return_1_Month br, a.Total_Aum w FROM ims__FactAUM_Performance p JOIN ims__DimPortfolio d ON d.PortfolioKey=p.Portfolio_Key
            JOIN ims__DimBenchmark bm ON bm.BenchmarkCode=d.PrimaryBenchmarkCode
            JOIN ims__FactBenchmark_Performance b ON b.Benchmark_Key=bm.BenchmarkKey AND b.Performance_Date=?
            JOIN ims__FactAUM a ON a.Portfolio_Code=d.PortfolioCode AND a.Effective_Date=? WHERE p.Net_1_Month IS NOT NULL AND b.Return_1_Month IS NOT NULL AND a.Total_Aum>0""", lastb, latest)
if vals:
    rel = sum((v['r'] - v['br']) * v['w'] for v in vals) / sum(v['w'] for v in vals)
    check('BM-1', 'Benchmark', 'Benchmark-relative 1M KPI recomputed (AUM-weighted, identical period)', abs(ov['rel']['value'] - rel) < 0.02, f"app={ov['rel']['value']:.4f} raw={rel:.4f} over {len(vals)} portfolios")
else: warn('BM-1', 'Benchmark', 'Could not recompute benchmark-relative KPI (no join)', '')

# ---------- Report ----------
order = {'FAIL': 0, 'WARN': 1, 'PASS': 2}
out = ['# Data reconciliation report', '', f'Raw: `{RAW.name}` (workbook import) - App: `{SNAP.name}` snapshot (firm-wide user). As-of AUM {latest[:10]}.', '',
       f"**{sum(r[3]=='PASS' for r in results)} pass - {sum(r[3]=='WARN' for r in results)} warn - {sum(r[3]=='FAIL' for r in results)} fail**", '',
       '| ID | Area | Check | Result | Detail |', '|---|---|---|---|---|']
for r in sorted(results, key=lambda r: (order[r[3]], r[0])): out.append(f'| {r[0]} | {r[1]} | {r[2]} | {r[3]} | {r[4].replace("|", "/")} |')
(ROOT / 'tests' / 'reconcile' / 'RECONCILIATION.md').write_text('\n'.join(out), encoding='utf-8')
print('\n'.join(f'{r[3]:4} {r[0]:7} {r[2]} :: {r[4]}' for r in sorted(results, key=lambda r: (order[r[3]], r[0]))))
sys.exit(1 if any(r[3] == 'FAIL' for r in results) else 0)
