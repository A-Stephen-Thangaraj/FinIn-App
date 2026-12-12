FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
ENV FININ_DB=/data/finin.db
CMD ["sh", "-c", "[ -f /data/finin.db ] || python -m app.scripts.import_excel --file /data/FinIn_Warehouse_All_Tables.xlsx --db /data/finin.db; uvicorn app.main:app --host 0.0.0.0 --port 8000"]
