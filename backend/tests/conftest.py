import pytest
from fastapi.testclient import TestClient
from app.main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def token(client, email):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "FinIn!2026"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="session")
def admin(client):
    return token(client, "priya.raman@finin.example")


@pytest.fixture(scope="session")
def pm(client):
    return token(client, "david.rossi@finin.example")
