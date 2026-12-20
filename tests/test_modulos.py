"""Regras dos módulos: agenda, progresso, financeiro, inteligência, assistente e mensagens."""
import sqlite3
from datetime import date, datetime, timedelta

import pytest

from app.analises import financeiro, negocio, previsao

HOJE = date(2026, 12, 17)  # quinta-feira


def novo_aluno(c, nome="João Silva", **k):
    return c.post("/alunos", json={"nome": nome, **k}).json()["id"]


def sessao(id, dias_atras, status="realizada", aluno=1, hora="09:00"):
    return {"id": id, "aluno_id": aluno, "aluno_nome": f"Aluno {aluno}", "data": (HOJE - timedelta(days=dias_atras)).isoformat(),
            "hora_inicio": hora, "hora_fim": f"{int(hora[:2]) + 1:02d}:00", "status": status}


# ---------- Agenda ----------
def test_reagendar_mantem_a_sessao(client):
    a = novo_aluno(client)
    corpo = {"data": "2030-01-07", "hora_inicio": "09:00", "hora_fim": "10:00"}
    s1 = client.post("/sessoes", json={"aluno_id": a, **corpo, "observacoes": "nota"}).json()["id"]
    client.post("/sessoes", json={"aluno_id": a, **corpo, "hora_inicio": "11:00", "hora_fim": "12:00"})
    r = client.put(f"/sessoes/{s1}/horario", json={**corpo, "hora_inicio": "09:30", "hora_fim": "10:30"})
    assert r.status_code == 200 and r.json()["reagendamentos"] == 1 and r.json()["observacoes"] == "nota"
    r = client.put(f"/sessoes/{s1}/horario", json={**corpo, "hora_inicio": "11:30", "hora_fim": "12:30"})
    assert r.status_code == 409 and "Livres mais próximos" in r.json()["detail"]
    assert client.get(f"/sessoes/{s1}").json()["hora_inicio"] == "09:30"
    assert [s["status"] for s in client.get("/sessoes").json()] == ["agendada", "agendada"]


def test_reabrir_cancelada_nao_gera_conflito(client):
    a = novo_aluno(client)
    corpo = {"aluno_id": a, "data": "2030-01-07", "hora_inicio": "09:00", "hora_fim": "10:00"}
    s1 = client.post("/sessoes", json=corpo).json()["id"]
    client.patch(f"/sessoes/{s1}/status", json={"status": "cancelada"})
    client.post("/sessoes", json=corpo)
    assert client.patch(f"/sessoes/{s1}/status", json={"status": "agendada"}).status_code == 409


# ---------- Progresso ----------
def test_indicadores_por_categoria(client, outro):
    assert any("carga" in i["nome"] for i in client.get("/indicadores").json())
    assert any("Dor" in i["nome"] for i in outro.get("/indicadores").json())
    assert client.post("/indicadores", json={"nome": "Peso"}).status_code == 409


def test_progresso_metas_e_comparacao(client):
    a = novo_aluno(client)
    dor = client.post("/indicadores", json={"nome": "Dor", "melhor": "menor"}).json()["id"]
    for dia, valor in (("2026-01-10", 8), ("2026-02-10", 6), ("2026-02-20", 5)):
        client.post(f"/alunos/{a}/avaliacoes", json={"data": dia, "valores": [{"indicador_id": dor, "valor": valor}]})
    client.post(f"/alunos/{a}/evolucoes", json={"data": "2026-01-10", "descricao": "Início", "peso_kg": 80})
    client.post(f"/alunos/{a}/metas", json={"descricao": "Chegar a 70 kg", "indicador": "peso", "valor_alvo": 70})
    client.post(f"/alunos/{a}/evolucoes", json={"data": "2026-02-10", "descricao": "Meio", "peso_kg": 76})
    r = client.get(f"/alunos/{a}/progresso", params={"fim": "2026-03-01"}).json()
    por_chave = {i["chave"]: i for i in r["indicadores"]}
    assert por_chave[str(dor)]["variacao"] == -3 and por_chave[str(dor)]["situacao"] == "melhorou"
    assert por_chave["peso"]["situacao"] == "mudou"  # não julga peso
    assert r["metas"][0]["progresso"] == 40 and not r["metas"][0]["atingida"]
    r = client.get(f"/alunos/{a}/progresso", params={"inicio": "2026-02-01", "fim": "2026-02-28"}).json()
    ind = next(i for i in r["indicadores"] if i["chave"] == str(dor))
    assert (ind["media_periodo"], ind["media_anterior"]) == (5.5, 8)
    assert r["periodo_anterior"] == {"inicio": "2026-01-04", "fim": "2026-01-31"}


# ---------- Financeiro ----------
def test_lancamentos(client):
    a = novo_aluno(client)
    base = {"tipo": "receita", "descricao": "Mensalidade", "categoria": "Treino", "valor": 299.9, "vencimento": "2026-01-31", "aluno_id": a}
    r = client.post("/financeiro/lancamentos", json={**base, "repetir_meses": 3})
    assert [l["vencimento"] for l in r.json()] == ["2026-01-31", "2026-02-28", "2026-03-31"]
    assert r.json()[0]["valor"] == 299.9 and r.json()[0]["situacao"] == "vencido"
    lid = r.json()[0]["id"]
    futuro = (date.today() + timedelta(days=1)).isoformat()
    assert client.patch(f"/financeiro/lancamentos/{lid}/pagamento", json={"pago_em": futuro}).status_code == 400
    assert client.patch(f"/financeiro/lancamentos/{lid}/pagamento", json={"pago_em": "2026-02-01"}).json()["situacao"] == "pago"
    assert client.post("/financeiro/lancamentos", json={**base, "valor": 0}).status_code == 422
    s = client.post("/sessoes", json={"aluno_id": a, "data": "2030-01-07", "hora_inicio": "09:00", "hora_fim": "10:00"}).json()["id"]
    assert client.post("/financeiro/lancamentos", json={**base, "sessao_id": s}).status_code == 201
    assert client.post("/financeiro/lancamentos", json={**base, "sessao_id": s}).status_code == 409


def _banco(client, tmp_path):
    db = sqlite3.connect(tmp_path / "teste.db")
    db.row_factory = sqlite3.Row
    return db


def _receita(db, valor, vencimento, pago=None, categoria="Treino", aluno=None, tipo="receita"):
    db.execute("""INSERT INTO lancamentos (profissional_id, tipo, descricao, categoria, valor_centavos, vencimento, pago_em, aluno_id)
                  VALUES (1, ?, 'x', ?, ?, ?, ?, ?)""", (tipo, categoria, valor * 100, vencimento, pago, aluno))


def test_resumo_compara_os_mesmos_dias(client, tmp_path):
    a = novo_aluno(client)
    db = _banco(client, tmp_path)
    _receita(db, 1000, "2026-11-05", "2026-11-05")
    _receita(db, 500, "2026-11-25", "2026-11-25")      # depois do dia 17: fora da comparação
    _receita(db, 1180, "2026-12-05", "2026-12-05")
    _receita(db, 850, "2026-12-01", None, aluno=a)
    _receita(db, 200, "2026-12-30", None, aluno=a)
    _receita(db, 300, "2026-12-02", "2026-12-02", "Aluguel", tipo="despesa")
    r = financeiro.analisar(db, 1, HOJE, hoje=HOJE)
    assert (r["recebido"], r["recebido_anterior"], r["variacao_pct"]) == (1180, 1000, 18.0)
    assert (r["despesas"], r["resultado"]) == (300, 880)
    assert (r["pendente"], r["vencido"]) == (1050, 850)
    assert r["devedores"][0]["aluno_nome"] == "João Silva"
    textos = " ".join(i["titulo"] for i in r["insights"])
    assert "subiu 18%" in textos and "R$ 850,00 em atraso" in textos
    assert r["projecao"]["disponivel"] is False  # só um mês fechado


def test_projecao_usa_meses_fechados(client, tmp_path):
    db = _banco(client, tmp_path)
    for mes, v in (("08", 100), ("09", 200), ("10", 300), ("11", 400)):
        _receita(db, v, f"2026-{mes}-03", f"2026-{mes}-03")
    _receita(db, 9999, "2026-12-03", "2026-12-03")
    p = financeiro.analisar(db, 1, HOJE, hoje=HOJE)["projecao"]
    assert p["disponivel"] and [m["mes"] for m in p["meses"]] == ["2027-01", "2027-02", "2027-03"]
    assert (p["meses"][0]["estimado"], p["meses"][0]["minimo"], p["meses"][0]["maximo"]) == (250, 100, 400)
    assert p["premissas"]


# ---------- Inteligência ----------
def test_negocio_vazio_nao_inventa(client):
    r = client.get("/inteligencia/negocio").json()
    assert r["totais"]["ocupacao"] is None and r["totais"]["taxa_falta"] is None and r["insights"] == []
    p = client.get("/inteligencia/previsoes").json()
    assert p["riscos"] == [] and p["faltas"]["disponivel"] is False and p["cancelamentos"] == []
    assert client.get("/alertas").json() == []


def test_ocupacao_por_dia(client, tmp_path):
    a = novo_aluno(client)
    db = _banco(client, tmp_path)
    # 8 semanas: terças com 8 de 10 horas ocupadas, quintas com 2
    for semana in range(8):
        quinta = HOJE - timedelta(days=7 * semana)
        for dia, n in ((quinta, 2), (quinta - timedelta(days=2), 8)):
            for h in range(n):
                db.execute("INSERT INTO sessoes (aluno_id, data, hora_inicio, hora_fim, status) VALUES (?, ?, ?, ?, 'realizada')",
                           (a, dia.isoformat(), f"{8 + h:02d}:00", f"{9 + h:02d}:00"))
    r = negocio.analisar(db, 1, 90, hoje=HOJE)
    ocup = {d["nome"]: d["ocupacao"] for d in r["por_dia"]}
    assert ocup["terça"] == 80 and ocup["quinta"] == 20 and ocup["domingo"] is None
    assert any("80% nas terças" in i["texto"] for i in r["insights"])


# ---------- Previsões ----------
def test_risco_exige_historico():
    assert previsao.avaliar_risco({"id": 1, "nome": "Novo"}, [sessao(1, 3), sessao(2, 5)], HOJE)["nivel"] is None
    assert previsao.avaliar_risco({"id": 1, "nome": "Vazio"}, [], HOJE)["nivel"] is None


def test_risco_por_queda_de_frequencia():
    antes = [sessao(i, 22 + 3 * i) for i in range(18)][::-1]  # cerca de 2,3 por semana
    r = previsao.avaliar_risco({"id": 1, "nome": "João"}, [*antes, sessao(90, 18), sessao(91, 10, "falta"), sessao(92, 4, "cancelada")], HOJE)
    assert r["nivel"] == "alto" and r["queda_pct"] >= 60 and r["acoes"]
    estavel = [sessao(i, 3 * i) for i in range(25)][::-1]
    assert previsao.avaliar_risco({"id": 1, "nome": "Ana"}, estavel, HOJE)["nivel"] == "baixo"


def test_risco_com_sessoes_sem_registro_tem_confianca_baixa():
    antes = [sessao(i, 22 + 3 * i) for i in range(18)][::-1]
    r = previsao.avaliar_risco({"id": 1, "nome": "João"}, [*antes, sessao(90, 10, "agendada"), sessao(91, 4, "agendada")], HOJE)
    assert r["confianca"] == "baixa" and "Registre as sessões pendentes antes de concluir" in r["acoes"]


def test_chance_de_falta():
    hist = []
    for i in range(40):
        hist.append(sessao(i, 100 - 2 * i, "falta" if i % 2 else "realizada", aluno=1))
        hist.append(sessao(100 + i, 100 - 2 * i, "realizada", aluno=2, hora="10:00"))
    futuras = [sessao(900, -2, "agendada", 1), sessao(901, -2, "agendada", 2, "10:00"), sessao(902, -2, "agendada", 3, "11:00")]
    r = previsao.prever_faltas([*hist, *futuras], HOJE)
    p = {s["aluno_id"]: s for s in r["sessoes"]}
    assert 35 <= p[1]["probabilidade"] <= 55 and p[2]["probabilidade"] < 12
    assert 3 not in p and r["sem_dados"] == 1
    assert r["qualidade"]["melhor_que_media"] and r["qualidade"]["testadas"] >= 30
    assert previsao.prever_faltas(hist[:10] + futuras, HOJE)["sessoes"] == []


# ---------- Assistente ----------
@pytest.mark.parametrize("pergunta, trecho", [
    ("Quais são meus horários livres amanhã?", "sessão de 60 minutos"),
    ("Quais alunos estão com sessões pendentes?", "nenhuma sessão encerrada"),
    ("Quantos atendimentos realizei nesta semana?", "sessões realizadas nesta semana"),
    ("Encontre um horário disponível para um novo aluno", "próximos horários livres"),
    ("quem está em risco de abandonar?", "histórico"),
    ("quem está em risco?", "histórico"),
    ("quem está devendo?", "Nenhum pagamento pendente"),
    ("quanto recebi este mês?", "Nenhum recebimento registrado neste mês"),
    ("tem conflito na agenda?", "Nenhum conflito"),
    ("quantos alunos ativos eu tenho?", "1 aluno ativo"),
    ("como está minha agenda hoje?", "Nenhuma sessão hoje"),
    ("como faço um agendamento?", "Novo agendamento"),
    ("qual a capital da França", "Só consigo ajudar"),
    ("quando é a próxima sessão da Maria?", "Maria Souza não tem sessão futura"),
])
def test_assistente(client, pergunta, trecho):
    novo_aluno(client, "Maria Souza")
    r = client.post("/assistente", json={"mensagem": pergunta})
    assert r.status_code == 200 and trecho in r.json()["texto"], r.json()["texto"]


def test_assistente_propoe_sem_gravar(client):
    maria = novo_aluno(client, "Maria Souza")
    r = client.post("/assistente", json={"mensagem": "Agende a Maria para 07/01/2030 às 10h"}).json()
    assert r["acao"] == {"tipo": "agendar", "rotulo": "Revisar agendamento", "aluno_id": maria, "data": "2030-01-07", "hora_inicio": "10:00"}
    assert client.get("/sessoes").json() == []
    client.post("/sessoes", json={"aluno_id": maria, "data": "2030-01-07", "hora_inicio": "10:00", "hora_fim": "11:00"})
    r = client.post("/assistente", json={"mensagem": "Agende a Maria para 07/01/2030 às 10h"}).json()
    assert r["acao"] is None and "não está disponível" in r["texto"] and r["itens"][0]["acao"]["aluno_id"] == maria
    novo_aluno(client, "Maria Lima")
    r = client.post("/assistente", json={"mensagem": "marcar a maria amanhã às 9h"}).json()
    assert len(r["itens"]) == 2 and "maria" not in r["itens"][0]["pergunta"].replace("Maria", "")


# ---------- Mensagens ----------
def test_mensagens_e_rotina_automatica(client, tmp_path, monkeypatch):
    from app import mensagens
    a = novo_aluno(client, "Maria Souza", email="maria@exemplo.com", telefone="11999990000", observacoes="Diabetes")
    b = novo_aluno(client, "Rui Recusa", email="rui@exemplo.com", aceita_mensagens=False)
    db = _banco(client, tmp_path)
    for aluno, h in ((a, "09:00"), (b, "10:00")):
        client.post("/sessoes", json={"aluno_id": aluno, "data": "2030-01-07", "hora_inicio": h, "hora_fim": h[:3] + "30"})
    agora = datetime(2030, 1, 6, 12, 0)
    enviados = []
    monkeypatch.setattr(mensagens, "enviar_email", lambda *x: enviados.append(x))
    assert mensagens.processar_automaticas(db, agora) == 0  # desligado por padrão
    client.put("/conta", json={"lembrete_auto": True})
    assert mensagens.processar_automaticas(db, agora) == 1
    assert mensagens.processar_automaticas(db, agora) == 0  # não repete
    assert enviados[0][0] == "maria@exemplo.com" and "Diabetes" not in enviados[0][2]
    # Reagendou: o novo horário recebe outro lembrete
    s = client.get("/sessoes").json()[0]["id"]
    client.put(f"/sessoes/{s}/horario", json={"data": "2030-01-07", "hora_inicio": "11:00", "hora_fim": "12:00"})
    assert mensagens.processar_automaticas(db, agora) == 1
    db.close()

    envio = {"aluno_id": a, "tipo": "retencao", "canal": "email", "texto": "Olá, tudo bem?"}
    assert "não foi configurado" in client.post("/mensagens", json=envio).json()["detail"]
    assert client.post("/mensagens", json={**envio, "canal": "whatsapp"}).json()["status"] == "aberta"
    assert client.post("/mensagens", json={**envio, "aluno_id": b, "canal": "whatsapp"}).status_code == 400
    monkeypatch.setenv("SMTP_HOST", "x")
    monkeypatch.setenv("SMTP_REMETENTE", "x@exemplo.com")

    def falha(*_):
        raise OSError("sem rede")
    monkeypatch.setattr(mensagens, "enviar_email", falha)
    assert client.post("/mensagens", json=envio).json()["status"] == "falhou"
