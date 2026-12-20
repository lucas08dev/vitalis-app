"""Login, isolamento entre profissionais, LGPD e migração do banco antigo."""
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from tests.conftest import SENHA, criar_conta

ANTIGO = """
CREATE TABLE alunos (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, email TEXT UNIQUE, telefone TEXT,
  data_nascimento TEXT, objetivo TEXT, observacoes TEXT, ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')));
CREATE TABLE expediente (dia_semana INTEGER PRIMARY KEY, inicio TEXT NOT NULL, fim TEXT NOT NULL);
CREATE TABLE sessoes (id INTEGER PRIMARY KEY AUTOINCREMENT, aluno_id INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  data TEXT NOT NULL, hora_inicio TEXT NOT NULL, hora_fim TEXT NOT NULL, tipo TEXT NOT NULL DEFAULT 'treino',
  status TEXT NOT NULL DEFAULT 'agendada', observacoes TEXT, criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')));
CREATE INDEX idx_sessoes_data ON sessoes (data);
CREATE INDEX idx_sessoes_aluno ON sessoes (aluno_id);
CREATE TABLE evolucoes (id INTEGER PRIMARY KEY AUTOINCREMENT, aluno_id INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  sessao_id INTEGER REFERENCES sessoes(id) ON DELETE SET NULL, data TEXT NOT NULL, peso_kg REAL, gordura_pct REAL,
  descricao TEXT NOT NULL, observacoes TEXT, criado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime')));
CREATE INDEX idx_evolucoes_aluno ON evolucoes (aluno_id, data);
INSERT INTO alunos (id, nome, email) VALUES (7, 'Maria Antiga', 'maria@exemplo.com');
INSERT INTO expediente VALUES (2, '07:00', '12:00');
INSERT INTO sessoes (id, aluno_id, data, hora_inicio, hora_fim) VALUES (3, 7, '2030-01-09', '08:00', '09:00');
INSERT INTO evolucoes (aluno_id, sessao_id, data, peso_kg, descricao) VALUES (7, 3, '2030-01-09', 70, 'Avaliação');
"""


def test_tudo_exige_login(app_teste):
    """Percorre todas as rotas: nenhuma pode responder sem login, salvo as de entrada."""
    livres = {("POST", "/conta"), ("POST", "/conta/entrar"), ("POST", "/conta/sair"), ("GET", "/")}
    with TestClient(app_teste) as c:
        testadas = 0
        for caminho, metodos in c.get("/openapi.json").json()["paths"].items():
            for metodo in (m.upper() for m in metodos):
                if (metodo, caminho) in livres:
                    continue
                url = caminho
                for p in ("aluno_id", "sessao_id", "dia_semana", "indicador_id", "avaliacao_id", "meta_id", "lancamento_id"):
                    url = url.replace("{" + p + "}", "1")
                assert c.request(metodo, url).status_code == 401, (metodo, caminho)
                testadas += 1
        assert testadas >= 40


def test_login_senha_e_bloqueio(client, app_teste):
    c = TestClient(app_teste)
    dados = {"email": "ANA@exemplo.com", "senha": SENHA}
    r = c.post("/conta/entrar", json=dados)
    assert r.status_code == 200 and "senha" not in r.text
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert c.post("/conta/sair").status_code == 204
    assert c.get("/alunos").status_code == 401

    errado = {"email": "ana@exemplo.com", "senha": "errada"}
    assert [c.post("/conta/entrar", json=errado).status_code for _ in range(6)] == [401] * 5 + [429]
    assert c.post("/conta/entrar", json=dados).status_code == 429


def test_token_antigo_para_de_valer_ao_trocar_senha(client, app_teste):
    c = TestClient(app_teste)
    c.post("/conta/entrar", json={"email": "ana@exemplo.com", "senha": SENHA})
    assert client.put("/conta/senha", json={"senha_atual": "x", "senha_nova": "outra-senha-1"}).status_code == 400
    assert client.put("/conta/senha", json={"senha_atual": SENHA, "senha_nova": "outra-senha-1"}).status_code == 204
    assert client.get("/conta").status_code == 200
    assert c.get("/conta").status_code == 401


def test_banco_guarda_so_hashes(client, tmp_path):
    bruto = (tmp_path / "teste.db").read_bytes()
    assert SENHA.encode() not in bruto
    assert client.cookies["vitalis_sessao"].encode() not in bruto


def test_profissional_nao_acessa_dados_de_outro(client, outro):
    a = client.post("/alunos", json={"nome": "Paciente da Ana", "email": "p@exemplo.com"}).json()["id"]
    s = client.post("/sessoes", json={"aluno_id": a, "data": "2030-01-07", "hora_inicio": "09:00", "hora_fim": "10:00"}).json()["id"]
    ind = client.get("/indicadores").json()[0]["id"]
    av = client.post(f"/alunos/{a}/avaliacoes", json={"data": "2026-01-05", "valores": [{"indicador_id": ind, "valor": 50}]}).json()["id"]
    m = client.post(f"/alunos/{a}/metas", json={"descricao": "Meta"}).json()["id"]
    l = client.post("/financeiro/lancamentos", json={"tipo": "receita", "descricao": "Aula", "categoria": "Treino", "valor": 100,
                                                    "vencimento": "2026-01-05", "aluno_id": a}).json()[0]["id"]
    lanc = {"descricao": "Aula", "categoria": "Treino", "valor": 1, "vencimento": "2026-01-05"}
    horario = {"data": "2030-01-08", "hora_inicio": "09:00", "hora_fim": "10:00"}
    tentativas = [
        ("GET", f"/alunos/{a}", None), ("PUT", f"/alunos/{a}", {"nome": "Invadido"}), ("DELETE", f"/alunos/{a}", None),
        ("GET", f"/alunos/{a}/sessoes", None), ("GET", f"/alunos/{a}/evolucoes", None), ("GET", f"/alunos/{a}/evolucoes/resumo", None),
        ("POST", f"/alunos/{a}/evolucoes", {"data": "2026-01-01", "descricao": "x"}),
        ("GET", f"/alunos/{a}/progresso", None), ("GET", f"/alunos/{a}/dados", None), ("GET", f"/alunos/{a}/avaliacoes", None),
        ("POST", f"/alunos/{a}/avaliacoes", {"data": "2026-01-01", "valores": [{"indicador_id": ind, "valor": 1}]}),
        ("POST", f"/alunos/{a}/metas", {"descricao": "xx"}), ("DELETE", f"/avaliacoes/{av}", None),
        ("PATCH", f"/metas/{m}", {"status": "concluida"}), ("DELETE", f"/metas/{m}", None),
        ("PUT", f"/indicadores/{ind}", {"nome": "Invadido"}),
        ("POST", "/sessoes", {"aluno_id": a, **horario}), ("GET", f"/sessoes/{s}", None), ("DELETE", f"/sessoes/{s}", None),
        ("PATCH", f"/sessoes/{s}/status", {"status": "falta"}), ("PUT", f"/sessoes/{s}/horario", horario),
        ("PUT", f"/financeiro/lancamentos/{l}", lanc), ("DELETE", f"/financeiro/lancamentos/{l}", None),
        ("PATCH", f"/financeiro/lancamentos/{l}/pagamento", {"pago_em": "2026-01-05"}),
        ("POST", "/financeiro/lancamentos", {**lanc, "tipo": "receita", "aluno_id": a}),
        ("POST", "/financeiro/lancamentos", {**lanc, "tipo": "receita", "sessao_id": s}),
        ("GET", f"/mensagens/rascunho?tipo=retencao&aluno_id={a}", None),
        ("POST", "/mensagens", {"aluno_id": a, "tipo": "retencao", "canal": "whatsapp", "texto": "Olá, tudo bem?"}),
    ]
    for metodo, url, corpo in tentativas:
        assert outro.request(metodo, url, json=corpo).status_code == 404, (metodo, url)
    # Indicador de outro profissional também não pode ser usado em aluno próprio
    b = outro.post("/alunos", json={"nome": "Paciente da Bia", "email": "p@exemplo.com"}).json()["id"]
    assert outro.post(f"/alunos/{b}/avaliacoes", json={"data": "2026-01-01", "valores": [{"indicador_id": ind, "valor": 1}]}).status_code == 404

    for url in ("/alunos", "/sessoes", "/financeiro/lancamentos", "/alertas", "/mensagens", "/mensagens/pendentes",
                "/inteligencia/negocio", "/inteligencia/previsoes", "/financeiro/resumo", "/conta/dados"):
        assert "da Ana" not in outro.get(url).text, url
    assert "da Ana" not in outro.post("/assistente", json={"mensagem": "quando é a próxima sessão do Paciente"}).text
    # A agenda de um não bloqueia a do outro
    assert outro.post("/sessoes", json={"aluno_id": b, "data": "2030-01-07", "hora_inicio": "09:00", "hora_fim": "10:00"}).status_code == 201
    assert client.get(f"/alunos/{a}").json()["nome"] == "Paciente da Ana"


def test_exportar_e_excluir_conta(client, outro):
    a = client.post("/alunos", json={"nome": "Carla Dias", "observacoes": "Asma"}).json()["id"]
    outro.post("/alunos", json={"nome": "Fica"})
    dados = client.get("/conta/dados")
    assert "Carla Dias" in dados.text and "senha_hash" not in dados.text
    assert client.get(f"/alunos/{a}/dados").json()["cadastro"]["observacoes"] == "Asma"
    assert client.post("/conta/excluir", json={"senha": "errada"}).status_code == 400
    assert client.post("/conta/excluir", json={"senha": SENHA}).status_code == 204
    assert client.get("/alunos").status_code == 401
    assert [x["nome"] for x in outro.get("/alunos").json()] == ["Fica"]


def test_migracao_preserva_dados_e_entrega_a_primeira_conta(app_teste, tmp_path):
    banco = tmp_path / "teste.db"
    with sqlite3.connect(banco) as db:
        db.executescript(ANTIGO)
    with TestClient(app_teste) as c:
        criar_conta(c)
        assert [(a["id"], a["nome"]) for a in c.get("/alunos").json()] == [(7, "Maria Antiga")]
        assert c.get("/alunos/7/sessoes").json()[0]["id"] == 3
        assert c.get("/alunos/7/evolucoes").json()[0]["peso_kg"] == 70
        assert [e["dia_semana"] for e in c.get("/expediente").json()] == [2]
        segundo = TestClient(app_teste)
        criar_conta(segundo, "bia@exemplo.com")
        assert segundo.get("/alunos").json() == []
        # Exclusão em cascata continua funcionando depois da migração
        assert c.delete("/alunos/7").status_code == 204
        assert c.get("/sessoes").json() == []
    copias = list(Path(tmp_path).glob("teste.db.backup-*"))
    assert len(copias) == 1
    with sqlite3.connect(copias[0]) as db:
        assert db.execute("SELECT nome FROM alunos").fetchone()[0] == "Maria Antiga"
    with TestClient(app_teste):  # abrir de novo não migra outra vez
        pass
    assert len(list(Path(tmp_path).glob("teste.db.backup-*"))) == 1
