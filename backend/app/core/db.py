import os, sqlite3
from pathlib import Path

DB_PATH = Path(os.getenv("FININ_DB", Path(__file__).resolve().parents[3] / "data" / "finin.db"))


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH, check_same_thread=False)
    con.row_factory = sqlite3.Row
    return con


def q(sql: str, params=()) -> list[dict]:
    con = connect()
    try:
        return [dict(r) for r in con.execute(sql, params).fetchall()]
    finally:
        con.close()


def q1(sql: str, params=()):
    rows = q(sql, params)
    return rows[0] if rows else None


def execute(sql: str, params=()):
    con = connect()
    try:
        cur = con.execute(sql, params)
        con.commit()
        return cur.lastrowid
    finally:
        con.close()


def init_app_tables():
    """Application-managed tables use the app_ prefix (imported workbook security tables use app__)."""
    con = connect()
    con.executescript("""
    CREATE TABLE IF NOT EXISTS app_users(user_id INTEGER PRIMARY KEY, email TEXT UNIQUE, password_hash TEXT);
    CREATE TABLE IF NOT EXISTS app_audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT DEFAULT CURRENT_TIMESTAMP,
        user_email TEXT, event TEXT, resource TEXT, outcome TEXT, detail TEXT);
    CREATE TABLE IF NOT EXISTS app_scenarios(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, name TEXT,
        portfolio_code TEXT, params_json TEXT, result_json TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS app_watchlist(user_id INTEGER, portfolio_code TEXT, PRIMARY KEY(user_id, portfolio_code));
    -- frequently used metric views
    CREATE VIEW IF NOT EXISTS v_latest_aum AS
      SELECT a.* FROM ims__FactAUM a WHERE a.Effective_Date = (SELECT max(Effective_Date) FROM ims__FactAUM);
    CREATE VIEW IF NOT EXISTS v_latest_position AS
      SELECT p.*, s.LongName, s.ShortName AS Ticker, s.SectorGICS, s.IndustryGICS, s.ProductType, s.MaturityDate AS SecMaturity,
             s.Coupon AS SecCoupon, ac.AssetClassName, COALESCE(ac.ParentAssetClassName, ac.AssetClassName) AS AssetClassGroup,
             c.Name AS Country, c.Code AS CountryCode, cur.Code AS Currency
      FROM ims__FactPosition p JOIN ims__DimSecurity s ON s.SecurityKey = p.SecurityKey
      LEFT JOIN ims__DimLinkAssetClass ac ON ac.LinkAssetClassKey = s.LinkAssetClassKey
      LEFT JOIN ims__DimCountry c ON c.CountryKey = s.CountryKey
      LEFT JOIN ims__DimCurrency cur ON cur.CurrencyKey = s.CurrencyKey
      WHERE p.AsOfDate = (SELECT max(AsOfDate) FROM ims__FactPosition);
    """)
    con.commit()
    con.close()
