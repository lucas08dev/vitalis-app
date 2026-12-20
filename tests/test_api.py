"""Testes de ponta a ponta da API (banco SQLite temporário por teste)."""
from concurrent.futures import ThreadPoolExecutor

import pytest

SEGUNDA = "2030-01-07"   # segunda-feira (expediente 08:00–18:00)
DOMINGO = "2030-01-06"   # domingo (sem expediente)


@pytest.fixture
def aluno(client):
    r = client.post("/alunos", json={"nome": "Maria Silva", "email": "maria@exemplo.com",
                                     "objetivo": "Hipertrofia"})
    assert r.status_code == 201
    return r.json()


def agendar(client, aluno_id, inicio, fim, data=SEGUNDA):
    return client.post("/sessoes", json={"aluno_id": aluno_id, "data": data,
                                         "hora_inicio": inicio, "hora_fim": fim})


# ---------- Alunos ----------
def test_crud_aluno(client, aluno):
    assert client.get(f"/alunos/{aluno['id']}").json()["nome"] == "Maria Silva"
    assert len(client.get("/alunos", params={"busca": "maria"}).json()) == 1

    r = client.put(f"/alunos/{aluno['id']}", json={"telefone": "11999990000"})
    assert r.json()["telefone"] == "11999990000"

    assert client.delete(f"/alunos/{aluno['id']}").status_code == 204
    assert client.get(f"/alunos/{aluno['id']}").status_code == 404


def test_email_duplicado(client, aluno):
    r = client.post("/alunos", json={"nome": "Outra", "email": "maria@exemplo.com"})
    assert r.status_code == 409


# ---------- Sessões ----------
def test_agendar_e_conflito(client, aluno):
    assert agendar(client, aluno["id"], "09:00", "10:00").status_code == 201
    # sobreposição parcial
    assert agendar(client, aluno["id"], "09:30", "10:30").status_code == 409
    # encostado no fim da anterior é permitido
    assert agendar(client, aluno["id"], "10:00", "11:00").status_code == 201


def test_agendar_fora_do_expediente(client, aluno):
    assert agendar(client, aluno["id"], "07:00", "08:00").status_code == 400
    assert agendar(client, aluno["id"], "10:00", "11:00", data=DOMINGO).status_code == 400


def test_cancelar_libera_horario(client, aluno):
    sessao = agendar(client, aluno["id"], "09:00", "10:00").json()
    r = client.patch(f"/sessoes/{sessao['id']}/status", json={"status": "cancelada"})
    assert r.json()["status"] == "cancelada"
    assert agendar(client, aluno["id"], "09:00", "10:00").status_code == 201


# ---------- Horários livres ----------
def test_horarios_livres(client, aluno):
    agendar(client, aluno["id"], "08:00", "09:00")
    agendar(client, aluno["id"], "10:00", "11:00")
    r = client.get("/agenda/horarios-livres",
                   params={"data": SEGUNDA, "duracao": 60, "intervalo": 60})
    inicios = [h["inicio"] for h in r.json()["horarios_livres"]]
    assert "08:00" not in inicios and "10:00" not in inicios
    assert inicios[:3] == ["09:00", "11:00", "12:00"]
    assert inicios[-1] == "17:00"


def test_horarios_livres_sem_expediente(client):
    r = client.get("/agenda/horarios-livres", params={"data": DOMINGO})
    assert r.json()["horarios_livres"] == []


def test_alterar_expediente(client):
    client.put("/expediente", json={"dia_semana": 6, "inicio": "09:00", "fim": "11:00"})
    r = client.get("/agenda/horarios-livres",
                   params={"data": DOMINGO, "duracao": 60, "intervalo": 60})
    assert [h["inicio"] for h in r.json()["horarios_livres"]] == ["09:00", "10:00"]


# ---------- Evolução ----------
def test_evolucao_e_resumo(client, aluno):
    sessao = agendar(client, aluno["id"], "09:00", "10:00").json()
    client.patch(f"/sessoes/{sessao['id']}/status", json={"status": "realizada"})

    url = f"/alunos/{aluno['id']}/evolucoes"
    assert client.post(url, json={"data": "2030-01-07", "descricao": "Avaliação inicial",
                                  "peso_kg": 80, "gordura_pct": 25,
                                  "sessao_id": sessao["id"]}).status_code == 201
    client.post(url, json={"data": "2030-03-07", "descricao": "Reavaliação",
                           "peso_kg": 76.5, "gordura_pct": 21})

    assert len(client.get(url).json()) == 2
    resumo = client.get(f"{url}/resumo").json()
    assert resumo["variacao"] == {"peso_kg": -3.5, "gordura_pct": -4}
    assert resumo["sessoes"]["realizadas"] == 1


# ---------- Concorrência ----------
def test_requisicoes_simultaneas(client):
    """A conexão SQLite precisa funcionar quando o FastAPI troca de thread."""
    rotas = ["/alunos", "/sessoes", "/expediente"] * 40
    with ThreadPoolExecutor(max_workers=12) as pool:
        codigos = list(pool.map(lambda rota: client.get(rota).status_code, rotas))
    assert set(codigos) == {200}
