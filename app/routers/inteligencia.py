"""Inteligência de negócio, previsões, alertas e assistente."""
import sqlite3
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Query

from app import assistente
from app.analises import negocio, previsao
from app.analises.comum import minutos, reais, sessoes_do_profissional
from app.auth import Prof
from app.database import Db
from app.schemas import PerguntaAssistente

router = APIRouter(tags=["Inteligência"])


@router.get("/inteligencia/negocio")
def inteligencia_negocio(prof: Prof, db: Db, dias: int = Query(90, ge=7, le=365)):
    return negocio.analisar(db, prof["id"], dias)


def calcular_previsoes(db: sqlite3.Connection, prof_id: int) -> dict:
    alunos = [dict(a) for a in db.execute("SELECT id, nome, ativo FROM alunos WHERE profissional_id = ?", (prof_id,))]
    return previsao.analisar(alunos, sessoes_do_profissional(db, prof_id))


@router.get("/inteligencia/previsoes")
def inteligencia_previsoes(prof: Prof, db: Db):
    return calcular_previsoes(db, prof["id"])


def conflitos_futuros(db: sqlite3.Connection, prof_id: int) -> list[dict]:
    """Sessões futuras sobrepostas ou fora do expediente (ex.: o horário de atendimento mudou depois)."""
    expediente = {r["dia_semana"]: r for r in db.execute("SELECT * FROM expediente WHERE profissional_id = ?", (prof_id,))}
    futuras = [s for s in sessoes_do_profissional(db, prof_id)
               if s["status"] == "agendada" and s["data"] >= date.today().isoformat()]
    saida = []
    anterior = None
    for s in futuras:
        exp = expediente.get(date.fromisoformat(s["data"]).weekday())
        motivo = None
        if anterior and anterior["data"] == s["data"] and minutos(anterior["hora_fim"]) > minutos(s["hora_inicio"]):
            motivo = f"sobrepõe a sessão de {anterior['aluno_nome']}"
        elif exp is None:
            motivo = "é em um dia sem atendimento"
        elif s["hora_inicio"] < exp["inicio"] or s["hora_fim"] > exp["fim"]:
            motivo = "está fora do horário de atendimento"
        if motivo:
            saida.append({"sessao_id": s["id"], "aluno_nome": s["aluno_nome"], "data": s["data"],
                          "hora_inicio": s["hora_inicio"], "motivo": motivo})
        if anterior is None or anterior["data"] != s["data"] or s["hora_fim"] > anterior["hora_fim"]:
            anterior = s
    return saida


@router.get("/alertas")
def alertas(prof: Prof, db: Db):
    """O que pede atenção agora. É calculado na hora: o alerta some quando a situação é resolvida."""
    agora = datetime.now()
    hoje, hora = agora.date().isoformat(), agora.strftime("%H:%M")
    saida: list[dict] = []

    def alerta(tipo: str, gravidade: str, titulo: str, texto: str, rota: str, aluno_id: int | None = None):
        saida.append({"id": f"{tipo}:{len(saida)}", "tipo": tipo, "gravidade": gravidade, "titulo": titulo,
                      "texto": texto, "rota": rota, "aluno_id": aluno_id})

    for c in conflitos_futuros(db, prof["id"])[:5]:
        dia = date.fromisoformat(c["data"])
        alerta("conflito", "alta", "Conflito na agenda",
               f"A sessão de {c['aluno_nome']} em {dia:%d/%m} às {c['hora_inicio']} {c['motivo']}.",
               f"/agenda?vista=dia&data={c['data']}")

    previsoes = calcular_previsoes(db, prof["id"])
    for r in [r for r in previsoes["riscos"] if r["nivel"] == "alto"][:5]:
        alerta("risco", "alta", f"{r['aluno_nome']} pode estar se afastando", f"{r['sinais'][0]}.",
               "/inteligencia?aba=previsoes", r["aluno_id"])
    depois = (agora.date() + timedelta(days=2)).isoformat()
    for f in [f for f in previsoes["faltas"]["sessoes"] if f["nivel"] == "alto" and f["data"] <= depois][:5]:
        dia = date.fromisoformat(f["data"])
        alerta("falta", "media", f"Chance de falta: {f['aluno_nome']}",
               f"Sessão em {dia:%d/%m} às {f['hora_inicio']}, chance estimada de {f['probabilidade']}%. "
               "Vale confirmar antes.", "/mensagens", f["aluno_id"])

    vencido, quantos = db.execute(
        """SELECT COALESCE(SUM(valor_centavos), 0), COUNT(*) FROM lancamentos WHERE profissional_id = ?
           AND tipo = 'receita' AND pago_em IS NULL AND vencimento < ?""", (prof["id"], hoje)).fetchone()
    if quantos:
        alerta("financeiro", "media", f"{reais(vencido / 100)} em atraso",
               f"{quantos} {'cobrança vencida' if quantos == 1 else 'cobranças vencidas'}.", "/financeiro?situacao=vencido")

    n = db.execute(
        """SELECT COUNT(*) FROM sessoes s JOIN alunos a ON a.id = s.aluno_id WHERE a.profissional_id = ?
           AND s.status = 'agendada' AND (s.data < ? OR (s.data = ? AND s.hora_fim <= ?))""",
        (prof["id"], hoje, hoje, hora)).fetchone()[0]
    if n:
        alerta("registro", "media", f"{n} {'sessão aguarda' if n == 1 else 'sessões aguardam'} registro",
               "Marque presença ou falta para manter as análises corretas.", "/sessoes")

    for s in db.execute(
        """SELECT s.*, a.nome FROM sessoes s JOIN alunos a ON a.id = s.aluno_id WHERE a.profissional_id = ?
           AND s.status = 'cancelada' AND s.data >= ? AND s.status_em >= ? ORDER BY s.data, s.hora_inicio LIMIT 5""",
            (prof["id"], hoje, (agora - timedelta(hours=48)).strftime("%Y-%m-%d %H:%M:%S"))):
        dia = date.fromisoformat(s["data"])
        alerta("cancelamento", "baixa", f"Horário liberado em {dia:%d/%m} às {s['hora_inicio']}",
               f"A sessão de {s['nome']} foi cancelada.", f"/agenda?vista=dia&data={s['data']}", s["aluno_id"])
    return saida


@router.post("/assistente")
def perguntar_assistente(dados: PerguntaAssistente, prof: Prof, db: Db):
    """Responde com os dados do próprio profissional. Nunca altera nada: ações voltam como proposta."""
    return assistente.responder(db, prof, dados.mensagem)
