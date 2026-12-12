import datetime as dt, os
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.core.db import q, q1, execute

SECRET = os.getenv("FININ_JWT_SECRET", "dev-only-change-me")
DEMO_PASSWORD = os.getenv("FININ_DEMO_PASSWORD", "FinIn!2026")
ph = PasswordHasher()
bearer = HTTPBearer(auto_error=False)

FIRM_WIDE = {"ADMIN", "EXEC", "RISK", "ANALYST", "STEWARD", "ENG", "TRADER", "BILLING"}
# module -> roles allowed. Inspected role codes: ADMIN ADVISOR ANALYST BILLING CLIENT_SVC ENG EXEC PM RISK STEWARD TRADER
MODULES = {
    "dashboard": "*", "insights": "*", "portfolios": "*", "performance": "*", "benchmarks": "*", "securities": "*",
    "scenarios": "*", "glossary": "*", "finin-ai": "*", "reports": "*", "settings": "*",
    "risk": {"ADMIN", "EXEC", "PM", "ANALYST", "RISK"},
    "cash": {"ADMIN", "EXEC", "PM", "ANALYST", "RISK"},
    "esg": {"ADMIN", "EXEC", "PM", "ANALYST", "RISK"},
    "trading": {"ADMIN", "EXEC", "PM", "TRADER", "RISK"},
    "clients": {"ADMIN", "EXEC", "ADVISOR", "CLIENT_SVC"},
    "advisors": {"ADMIN", "EXEC", "ADVISOR", "CLIENT_SVC"},
    "billing": {"ADMIN", "EXEC", "BILLING"},
    "catalog": {"ADMIN", "STEWARD", "ENG"},
    "quality": {"ADMIN", "STEWARD", "ENG"},
    "access": {"ADMIN"},
    "audit": {"ADMIN"},
    "export": {"ADMIN", "EXEC", "PM", "ANALYST", "RISK", "BILLING", "STEWARD"},
}


def audit(email, event, resource, outcome="Allowed", detail=None):
    execute("INSERT INTO app_audit_log(user_email,event,resource,outcome,detail) VALUES (?,?,?,?,?)",
            (email, event, resource, outcome, detail))


def seed_demo_users():
    """Dev-only: every active workbook identity gets the demo password (hashed with Argon2)."""
    existing = {r["user_id"] for r in q("SELECT user_id FROM app_users")}
    h = None
    for u in q("SELECT UserId, UserPrincipalName FROM app__UserRole WHERE IsActive=1"):
        if u["UserId"] not in existing:
            h = h or ph.hash(DEMO_PASSWORD)
            execute("INSERT INTO app_users VALUES (?,?,?)", (u["UserId"], u["UserPrincipalName"].lower(), h))


def portfolio_scope(user: dict):
    """Set of authorised PortfolioKeys, or None for firm-wide roles."""
    role, uid = user["role"], user["id"]
    if role in FIRM_WIDE:
        return None
    today = dt.date.today().isoformat()
    if role == "PM":
        rows = q("""SELECT PortfolioKey FROM app__UserPortfolioScope WHERE UserId=? AND EffectiveFrom<=?
                    AND (EffectiveTo IS NULL OR EffectiveTo>=?)""", (uid, today, today))
    elif role == "ADVISOR":
        rows = q("SELECT PortfolioKey FROM app__UserAdvisorMap WHERE UserId=?", (uid,))
    elif role == "CLIENT_SVC":
        rows = q("""SELECT fap.PortfolioKey FROM app__UserBookScope b JOIN ims__DimAccount a ON a.ClientKey=b.ClientKey
                    JOIN ims__FactAccountPortfolio fap ON fap.AccountKey=a.AccountKey WHERE b.UserId=?""", (uid,))
    else:
        rows = []
    return {r["PortfolioKey"] for r in rows}


def client_scope(user: dict):
    role, uid = user["role"], user["id"]
    if role in FIRM_WIDE:
        return None
    if role == "ADVISOR":
        return {r["ClientKey"] for r in q("SELECT ClientKey FROM app__UserAdvisorMap WHERE UserId=?", (uid,))}
    if role == "CLIENT_SVC":
        return {r["ClientKey"] for r in q("SELECT ClientKey FROM app__UserBookScope WHERE UserId=?", (uid,))}
    return set()


def make_token(user_id: int, kind="access"):
    ttl = dt.timedelta(minutes=60) if kind == "access" else dt.timedelta(days=7)
    return jwt.encode({"sub": str(user_id), "kind": kind, "exp": dt.datetime.now(dt.timezone.utc) + ttl}, SECRET, "HS256")


def load_user(user_id: int):
    r = q1("SELECT UserId, UserPrincipalName, DisplayName, RoleCode, RoleName, TraderCode FROM app__UserRole WHERE UserId=? AND IsActive=1", (user_id,))
    if not r:
        return None
    return {"id": r["UserId"], "email": r["UserPrincipalName"], "name": r["DisplayName"], "role": r["RoleCode"],
            "role_name": r["RoleName"], "trader_code": r["TraderCode"],
            "modules": [m for m, roles in MODULES.items() if roles == "*" or r["RoleCode"] in roles]}


def verify_login(email: str, password: str):
    row = q1("SELECT user_id, password_hash FROM app_users WHERE email=?", (email.lower().strip(),))
    if not row:
        return None
    try:
        ph.verify(row["password_hash"], password)
    except VerifyMismatchError:
        return None
    return load_user(row["user_id"])


def decode(token: str, kind="access"):
    try:
        data = jwt.decode(token, SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    return int(data["sub"]) if data.get("kind") == kind else None


def current_user(creds: HTTPAuthorizationCredentials = Depends(bearer)):
    uid = decode(creds.credentials) if creds else None
    user = load_user(uid) if uid else None
    if not user:
        raise HTTPException(401, "Not authenticated")
    return user


def require(module: str):
    def dep(request: Request, user=Depends(current_user)):
        if module not in user["modules"]:
            audit(user["email"], "PermissionDenied", request.url.path, "Denied", module)
            raise HTTPException(403, f"Role {user['role']} cannot access {module}")
        return user
    return dep


def check_portfolio(user, portfolio_key: int, request_path: str):
    scope = portfolio_scope(user)
    if scope is not None and portfolio_key not in scope:
        audit(user["email"], "PermissionDenied", request_path, "Denied", f"portfolio {portfolio_key}")
        raise HTTPException(403, "Portfolio not in your access scope")
