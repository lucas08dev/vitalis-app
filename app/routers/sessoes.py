"""Endpoints de agendamento de sessões."""
import sqlite3
from datetime import date, time

from fastapi import APIRouter, HTTPException, Query, status

from app.auth import Prof
from app.database import Db
from app.routers.agenda import _min, expediente_do_dia, sugerir_horarios
from app.routers.alunos import buscar_aluno
from app.schemas import Sessao, SessaoCriar, SessaoHorario, SessaoStatus

router = APIRouter(prefix="/sessoes", tags=["Sessões"])

SELECT_SESSAO = """
    SELECT s.*, a.nome AS aluno_nome
    FROM sessoes s JOIN alunos a ON a.id = s.aluno_id
    WHERE a.profissional_id = ?
"""


def buscar_sessao(db: sqlite3.Connection, prof_id: int, sessao_id: int) -> dict:
    row = db.execute(SELECT_SESSAO + " AND s.id = ?", (prof_id, sessao_id)).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Sessão não encontrada")
    return dict(row)


def verificar_horario(
    db: sqlite3.Connection, prof_id: int, data: date, inicio: str, fim: str, ignorar: int = 0, so_conflito: bool = False
) -> None:
    """Recusa horário fora do expediente ou que se sobreponha a outra sessão ativa."""
    if not so_conflito:
        exp = expediente_do_dia(db, prof_id, data)
        if exp is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Não há atendimento neste dia")
        if inicio < exp["inicio"] or fim > exp["fim"]:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST, f"Fora do expediente ({exp['inicio']}–{exp['fim']})"
            )
    conflito = db.execute(
        """
        SELECT a.nome, s.hora_inicio, s.hora_fim FROM sessoes s JOIN alunos a ON a.id = s.aluno_id
        WHERE a.profissional_id = ? AND s.data = ? AND s.status <> 'cancelada'
          AND s.hora_inicio < ? AND s.hora_fim > ? AND s.id <> ?
        LIMIT 1
        """,
        (prof_id, data.isoformat(), fim, inicio, ignorar),
    ).fetchone()
    if conflito:
        msg = f"Horário ocupado por {conflito['nome']} ({conflito['hora_inicio']}–{conflito['hora_fim']})."
        if data >= date.today():
            duracao = _min(fim) - _min(inicio)
            opcoes = sugerir_horarios(db, prof_id, data, duracao, _min(inicio), 3)
            if opcoes:
                msg += " Livres mais próximos: " + ", ".join(
                    f"{date.fromisoformat(o['data']):%d/%m} às {o['inicio']}" for o in opcoes
                ) + "."
        raise HTTPException(status.HTTP_409_CONFLICT, msg)


def _hm(t: time) -> str:
    return t.strftime("%H:%M")


@router.post("", response_model=Sessao, status_code=status.HTTP_201_CREATED)
def agendar_sessao(dados: SessaoCriar, prof: Prof, db: Db):
    # Trava de escrita: dois pedidos simultâneos não ocupam o mesmo horário
    db.execute("BEGIN IMMEDIATE")
    aluno = buscar_aluno(db, prof["id"], dados.aluno_id)
    if not aluno["ativo"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Aluno inativo")
    inicio, fim = _hm(dados.hora_inicio), _hm(dados.hora_fim)
    verificar_horario(db, prof["id"], dados.data, inicio, fim)
    cur = db.execute(
        """
        INSERT INTO sessoes (aluno_id, data, hora_inicio, hora_fim, tipo, observacoes)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (dados.aluno_id, dados.data.isoformat(), inicio, fim, dados.tipo, dados.observacoes),
    )
    return buscar_sessao(db, prof["id"], cur.lastrowid)


@router.get("", response_model=list[Sessao])
def listar_sessoes(
    prof: Prof,
    db: Db,
    data: date | None = Query(None, description="Filtra por dia (YYYY-MM-DD)"),
    status_sessao: str | None = Query(None, alias="status"),
):
    sql = SELECT_SESSAO
    params: list = [prof["id"]]
    if data:
        sql += " AND s.data = ?"
        params.append(data.isoformat())
    if status_sessao:
        sql += " AND s.status = ?"
        params.append(status_sessao)
    sql += " ORDER BY s.data, s.hora_inicio"
    return [dict(r) for r in db.execute(sql, params).fetchall()]


@router.get("/{sessao_id}", response_model=Sessao)
def obter_sessao(sessao_id: int, prof: Prof, db: Db):
    return buscar_sessao(db, prof["id"], sessao_id)


@router.put("/{sessao_id}/horario", response_model=Sessao)
def reagendar_sessao(sessao_id: int, dados: SessaoHorario, prof: Prof, db: Db):
    """Muda data e horário da mesma sessão (não conta como cancelamento nas análises)."""
    db.execute("BEGIN IMMEDIATE")
    atual = buscar_sessao(db, prof["id"], sessao_id)
    if atual["status"] != "agendada":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Só é possível reagendar sessões agendadas")
    dia, inicio, fim = dados.data.isoformat(), _hm(dados.hora_inicio), _hm(dados.hora_fim)
    verificar_horario(db, prof["id"], dados.data, inicio, fim, ignorar=sessao_id)
    mudou = (dia, inicio) != (atual["data"], atual["hora_inicio"])
    db.execute(
        """UPDATE sessoes SET data = ?, hora_inicio = ?, hora_fim = ?, tipo = ?, observacoes = ?,
                  reagendamentos = reagendamentos + ? WHERE id = ?""",
        (dia, inicio, fim, dados.tipo or atual["tipo"],
         dados.observacoes if "observacoes" in dados.model_fields_set else atual["observacoes"],
         int(mudou), sessao_id),
    )
    return buscar_sessao(db, prof["id"], sessao_id)


@router.patch("/{sessao_id}/status", response_model=Sessao)
def alterar_status(sessao_id: int, dados: SessaoStatus, prof: Prof, db: Db):
    """Marca a sessão como realizada, cancelada ou falta, ou devolve para agendada."""
    db.execute("BEGIN IMMEDIATE")
    atual = buscar_sessao(db, prof["id"], sessao_id)
    if atual["status"] == "cancelada" and dados.status != "cancelada":
        # O horário pode ter sido ocupado depois do cancelamento
        verificar_horario(db, prof["id"], date.fromisoformat(atual["data"]), atual["hora_inicio"],
                          atual["hora_fim"], ignorar=sessao_id, so_conflito=True)
    if atual["status"] != dados.status:
        db.execute("UPDATE sessoes SET status = ?, status_em = datetime('now', 'localtime') WHERE id = ?",
                   (dados.status, sessao_id))
    return buscar_sessao(db, prof["id"], sessao_id)


@router.delete("/{sessao_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_sessao(sessao_id: int, prof: Prof, db: Db):
    buscar_sessao(db, prof["id"], sessao_id)
    db.execute("DELETE FROM sessoes WHERE id = ?", (sessao_id,))
