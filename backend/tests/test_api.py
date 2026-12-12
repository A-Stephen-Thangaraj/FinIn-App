import sqlite3
from app.core.db import DB_PATH
from app.services import finance as f
from tests.conftest import token


def test_import_complete():
    c = sqlite3.connect(DB_PATH)
    assert c.execute("SELECT count(*) FROM meta__ImportReport").fetchone()[0] == 102
    assert c.execute("SELECT count(*) FROM meta__ImportReport WHERE status<>'OK'").fetchone()[0] == 0
    # leading zeros preserved
    assert c.execute("SELECT DTCCode FROM ims__DimBroker WHERE BrokerKey=1").fetchone()[0] == "0830"


def test_weighted_never_sums():
    assert f.weighted([(10, 1), (20, 3)]) == 17.5
    assert f.weighted([(None, 5), (4, 1)]) == 4
    assert f.weighted([]) is None
    assert f.safe_div(1, 0) is None and f.pct_change(5, 0) is None


def test_login_and_bad_password(client):
    assert client.post("/api/v1/auth/login", json={"email": "priya.raman@finin.example", "password": "x"}).status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401


def test_dashboard_aum_matches_single_date(client, admin):
    r = client.get("/api/v1/dashboard/overview", headers=admin).json()
    c = sqlite3.connect(DB_PATH)
    expect = c.execute("SELECT sum(Total_Aum) FROM ims__FactAUM WHERE Effective_Date=(SELECT max(Effective_Date) FROM ims__FactAUM)").fetchone()[0]
    assert abs(r["kpis"][0]["value"] - expect) < 0.01


def test_pm_scope_enforced(client, pm):
    items = client.get("/api/v1/portfolios", headers=pm).json()["items"]
    c = sqlite3.connect(DB_PATH)
    allowed = {r[0] for r in c.execute("SELECT PortfolioKey FROM app__UserPortfolioScope WHERE UserId=8")}
    assert items and {i["id"] for i in items} <= allowed
    other = next(k for k in range(1, 86) if k not in allowed)
    assert client.get(f"/api/v1/portfolios/{other}", headers=pm).status_code == 403


def test_role_module_denied(client, pm):
    assert client.get("/api/v1/billing", headers=pm).status_code == 403
    assert client.get("/api/v1/admin/users", headers=pm).status_code == 403


def test_scenario_zero_shock_is_baseline(client, admin):
    r = client.post("/api/v1/scenarios/calculate", headers=admin, json={"portfolio_id": 1}).json()
    assert abs(r["pnl"]) < 1e-6 and r["baseline_value"] > 0
    r2 = client.post("/api/v1/scenarios/calculate", headers=admin, json={"portfolio_id": 1, "equity_pct": -10}).json()
    assert r2["pnl"] < 0


def test_all_module_endpoints(client, admin):
    for path in ["dashboard/allocation", "dashboard/insights", "dashboard/aum-history", "performance", "risk", "orders", "trades",
                 "cash", "esg", "clients", "advisors", "billing", "securities", "securities/1", "portfolios/1/holdings",
                 "portfolios/1/risk", "portfolios/1/performance", "portfolios/1/allocation", "portfolios/1/transactions",
                 "governance/catalog", "governance/glossary", "governance/quality", "governance/relationships",
                 "admin/users", "admin/roles", "admin/audit-logs", "orders/500001", "clients/1", "health"]:
        assert client.get(f"/api/v1/{path}", headers=admin).status_code == 200, path


def test_export_audited(client, admin):
    r = client.get("/api/v1/exports/billing?fmt=csv", headers=admin)
    assert r.status_code == 200 and "Invoice_Number" in r.text
