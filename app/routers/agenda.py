"""Expediente e cálculo de horários livres no dia."""
import sqlite3
from datetime import date, datetime, timedelta

from fastapi import APIRouter, HTTPException, Query, status

from app.auth import Prof
from app.database import Db
from app.schemas import AgendaDia, Expediente

router = APIRouter(tags=["Agenda"])

DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]


def expediente_do_dia(db: sqlite3.Connection, prof_id: int, dia: date) -> sqlite3.Row | None:
    return db.execute(
        "SELECT inicio, fim FROM expediente WHERE profissional_id = ? AND dia_semana = ?",
        (prof_id, dia.weekday()),
    ).fetchone()


def _min(hhmm: str) -> int:
    h, m = map(int, hhmm.split(":"))
    return h * 60 + m


def _hhmm(minutos: int) -> str:
    return f"{minutos // 60:02d}:{minutos % 60:02d}"


# ---------- Expediente ----------
@router.get("/expediente", response_model=list[Expediente])
def listar_expediente(prof: Prof, db: Db):
    rows = db.execute(
        "SELECT * FROM expediente WHERE profissional_id = ? ORDER BY dia_semana", (prof["id"],)
    ).fetchall()
    return [dict(r) for r in rows]


@router.put("/expediente", response_model=Expediente)
def definir_expediente(dados: Expediente, prof: Prof, db: Db):
    """Cria ou altera o horário de atendimento de um dia da semana."""
    db.execute(
        """
        INSERT INTO expediente (profissional_id, dia_semana, inicio, fim) VALUES (?, ?, ?, ?)
        ON CONFLICT(profissional_id, dia_semana) DO UPDATE SET inicio = excluded.inicio, fim = excluded.fim
        """,
        (prof["id"], dados.dia_semana, dados.inicio.strftime("%H:%M"), dados.fim.strftime("%H:%M")),
    )
    return dados


@router.delete("/expediente/{dia_semana}", status_code=status.HTTP_204_NO_CONTENT)
def remover_expediente(dia_semana: int, prof: Prof, db: Db):
    """Marca o dia da semana como sem atendimento."""
    cur = db.execute("DELETE FROM expediente WHERE profissional_id = ? AND dia_semana = ?", (prof["id"], dia_semana))
    if cur.rowcount == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dia sem expediente cadastrado")


# ---------- Horários livres ----------
def calcular_livres(db: sqlite3.Connection, prof_id: int, data: date, duracao: int, intervalo: int) -> AgendaDia:
    exp = expediente_do_dia(db, prof_id, data)
    if exp is None:
        return AgendaDia(data=data.isoformat(), duracao_minutos=duracao, horarios_livres=[])

    ocupados = [
        (_min(r["hora_inicio"]), _min(r["hora_fim"]))
        for r in db.execute(
            """
            SELECT s.hora_inicio, s.hora_fim FROM sessoes s JOIN alunos a ON a.id = s.aluno_id
            WHERE a.profissional_id = ? AND s.data = ? AND s.status <> 'cancelada'
            """,
            (prof_id, data.isoformat()),
        )
    ]
    inicio_exp, fim_exp = _min(exp["inicio"]), _min(exp["fim"])

    # Não sugere horários que já passaram
    if data < date.today():
        inicio_exp = fim_exp
    elif data == date.today():
        agora = datetime.now()
        inicio_exp = max(inicio_exp, agora.hour * 60 + agora.minute)
        # alinha ao próximo múltiplo do intervalo a partir do início do expediente
        resto = (inicio_exp - _min(exp["inicio"])) % intervalo
        if resto:
            inicio_exp += intervalo - resto

    livres = []
    t = inicio_exp
    while t + duracao <= fim_exp:
        fim_slot = t + duracao
        if all(not (t < f and fim_slot > i) for i, f in ocupados):
            livres.append({"inicio": _hhmm(t), "fim": _hhmm(fim_slot)})
        t += intervalo

    return AgendaDia(
        data=data.isoformat(),
        expediente={"inicio": exp["inicio"], "fim": exp["fim"]},
        duracao_minutos=duracao,
        horarios_livres=livres,
    )


@router.get("/agenda/horarios-livres", response_model=AgendaDia)
def horarios_livres(
    prof: Prof,
    db: Db,
    data: date = Query(..., description="Dia desejado (YYYY-MM-DD)"),
    duracao: int = Query(60, ge=15, le=480, description="Duração da sessão em minutos"),
    intervalo: int = Query(30, ge=5, le=240, description="De quantos em quantos minutos sugerir"),
):
    """
    Lista os horários em que cabe uma sessão de `duracao` minutos,
    considerando o expediente do dia e as sessões já agendadas.
    """
    return calcular_livres(db, prof["id"], data, duracao, intervalo)


def sugerir_horarios(
    db: sqlite3.Connection, prof_id: int, data: date, duracao: int, perto_de: int | None = None, limite: int = 5
) -> list[dict]:
    """Próximos horários livres a partir de `data` (até 21 dias), os mais próximos do horário pedido primeiro."""
    sugestoes: list[dict] = []
    for desloc in range(22):
        dia = data + timedelta(days=desloc)
        livres = calcular_livres(db, prof_id, dia, duracao, 30).horarios_livres
        if perto_de is not None:
            livres = sorted(livres, key=lambda h: abs(_min(h.inicio) - perto_de))
        # até 3 por dia, para oferecer dias diferentes
        sugestoes += [{"data": dia.isoformat(), "inicio": h.inicio, "fim": h.fim} for h in livres[:3]]
        if len(sugestoes) >= limite:
            break
    return sugestoes[:limite]
