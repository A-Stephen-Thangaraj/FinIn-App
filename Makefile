# Single entry point for the QA suites.  RAW_DB = SQLite import of the workbook (see scripts/export_snapshot.py)
.PHONY: test reconcile typecheck build
test: typecheck build reconcile
typecheck:
	npm --prefix frontend exec tsc -- --noEmit -p frontend
build:
	npm --prefix frontend run build
reconcile:
	python tests/reconcile/reconcile.py

# Needs the app running: make chat URL=https://<app>   (expected values come from the raw warehouse)
chat:
	python tests/chatbot/generate_cases.py
	node tests/chatbot/run_chat_suite.mjs $(URL)
