"""Charts for FinIn AI.

Gemini chooses what to plot (dataset, fields, chart type). The numbers are copied here from the tool results,
so a chart cannot contain a figure the model made up or mistyped.
"""
from functools import wraps

# most rows each kind can show legibly in the chat
MAX_ROWS = {"kpi": 8, "bar": 20, "donut": 10, "line": 60, "table": 25}

NAMES = {"aum": "AUM", "ytd": "YTD %", "m1": "1M %", "bm1": "Benchmark 1M %", "relative": "Relative 1M",
         "mv": "Market value", "mod_dur": "Modified duration", "top10": "Top 10 %", "oas": "OAS", "ytm": "YTM"}


def _name(field: str) -> str:
    return NAMES.get(field) or field.replace("Bm_", "Benchmark_").replace("_", " ").strip().capitalize()


def _is_number(v) -> bool:
    return v is None or (isinstance(v, (int, float)) and not isinstance(v, bool))


class Visuals:
    """Collects the datasets read during one question and the charts built from them."""

    def __init__(self):
        self.data, self.items = {}, []

    def reset(self):
        self.data.clear()
        self.items.clear()

    def record(self, tool):
        """Wrap a data tool so every list of rows it returns can be charted by id."""
        @wraps(tool)
        def run(*args, **kwargs):
            result = tool(*args, **kwargs)
            arg = next(iter([*args, *kwargs.values()]), None)
            prefix = tool.__name__ + (f":{str(arg).strip().upper()}" if tool.__name__ == "get_portfolio" else "")
            ids = []
            for key, rows in result.items():
                if isinstance(rows, list) and rows and isinstance(rows[0], dict):
                    self.data[f"{prefix}.{key}"] = rows
                    ids.append(f"{prefix}.{key}")
            return {**result, "dataset_ids": ids}
        return run

    # plain str annotations: the SDK cannot convert arguments annotated with Literal
    def show_chart(self, kind: str, dataset: str, label_field: str, value_fields: list[str], title: str, unit: str,
                   sort: str = "none", limit: int = 0, only: list[str] = []) -> dict:
        """Display a visual to the user, built from data a tool has already returned. Call a data tool first.

        Args:
            kind: kpi = headline number tiles; bar = compare or rank; line = change over time; donut = share of a whole; table = several columns.
            dataset: One of the dataset_ids returned by a data tool, for example list_portfolios.items.
            label_field: Field naming each bar, slice, point, tile or row, for example code, name, date or period.
            value_fields: Fields to plot. Fields in one chart must share a unit. A table may also include text fields.
            title: Short title saying what is shown, including the period.
            unit: "currency" for money, "percent" for returns and weights, otherwise "number".
            sort: "desc", "asc" or "none", by the first value field.
            limit: Keep only the first N rows after sorting. 0 keeps as many as fit.
            only: Keep only rows whose label is in this list. Empty keeps all.
        """
        if kind not in MAX_ROWS or unit not in ("currency", "percent", "number") or sort not in ("none", "desc", "asc"):
            raise ValueError(f"kind must be one of {', '.join(MAX_ROWS)}; unit currency, percent or number; sort none, desc or asc.")
        if not self.data:
            raise ValueError("No data yet. Call a data tool first, then show_chart.")
        rows = self.data.get(dataset)
        if rows is None:
            raise ValueError(f"Unknown dataset {dataset}. Available: {', '.join(self.data)}")
        missing = [f for f in [label_field, *value_fields] if f not in rows[0]]
        if missing or not value_fields:
            raise ValueError(f"Unknown fields {missing}. Fields are: {', '.join(rows[0])}")
        if only:
            rows = [r for r in rows if str(r[label_field]) in only]
        if kind != "table" and not all(_is_number(r[f]) for r in rows for f in value_fields):
            raise ValueError("Chart values must be numeric. Use a table for text fields.")
        if sort != "none":
            first = value_fields[0]
            rows = (sorted((r for r in rows if r[first] is not None), key=lambda r: r[first], reverse=sort == "desc")
                    + [r for r in rows if r[first] is None])
        if not rows:
            raise ValueError("No rows matched.")
        cap = MAX_ROWS[kind]
        keep = min(limit, cap) if limit > 0 else cap
        total, rows = len(rows), rows[-keep:] if kind == "line" else rows[:keep]  # a line keeps the latest points
        if kind == "donut" and len(rows) == 1:
            kind = "kpi"  # a single 100% slice says nothing; show the figure instead
        block = {"kind": kind, "title": title, "unit": unit,
                 "labels": [str(r[label_field]).removesuffix(" 00:00:00") for r in rows],
                 "series": [{"name": _name(f), "data": [r[f] for r in rows]} for f in value_fields]}
        if kind == "kpi" and "format" in rows[0]:
            block["formats"] = [r["format"] for r in rows]
        self.items.append(block)
        return {"shown": True, "rows_shown": len(rows), "rows_available": total}
