from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from app.core.db import init_app_tables, q1
from app.security.auth import seed_demo_users, current_user
from app.api.routes import auth, dashboard, portfolios, modules, governance, admin, ai

app = FastAPI(title="FinIn Intelligence API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("startup")
def startup():
    init_app_tables()
    seed_demo_users()


for r in (auth.router, dashboard.router, portfolios.router, modules.router, governance.router, admin.router, ai.router):
    app.include_router(r, prefix="/api/v1")


@app.get("/api/v1/health")
def health():
    t = q1("SELECT count(*) n, max(imported_at) at FROM meta__ImportReport")
    return {"status": "ok", "tables": t["n"], "imported_at": t["at"]}


@app.get("/api/v1/search")
def search(term: str, user=Depends(current_user)):
    from app.core.db import q
    from app.security.auth import portfolio_scope
    from app.services.finance import in_clause
    w, p = in_clause("PortfolioKey", portfolio_scope(user))
    like = f"%{term}%"
    return {"portfolios": q(f"SELECT PortfolioKey id, PortfolioCode code, LongName name FROM ims__DimPortfolio WHERE (LongName LIKE ? OR PortfolioCode LIKE ?) {w} LIMIT 8", (like, like, *p)),
            "securities": q("SELECT SecurityKey id, ShortName code, LongName name FROM ims__DimSecurity WHERE LongName LIKE ? OR ShortName LIKE ? LIMIT 8", (like, like))}
