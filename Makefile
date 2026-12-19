# Single entry point for the QA suites.  RAW_DB = SQLite import of the workbook (see scripts/export_snapshot.py)
.PHONY: test reconcile typecheck build
test: typecheck build reconcile
typecheck:
	npm --prefix frontend exec tsc -- --noEmit -p frontend
build:
	npm --prefix frontend run build
reconcile:
	python tests/reconcile/reconcile.py
