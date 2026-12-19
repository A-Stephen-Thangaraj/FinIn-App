# Regenerates frontend/public/snapshot from the workbook. Needs the original FinIn FastAPI backend (git show 51f4c04:backend)
# running on :8000 with data/finin.db imported; run from that backend dir: python export_snapshot.py <out-dir>
import httpx, json, hashlib, sys, os, itertools, urllib.parse, shutil
sys.path.insert(0, os.getcwd())
OUT = sys.argv[1]
shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT + '/blobs')
c = httpx.Client(base_url='http://localhost:8000/api/v1', timeout=120)
USERS = {'ADMIN': 'priya.raman', 'TRADER': 'dorothy.ingram', 'PM': 'charlotte.everett', 'ADVISOR': 'arjun.prescott', 'CLIENT_SVC': 'ava.hartley'}
blobs = {}
def store(obj):
    s = json.dumps(obj, separators=(',', ':'), default=str)
    h = hashlib.sha1(s.encode()).hexdigest()[:12]
    p = f'{OUT}/blobs/{h}.json'
    if not os.path.exists(p): open(p, 'w').write(s)
    return h
def key(path, params=None):
    items = sorted((k, v) for k, v in (params or {}).items() if v)
    return path + ('?' + urllib.parse.urlencode(items) if items else '')
for role, user in USERS.items():
    r = c.post('/auth/login', json={'email': user + '@finin.example', 'password': 'FinIn!2026'}); r.raise_for_status()
    H = {'Authorization': 'Bearer ' + r.json()['access_token']}
    man = {}
    def get(path, params=None, quiet=False):
        r = c.get(path, params={k: v for k, v in (params or {}).items() if v}, headers=H)
        if r.status_code == 200:
            d = r.json(); man[key(path, params)] = store(d); return d
        if not quiet and r.status_code not in (403,): print(role, path, params, r.status_code, r.text[:100])
        man[key(path, params)] = {'status': r.status_code, 'message': (r.json().get('detail') if r.headers.get('content-type','').startswith('application/json') else r.text)[:200]}
        return None
    me = get('/auth/me'); 
    flt = get('/dashboard/filters')
    for p in ['/dashboard/insights','/portfolios','/performance','/risk','/orders','/trades','/cash','/esg','/clients','/advisors','/billing','/securities','/scenarios','/governance/catalog','/governance/glossary','/governance/quality','/governance/synchronization','/governance/errors','/governance/relationships','/admin/users','/admin/roles','/admin/audit-logs','/dashboard/allocation']:
        get(p)
    if flt:
        strategies = [s['code'] if isinstance(s, dict) else s for s in flt.get('strategies', [])]
        groups = [g['code'] if isinstance(g, dict) else g for g in flt.get('groups', [])]
        for s, g in itertools.product([''] + strategies, [''] + groups):
            for p in ['/dashboard/aum-history', '/dashboard/flows']: get(p, {'strategy': s, 'group': g})
            get('/dashboard/overview', {'strategy': s, 'group': g})
        for d in flt['dates']:
            get('/dashboard/overview', {'as_of': d}); get('/dashboard/allocation', {'as_of': d})
    pl = get('/portfolios')
    for it in (pl or {}).get('items', []):
        pid = it['id']
        for sub in ['', '/holdings', '/allocation', '/performance', '/risk', '/transactions']: get(f'/portfolios/{pid}{sub}')
    od = get('/orders')
    for it in (od or {}).get('items', []):
        get(f"/orders/{it.get('Order_Key')}", quiet=True)
    cl = get('/clients'); seen = set()
    for it in (cl or {}).get('items', []):
        d = get(f"/clients/{it['id']}")
        for a in (d or {}).get('accounts', []):
            aid = a.get('account_id') or a.get('id')
            if aid and aid not in seen: seen.add(aid); get(f'/accounts/{aid}')
    for it in (get('/securities') or []): get(f"/securities/{it['id']}")
    # scenario inputs + compare rows, computed in-process (same code the API uses)
    from app.services import finance as f
    from app.core.db import q1
    sc = {}
    for it in (pl or {}).get('items', []):
        code = it['code']
        rows, as_of, risk = f.scenario_inputs(code)
        rk = {str(r['SecurityKey']): {k: risk.get(r['SecurityKey'], {}).get(k) for k in ('Beta', 'ModifiedDur', 'Convexity', 'SpreadDur')} for r in rows}
        keep = ['SecurityKey','LongName','Ticker','AssetClassGroup','SectorGICS','ProductType','Currency','MarketValue']
        fee = q1("""SELECT sum(Calculated_Fees) fees, avg(Market_Value) mv FROM ims__FactBilling_Invoice WHERE Portfolio_Code=?
                AND Invoice_Date >= date((SELECT max(Invoice_Date) FROM ims__FactBilling_Invoice), '-12 months')""", (code,)) or {}
        cash = (q1("""SELECT Available_Cash_Balance avail FROM ims__FactCash_Balances c JOIN ims__DimPortfolio d ON d.PortfolioKey=c.Portfolio_Key
                     WHERE d.PortfolioCode=? ORDER BY As_Of_Date DESC LIMIT 1""", (code,)) or {}).get('avail') or 0
        sc[str(it['id'])] = {'code': code, 'as_of': as_of, 'rows': [{k: r[k] for k in keep} for r in rows], 'risk': rk,
                             'fee_bps': fee['fees'] / fee['mv'] * 10000 if fee.get('fees') and fee.get('mv') else None, 'cash': cash}
    man['__scenario_inputs'] = store(sc)
    cmp = {}
    for it in (pl or {}).get('items', []):
        r = c.post('/portfolios/compare', json={'ids': [it['id']]}, headers=H)
        if r.status_code == 200: cmp[str(it['id'])] = r.json()[0]
    man['__compare'] = store(cmp)
    open(f'{OUT}/{role}.json', 'w').write(json.dumps(man, separators=(',', ':')))
    print(role, len(man), 'routes')
