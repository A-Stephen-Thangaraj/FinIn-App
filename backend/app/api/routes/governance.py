import json
from fastapi import APIRouter, Depends
from app.core.db import q
from app.security.auth import require

router = APIRouter(tags=["governance"])


@router.get("/governance/catalog")
def catalog(user=Depends(require("catalog"))):
    assets = q("""SELECT m.*, o.ContactName owner, e.ContactName expert, r.actual_rows, r.table_name, s.LastSyncTime
                  FROM AssetCatalog__AssetMetadata m LEFT JOIN AssetCatalog__Asset_Contact o ON o.ContactID=m.DataOwnerID
                  LEFT JOIN AssetCatalog__Asset_Contact e ON e.ContactID=m.DataExpertID
                  LEFT JOIN meta__ImportReport r ON r.source_name = m.SchemaName || '.' || m.AssetName
                  LEFT JOIN dbo__SyncControl s ON s.TableName = m.SchemaName || '.' || m.AssetName ORDER BY m.AssetDomain, m.AssetName""")
    cols = q("SELECT AssetID, ColumnName, ColumnDescription, DataType, NullableFlag, Is_CDE FROM AssetCatalog__AssetColumn ORDER BY AssetID, OrdinalPosition")
    by = {}
    for c in cols:
        by.setdefault(c["AssetID"], []).append(c)
    for a in assets:
        a["columns"] = by.get(a["AssetID"], [])
    return {"assets": assets, "classification": q("SELECT * FROM AssetCatalog__DataClassification"),
            "products": q("SELECT * FROM AssetCatalog__DataProductCatalog")}


@router.get("/governance/glossary")
def glossary(user=Depends(require("glossary"))):
    terms = q("SELECT * FROM AssetCatalog__BusinessGlossary ORDER BY BusinessTerm")
    maps = q("""SELECT g.GlossaryID, m.AssetName, m.SchemaName FROM AssetCatalog__GlossaryAssetMapping g
                JOIN AssetCatalog__AssetMetadata m ON m.AssetID=g.AssetID""")
    for t in terms:
        t["assets"] = [f"{m['SchemaName']}.{m['AssetName']}" for m in maps if m["GlossaryID"] == t["GlossaryID"]]
    return terms


@router.get("/governance/quality")
def quality(user=Depends(require("quality"))):
    rep = q("SELECT * FROM meta__ImportReport")
    for r in rep:
        r["columns_json"] = json.loads(r["columns_json"])
    checks = [
        ("Positions without a security", "SELECT count(*) n FROM ims__FactPosition p LEFT JOIN ims__DimSecurity s ON s.SecurityKey=p.SecurityKey WHERE s.SecurityKey IS NULL"),
        ("Positions without a portfolio", "SELECT count(*) n FROM ims__FactPosition p LEFT JOIN ims__DimPortfolio d ON d.PortfolioKey=p.PortfolioKey WHERE d.PortfolioKey IS NULL"),
        ("AUM rows without a portfolio", "SELECT count(*) n FROM ims__FactAUM a LEFT JOIN ims__DimPortfolio d ON d.PortfolioCode=a.Portfolio_Code WHERE d.PortfolioKey IS NULL"),
        ("Orders without a broker", "SELECT count(*) n FROM ims__FactOrder o LEFT JOIN ims__DimBroker b ON b.BrokerKey=o.Executing_Broker_Key WHERE b.BrokerKey IS NULL AND o.Executing_Broker_Key IS NOT NULL"),
        ("Malformed ISIN in RptSecurityAnalytics", "SELECT count(*) n FROM ims__RptSecurityAnalytics WHERE ISIN LIKE '<bound method%'"),
        ("Duplicate invoice numbers", "SELECT count(*) - count(DISTINCT Invoice_Number) n FROM ims__FactBilling_Invoice"),
        ("Securities missing FIGI", "SELECT count(*) n FROM ims__DimSecurity WHERE FIGI IS NULL"),
        ("Positions with null market value", "SELECT count(*) n FROM ims__FactPosition WHERE MarketValue IS NULL"),
    ]
    return {"tables": rep, "checks": [{"check": c, "failures": q(sql)[0]["n"]} for c, sql in checks],
            "row_count_audit": q("SELECT * FROM dbo__TableRowCountAudit ORDER BY abs(PercentageChange) DESC")}


@router.get("/governance/synchronization")
def sync(user=Depends(require("quality"))):
    return q("SELECT * FROM dbo__SyncControl ORDER BY LastSyncTime DESC")


@router.get("/governance/errors")
def errors(user=Depends(require("quality"))):
    return q("SELECT * FROM dbo__ErrorLog ORDER BY ErrorDateTime DESC")


@router.get("/governance/relationships")
def relationships(user=Depends(require("glossary"))):
    """Verified FK-style links: a column of one table whose values all exist in a dimension key."""
    edges = [("ims__FactPosition", "ims__DimSecurity", "SecurityKey"), ("ims__FactPosition", "ims__DimPortfolio", "PortfolioKey"),
             ("ims__FactAUM", "ims__DimPortfolio", "Portfolio_Code→PortfolioCode"), ("ims__FactCash_Balances", "ims__DimPortfolio", "Portfolio_Key→PortfolioKey"),
             ("ims__FactOrder", "ims__DimBroker", "Executing_Broker_Key→BrokerKey"), ("ims__FactTrade", "ims__DimSecurity", "Security_Key→SecurityKey"),
             ("ims__FactOrder_Allocation", "ims__FactOrder", "Order_Key"), ("ims__FactTrade_Allocation", "ims__FactTrade", "Trade_Key"),
             ("ims__DimSecurity", "ims__DimIssuer", "IssuerKey"), ("ims__DimSecurity", "ims__DimCountry", "CountryKey"),
             ("ims__DimSecurity", "ims__DimCurrency", "CurrencyKey"), ("ims__DimSecurity", "ims__DimLinkAssetClass", "LinkAssetClassKey"),
             ("ims__DimPortfolio", "ims__DimStrategy", "StrategyCode→Code"), ("ims__DimPortfolio", "ims__DimBenchmark", "PrimaryBenchmarkCode→BenchmarkCode"),
             ("ims__FactAccountPortfolio", "ims__DimAccount", "AccountKey"), ("ims__FactAccountPortfolio", "ims__DimPortfolio", "PortfolioKey"),
             ("ims__DimAccount", "ims__DimClient", "ClientKey"), ("ims__FactAUM_Performance", "ims__DimPortfolio", "Portfolio_Key→PortfolioKey"),
             ("ims__FactBenchmark_Performance", "ims__DimBenchmark", "Benchmark_Key→BenchmarkKey"), ("ims__FactRiskAnalytics", "ims__DimSecurity", "SecurityKey"),
             ("ims__FactBilling_Invoice", "ims__DimPortfolio", "Portfolio_Id→PortfolioKey"), ("ims__DimContact", "ims__DimClient", "Client_Key→ClientKey")]
    out = []
    for a, b, col in edges:
        fc, pc = (col.split("→") + [col])[:2]
        orphans = q(f'SELECT count(*) n FROM "{a}" x WHERE x.[{fc}] IS NOT NULL AND x.[{fc}] NOT IN (SELECT [{pc}] FROM "{b}")')[0]["n"]
        out.append({"source": a, "target": b, "column": col, "orphans": orphans})
    terms = q("""SELECT g.BusinessTerm term, 'AssetCatalog__' || '' || m.SchemaName || '__' || m.AssetName tbl FROM AssetCatalog__GlossaryAssetMapping gm
                 JOIN AssetCatalog__BusinessGlossary g ON g.GlossaryID=gm.GlossaryID JOIN AssetCatalog__AssetMetadata m ON m.AssetID=gm.AssetID""")
    for t in terms:
        t["tbl"] = t["tbl"].replace("AssetCatalog__", "", 1)
    return {"edges": out, "glossary_links": terms}
