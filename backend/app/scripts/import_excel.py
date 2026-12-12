"""Import every worksheet of the FinIn workbook into SQLite.

Idempotent: each warehouse table is dropped and rebuilt. Application tables (app_*) are untouched.
Usage: python -m app.scripts.import_excel --file ../data/FinIn_Warehouse_All_Tables.xlsx
"""
import argparse, datetime as dt, json, sqlite3, time
from decimal import Decimal
from pathlib import Path

import openpyxl

DEFAULT_DB = Path(__file__).resolve().parents[3] / "data" / "finin.db"


def sql_name(schema_table: str) -> str:
    schema, table = schema_table.split(".", 1)
    return f"{schema}__{table}"


def norm(v):
    if isinstance(v, (dt.datetime, dt.date)):
        return v.isoformat(sep=" ") if isinstance(v, dt.datetime) else v.isoformat()
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, str) and v.strip() == "":
        return None
    return v  # str keeps leading zeros; None stays NULL


def col_type(values):
    kinds = {type(v) for v in values if v is not None}
    if kinds and kinds <= {int, bool}:
        return "INTEGER"
    if kinds and kinds <= {int, float, bool}:
        return "REAL"
    return "TEXT"


def run(xlsx: Path, db: Path):
    t0 = time.time()
    wb = openpyxl.load_workbook(xlsx, read_only=True, data_only=True)
    index = list(wb["Index"].iter_rows(values_only=True))[1:]
    con = sqlite3.connect(db)
    con.execute("DROP TABLE IF EXISTS meta__ImportReport")
    con.execute("""CREATE TABLE meta__ImportReport(sheet TEXT, table_name TEXT, source_name TEXT, grp TEXT,
        expected_rows INT, actual_rows INT, expected_cols INT, actual_cols INT, duplicate_rows INT,
        null_cells INT, status TEXT, columns_json TEXT, imported_at TEXT)""")
    now = dt.datetime.now().isoformat(timespec="seconds")
    for sheet, schema_table, grp, exp_rows, exp_cols in index:
        if not sheet:
            continue
        name = sql_name(schema_table)  # resolves truncated sheet names via the index
        rows = list(wb[sheet].iter_rows(values_only=True))
        header = [str(h) if h is not None else f"col_{i}" for i, h in enumerate(rows[0])] if rows else []
        # de-duplicate header names without losing columns
        seen = {}
        for i, h in enumerate(header):
            if h in seen:
                seen[h] += 1
                header[i] = f"{h}_{seen[h]}"
            else:
                seen[h] = 0
        data = [[norm(v) for v in r] for r in rows[1:] if any(v is not None for v in r)]
        types = [col_type([r[i] for r in data]) for i in range(len(header))]
        con.execute(f'DROP TABLE IF EXISTS "{name}"')
        con.execute(f'CREATE TABLE "{name}" ({", ".join(f"[{h}] {t}" for h, t in zip(header, types))})')
        if header:
            con.executemany(f'INSERT INTO "{name}" VALUES ({",".join("?" * len(header))})', data)
        dups = len(data) - len({tuple(r) for r in data})
        nulls = sum(v is None for r in data for v in r)
        status = "OK" if (len(data) == exp_rows and len(header) == exp_cols) else "MISMATCH"
        con.execute("INSERT INTO meta__ImportReport VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (sheet, name, schema_table, grp, exp_rows, len(data), exp_cols, len(header), dups, nulls,
                     status, json.dumps(dict(zip(header, types))), now))
        # index id-like columns for joins
        for h in header:
            if h.lower().endswith(("key", "id", "code")) or h.lower() in ("asofdate", "date"):
                con.execute(f'CREATE INDEX IF NOT EXISTS "ix_{name}_{h}" ON "{name}" ([{h}])')
        print(f"{status:8} {name:45} rows {len(data)}/{exp_rows} cols {len(header)}/{exp_cols} dups {dups}")
    # Rebrand: workbook identities use @harborline.example; the app uses @finin.example. Only app__ (security) tables carry emails.
    for (t,) in con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'app\\_\\_%' ESCAPE '\\'").fetchall():
        for col in [c[1] for c in con.execute(f'PRAGMA table_info("{t}")') if c[2] == "TEXT"]:
            con.execute(f'UPDATE "{t}" SET [{col}] = REPLACE([{col}], \'@harborline.example\', \'@finin.example\') WHERE [{col}] LIKE \'%@harborline.example%\'')
    con.commit()
    bad = con.execute("SELECT count(*) FROM meta__ImportReport WHERE status<>'OK'").fetchone()[0]
    print(f"Imported {len(index)} tables in {time.time()-t0:.0f}s, {bad} mismatches -> {db}")
    con.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--file", required=True)
    p.add_argument("--db", default=str(DEFAULT_DB))
    a = p.parse_args()
    run(Path(a.file), Path(a.db))
