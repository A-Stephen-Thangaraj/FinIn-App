from fastapi import APIRouter, Depends
from app.core.db import q
from app.security.auth import require, MODULES

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users")
def users(user=Depends(require("access"))):
    rows = q("""SELECT u.*, (SELECT count(*) FROM app__UserPortfolioScope s WHERE s.UserId=u.UserId) portfolio_scopes,
                (SELECT count(*) FROM app__UserAdvisorMap s WHERE s.UserId=u.UserId) advisor_maps,
                (SELECT count(*) FROM app__UserBookScope s WHERE s.UserId=u.UserId) book_scopes FROM app__UserRole u ORDER BY RoleCode, DisplayName""")
    return rows


@router.get("/roles")
def roles(user=Depends(require("access"))):
    codes = [r["RoleCode"] for r in q("SELECT DISTINCT RoleCode FROM app__UserRole ORDER BY 1")]
    return {"roles": codes, "matrix": {m: (codes if r == "*" else sorted(r)) for m, r in MODULES.items()}}


@router.get("/audit-logs")
def audit_logs(user=Depends(require("audit"))):
    return {"application": q("SELECT * FROM app_audit_log ORDER BY id DESC LIMIT 500"),
            "warehouse": q("SELECT * FROM app__AccessAudit ORDER BY 2 DESC")}
