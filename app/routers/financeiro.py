"""Receitas, despesas, cobranças e indicadores financeiros."""
import sqlite3
from datetime import date

from fastapi import APIRouter, HTTPException, Query, status

from app.analises import financeiro as analise
from app.analises.comum import fim_mes, inicio_mes
from app.auth import Prof
from app.database import Db
from app.routers.alunos import buscar_aluno
from app.routers.sessoes import buscar_sessao
from app.schemas import Lancamento, LancamentoAtualizar, LancamentoCriar, Pagamento

router = APIRouter(prefix="/financeiro", tags=["Financeiro"])

SELECT = """SELECT l.*, a.nome AS aluno_nome FROM lancamentos l LEFT JOIN alunos a ON a.id = l.aluno_id
            WHERE l.profissional_id = ?"""


def _saida(r: sqlite3.Row) -> dict:
    situacao = "pago" if r["pago_em"] else "vencido" if r["vencimento"] < date.today().isoformat() else "pendente"
    return dict(r) | {"valor": r["valor_centavos"] / 100, "situacao": situacao}


def _buscar(db: sqlite3.Connection, prof_id: int, lancamento_id: int) -> sqlite3.Row:
    row = db.execute(SELECT + " AND l.id = ?", (prof_id, lancamento_id)).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lançamento não encontrado")
    return row


def _validar_pagamento(pago_em: date | None) -> str | None:
    if pago_em and pago_em > date.today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A data do pagamento não pode ser no futuro")
    return pago_em.isoformat() if pago_em else None


@router.get("/lancamentos", response_model=list[Lancamento])
def listar(
    prof: Prof,
    db: Db,
    inicio: date | None = Query(None, description="Vencimento a partir de"),
    fim: date | None = None,
    tipo: str | None = None,
    aluno_id: int | None = None,
):
    sql, params = SELECT, [prof["id"]]
    for trecho, valor in (
        (" AND l.vencimento >= ?", inicio and inicio.isoformat()),
        (" AND l.vencimento <= ?", fim and fim.isoformat()),
        (" AND l.tipo = ?", tipo),
        (" AND l.aluno_id = ?", aluno_id),
    ):
        if valor is not None:
            sql += trecho
            params.append(valor)
    return [_saida(r) for r in db.execute(sql + " ORDER BY l.vencimento DESC, l.id DESC", params)]


@router.post("/lancamentos", response_model=list[Lancamento], status_code=status.HTTP_201_CREATED)
def criar(dados: LancamentoCriar, prof: Prof, db: Db):
    """Com `repetir_meses`, cria uma cobrança por mês; só a primeira pode nascer paga."""
    pago = _validar_pagamento(dados.pago_em)
    aluno_id = dados.aluno_id
    if dados.sessao_id is not None:
        if dados.repetir_meses > 1:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Uma cobrança de sessão não pode se repetir")
        aluno_id = buscar_sessao(db, prof["id"], dados.sessao_id)["aluno_id"]
    if aluno_id is not None:
        buscar_aluno(db, prof["id"], aluno_id)
    ids = []
    for i in range(dados.repetir_meses):
        mes = inicio_mes(dados.vencimento, i)
        vencimento = mes.replace(day=min(dados.vencimento.day, fim_mes(mes).day))
        try:
            ids.append(db.execute(
                """INSERT INTO lancamentos (profissional_id, tipo, descricao, categoria, valor_centavos, vencimento,
                                            pago_em, aluno_id, sessao_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (prof["id"], dados.tipo, dados.descricao.strip(), dados.categoria.strip(), int(dados.valor * 100),
                 vencimento.isoformat(), pago if i == 0 else None, aluno_id, dados.sessao_id)).lastrowid)
        except sqlite3.IntegrityError:
            raise HTTPException(status.HTTP_409_CONFLICT, "Esta sessão já tem uma cobrança lançada")
    return [_saida(_buscar(db, prof["id"], i)) for i in ids]


@router.put("/lancamentos/{lancamento_id}", response_model=Lancamento)
def atualizar(lancamento_id: int, dados: LancamentoAtualizar, prof: Prof, db: Db):
    _buscar(db, prof["id"], lancamento_id)
    if dados.aluno_id is not None:
        buscar_aluno(db, prof["id"], dados.aluno_id)
    db.execute(
        """UPDATE lancamentos SET descricao = ?, categoria = ?, valor_centavos = ?, vencimento = ?,
                  pago_em = ?, aluno_id = ? WHERE id = ?""",
        (dados.descricao.strip(), dados.categoria.strip(), int(dados.valor * 100), dados.vencimento.isoformat(),
         _validar_pagamento(dados.pago_em), dados.aluno_id, lancamento_id))
    return _saida(_buscar(db, prof["id"], lancamento_id))


@router.patch("/lancamentos/{lancamento_id}/pagamento", response_model=Lancamento)
def registrar_pagamento(lancamento_id: int, dados: Pagamento, prof: Prof, db: Db):
    _buscar(db, prof["id"], lancamento_id)
    db.execute("UPDATE lancamentos SET pago_em = ? WHERE id = ?", (_validar_pagamento(dados.pago_em), lancamento_id))
    return _saida(_buscar(db, prof["id"], lancamento_id))


@router.delete("/lancamentos/{lancamento_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir(lancamento_id: int, prof: Prof, db: Db):
    _buscar(db, prof["id"], lancamento_id)
    db.execute("DELETE FROM lancamentos WHERE id = ?", (lancamento_id,))


@router.get("/resumo")
def resumo(
    prof: Prof,
    db: Db,
    mes: str | None = Query(None, pattern=r"^20\d{2}-(0[1-9]|1[0-2])$", description="AAAA-MM"),
    janela: int = Query(6, ge=1, le=12, description="Meses considerados por cliente e por serviço"),
):
    referencia = date.fromisoformat(f"{mes}-01") if mes else date.today()
    return analise.analisar(db, prof["id"], referencia, janela)
