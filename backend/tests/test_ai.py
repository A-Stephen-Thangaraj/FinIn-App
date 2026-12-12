"""FinIn AI endpoint. Gemini is always faked: tests never send data off the machine."""
from types import SimpleNamespace

import pytest
from google.genai import _extra_utils, errors

from app.services import ai
from tests.conftest import token

URL = "/api/v1/ai/chat"


class Fake:
    """Stands in for genai.Client. `script(tools)` plays the model's turn."""

    def __init__(self, script):
        self.script, self.seen = script, {}
        self.chats = self

    def __call__(self, **kw):
        self.seen["client"] = kw
        return self

    def create(self, model, config, history):
        self.seen.update(model=model, config=config, history=history)
        return self

    def send_message(self, text):
        self.seen["message"] = text
        return SimpleNamespace(text=self.script({fn.__name__: _as_sdk(fn) for fn in self.seen["config"].tools}))


def _as_sdk(fn):
    """Run a tool the way the SDK does, including its conversion of arguments to the annotated types."""
    def call(**kwargs):
        return _extra_utils.invoke_function_from_dict_args(kwargs, fn)

    call.__name__ = fn.__name__
    return call


@pytest.fixture
def gemini(monkeypatch):
    monkeypatch.setattr(ai, "setting", {"GEMINI_API_KEY": "test-key"}.get)

    def install(script=lambda tools: "ok"):
        fake = Fake(script)
        monkeypatch.setattr(ai.genai, "Client", fake)
        return fake

    return install


def ask(client, headers, message="hi", history=()):
    return client.post(URL, headers=headers, json={"message": message, "history": list(history)})


def test_requires_login(client):
    assert client.post(URL, json={"message": "hi"}).status_code == 401


def test_missing_key_is_explained(client, admin, monkeypatch):
    monkeypatch.setattr(ai, "setting", {}.get)
    r = ask(client, admin)
    assert r.status_code == 503 and "GEMINI_API_KEY" in r.json()["detail"]


def test_reply_carries_text_sources_and_history(client, admin, gemini):
    def script(tools):
        kpis = tools["get_overview"]()["kpis"]
        return f"AUM {next(k['value'] for k in kpis if k['id'] == 'aum'):.0f}"

    fake = gemini(script)
    r = ask(client, admin, "total AUM?", [{"role": "user", "text": "a"}, {"role": "assistant", "text": "b"}])
    assert r.status_code == 200, r.text
    assert r.json()["text"].startswith("AUM 258")
    assert "ims.FactAUM" in r.json()["sources"]
    assert fake.seen["message"] == "total AUM?"
    assert [c.role for c in fake.seen["history"]] == ["user", "model"]


def test_identity_and_client_names_are_not_sent(client, admin, gemini):
    fake = gemini()
    ask(client, admin)
    prompt = fake.seen["config"].system_instruction
    assert "priya" not in prompt.lower()
    assert not any("client" in fn.__name__ for fn in fake.seen["config"].tools)


def test_tools_follow_role(client, pm, gemini):
    fake = gemini()
    ask(client, pm)
    names = {fn.__name__ for fn in fake.seen["config"].tools}
    assert "get_billing" not in names and {"get_risk", "get_portfolio"} <= names


def test_pm_only_sees_scoped_portfolios(client, admin, pm, gemini):
    mine = {p["code"] for p in client.get("/api/v1/portfolios", headers=pm).json()["items"]}
    other = next(p["code"] for p in client.get("/api/v1/portfolios", headers=admin).json()["items"] if p["code"] not in mine)
    got = {}

    def script(tools):
        got["list"] = {p["code"] for p in tools["list_portfolios"]()["items"]}
        got["perf"] = {p["PortfolioCode"] for p in tools["get_performance"]()["portfolios"]}
        got["own"] = tools["get_portfolio"](code=sorted(mine)[0])
        with pytest.raises(Exception, match="access scope"):
            tools["get_portfolio"](code=other)
        return "ok"

    gemini(script)
    assert ask(client, pm).status_code == 200
    assert got["list"] == mine and got["perf"] <= mine and got["own"]["top_holdings"]


def test_every_tool_runs_for_every_role(client, gemini):
    """Catches signature drift between the tools and the routes they reuse."""
    def script(tools):
        for name, fn in tools.items():
            if name in ("get_portfolio", "show_chart"):
                continue
            fn(**({"search": "a"} if name == "find_securities" else {}))
        return "ok"

    for who in ("priya.raman", "hannah.young", "tomas.lindqvist", "julian.kendrick"):
        gemini(script)
        assert ask(client, token(client, f"{who}@finin.example")).status_code == 200


@pytest.mark.parametrize("code,body,status,phrase", [
    (400, {"error": {"message": "API key not valid. Please pass a valid API key.", "status": "INVALID_ARGUMENT"}}, 502, "API key"),
    (403, {"error": {"message": "denied", "status": "PERMISSION_DENIED"}}, 502, "API key"),
    (404, {"error": {"message": "no model", "status": "NOT_FOUND"}}, 502, "GEMINI_MODEL"),
    (429, {"error": {"message": "quota", "status": "RESOURCE_EXHAUSTED"}}, 429, "limit"),
    (503, {"error": {"message": "overloaded", "status": "UNAVAILABLE"}}, 502, "503"),
])
def test_gemini_errors_are_readable(client, admin, gemini, code, body, status, phrase):
    def boom(tools):
        raise errors.APIError(code, body)

    gemini(boom)
    r = ask(client, admin)
    assert r.status_code == status and phrase in r.json()["detail"]


def test_network_failure(client, admin, gemini):
    def boom(tools):
        raise OSError("connection reset")

    gemini(boom)
    r = ask(client, admin)
    assert r.status_code == 502 and "reach Gemini" in r.json()["detail"]


def test_empty_answer_and_oversized_input(client, admin, gemini):
    gemini(lambda tools: None)
    assert ask(client, admin).status_code == 502
    assert ask(client, admin, "x" * 5000).status_code == 422
    assert ask(client, admin, "   ").status_code == 422


def test_overloaded_model_falls_back_once(client, admin, gemini):
    def script(tools):
        if fake.seen["model"] == ai.DEFAULT_MODEL:
            raise errors.APIError(503, {"error": {"message": "high demand", "status": "UNAVAILABLE"}})
        return "from fallback"

    fake = gemini(script)
    r = ask(client, admin)
    assert r.status_code == 200 and r.json()["text"] == "from fallback"
    assert fake.seen["model"] == ai.FALLBACK_MODELS[0]


def test_chart_numbers_come_from_the_warehouse(client, admin, gemini):
    top = client.get("/api/v1/portfolios", headers=admin).json()["items"][:3]

    def script(tools):
        assert "list_portfolios.items" in tools["list_portfolios"]()["dataset_ids"]
        tools["show_chart"](kind="bar", dataset="list_portfolios.items", label_field="code", value_fields=["aum"],
                            title="Largest", unit="currency", sort="desc", limit=3)
        return ""

    gemini(script)
    r = ask(client, admin)
    assert r.status_code == 200, r.text
    (v,) = r.json()["visuals"]
    assert v["labels"] == [p["code"] for p in top]
    assert v["series"] == [{"name": "AUM", "data": [p["aum"] for p in top]}]


def test_chart_of_one_portfolio_and_kpi_filter(client, admin, gemini):
    def script(tools):
        tools["get_portfolio"](code="pf1044")
        tools["show_chart"](kind="bar", dataset="get_portfolio:PF1044.returns_by_period", label_field="period",
                            value_fields=["portfolio", "benchmark"], title="Returns", unit="percent")
        tools["get_overview"]()
        tools["show_chart"](kind="kpi", dataset="get_overview.kpis", label_field="label", value_fields=["value"],
                            title="Headline", unit="number", only=["Total Assets Under Management", "YTD Return (net)"])
        return "done"

    gemini(script)
    returns, kpi = ask(client, admin).json()["visuals"]
    assert [s["name"] for s in returns["series"]] == ["Portfolio", "Benchmark"] and "1 month" in returns["labels"]
    assert kpi["formats"] == ["currency", "pct"] and len(kpi["labels"]) == 2


def test_bad_chart_request_tells_the_model_how_to_fix_it(client, admin, gemini):
    chart = dict(kind="bar", label_field="code", value_fields=["aum"], title="t", unit="currency")

    def script(tools):
        with pytest.raises(ValueError, match="No data yet"):
            tools["show_chart"](dataset="list_portfolios.items", **chart)
        tools["list_portfolios"]()
        with pytest.raises(ValueError, match="list_portfolios.items"):
            tools["show_chart"](dataset="nope", **chart)
        with pytest.raises(ValueError, match="Fields are"):
            tools["show_chart"](dataset="list_portfolios.items", **{**chart, "value_fields": ["nope"]})
        with pytest.raises(ValueError, match="numeric"):
            tools["show_chart"](dataset="list_portfolios.items", **{**chart, "value_fields": ["name"]})
        return "ok"

    gemini(script)
    assert ask(client, admin).json()["visuals"] == []


def test_fallback_does_not_duplicate_charts(client, admin, gemini):
    def script(tools):
        tools["get_allocation"]()
        tools["show_chart"](kind="donut", dataset="get_allocation.asset_class", label_field="name",
                            value_fields=["value"], title="Mix", unit="currency")
        if fake.seen["model"] == ai.DEFAULT_MODEL:
            raise errors.APIError(503, {"error": {"message": "high demand", "status": "UNAVAILABLE"}})
        return "ok"

    fake = gemini(script)
    assert len(ask(client, admin).json()["visuals"]) == 1


def test_last_fallback_is_used_when_earlier_models_are_out_of_quota(client, admin, gemini):
    def script(tools):
        if fake.seen["model"] != ai.FALLBACK_MODELS[-1]:
            raise errors.APIError(429, {"error": {"message": "quota", "status": "RESOURCE_EXHAUSTED"}})
        return "from lite"

    fake = gemini(script)
    assert ask(client, admin).json()["text"] == "from lite"


def test_one_part_donut_becomes_a_number_tile(client, admin, gemini):
    def script(tools):
        tools["get_allocation"]()
        tools["show_chart"](kind="donut", dataset="get_allocation.sector", label_field="name", value_fields=["weight"],
                            title="One", unit="percent", limit=1)
        tools["show_chart"](kind="donut", dataset="get_allocation.sector", label_field="name", value_fields=["weight"],
                            title="Many", unit="percent")
        return "ok"

    gemini(script)
    assert [v["kind"] for v in ask(client, admin).json()["visuals"]] == ["kpi", "donut"]
