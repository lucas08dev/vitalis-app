"""Cada teste usa um banco temporário e uma conta própria."""
import pytest
from fastapi.testclient import TestClient

SENHA = "senha-de-teste"


@pytest.fixture
def app_teste(tmp_path, monkeypatch):
    monkeypatch.setenv("AGENDA_DB", str(tmp_path / "teste.db"))
    from app import auth
    from app.main import app  # lê o .env; por isso vem antes de limpar o SMTP
    for v in ("SMTP_HOST", "SMTP_REMETENTE"):
        monkeypatch.delenv(v, raising=False)
    auth._tentativas.clear()
    return app


def criar_conta(cliente, email="ana@exemplo.com", categoria="personal"):
    r = cliente.post("/conta", json={"nome": "Ana Teste", "email": email, "senha": SENHA, "categoria": categoria})
    assert r.status_code == 201, r.text
    return r.json()


@pytest.fixture
def client(app_teste):
    with TestClient(app_teste) as c:
        criar_conta(c)
        yield c


@pytest.fixture
def outro(client, app_teste):
    """Segundo profissional, com outro navegador."""
    c = TestClient(app_teste)
    criar_conta(c, "bia@exemplo.com", "fisioterapeuta")
    return c
