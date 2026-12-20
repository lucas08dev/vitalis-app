"""Endpoints de alunos/pacientes e da evolução de cada um."""
import sqlite3

from fastapi import APIRouter, HTTPException, Query, status

from app.auth import Prof
from app.database import Db
from app.schemas import Aluno, AlunoAtualizar, AlunoCriar, Evolucao, EvolucaoCriar, Sessao

router = APIRouter(prefix="/alunos", tags=["Alunos"])


def buscar_aluno(db: sqlite3.Connection, prof_id: int, aluno_id: int) -> sqlite3.Row:
    """Só encontra alunos do próprio profissional; os de outros respondem 404."""
    aluno = db.execute(
        "SELECT * FROM alunos WHERE id = ? AND profissional_id = ?", (aluno_id, prof_id)
    ).fetchone()
    if aluno is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aluno não encontrado")
    return aluno


@router.post("", response_model=Aluno, status_code=status.HTTP_201_CREATED)
def criar_aluno(dados: AlunoCriar, prof: Prof, db: Db):
    try:
        cur = db.execute(
            """
            INSERT INTO alunos (profissional_id, nome, email, telefone, data_nascimento, objetivo,
                                observacoes, aceita_mensagens)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                prof["id"],
                dados.nome,
                dados.email,
                dados.telefone,
                dados.data_nascimento.isoformat() if dados.data_nascimento else None,
                dados.objetivo,
                dados.observacoes,
                int(dados.aceita_mensagens),
            ),
        )
    except sqlite3.IntegrityError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um aluno com esse e-mail")
    return dict(buscar_aluno(db, prof["id"], cur.lastrowid))


@router.get("", response_model=list[Aluno])
def listar_alunos(
    prof: Prof,
    db: Db,
    busca: str | None = Query(None, description="Filtra pelo nome"),
    apenas_ativos: bool = True,
):
    sql = "SELECT * FROM alunos WHERE profissional_id = ?"
    params: list = [prof["id"]]
    if apenas_ativos:
        sql += " AND ativo = 1"
    if busca:
        sql += " AND nome LIKE ?"
        params.append(f"%{busca}%")
    sql += " ORDER BY nome"
    return [dict(r) for r in db.execute(sql, params).fetchall()]


@router.get("/{aluno_id}", response_model=Aluno)
def obter_aluno(aluno_id: int, prof: Prof, db: Db):
    return dict(buscar_aluno(db, prof["id"], aluno_id))


@router.put("/{aluno_id}", response_model=Aluno)
def atualizar_aluno(aluno_id: int, dados: AlunoAtualizar, prof: Prof, db: Db):
    buscar_aluno(db, prof["id"], aluno_id)
    campos = dados.model_dump(exclude_unset=True)
    if campos:
        if campos.get("data_nascimento"):
            campos["data_nascimento"] = campos["data_nascimento"].isoformat()
        for obrigatorio in ("nome", "ativo", "aceita_mensagens"):
            if campos.get(obrigatorio, True) is None:
                del campos[obrigatorio]
    if campos:
        # nomes de coluna vêm do modelo Pydantic (lista fixa), valores vão como parâmetros
        sets = ", ".join(f"{c} = ?" for c in campos)
        try:
            db.execute(f"UPDATE alunos SET {sets} WHERE id = ?", (*campos.values(), aluno_id))
        except sqlite3.IntegrityError:
            raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um aluno com esse e-mail")
    return dict(buscar_aluno(db, prof["id"], aluno_id))


@router.delete("/{aluno_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_aluno(aluno_id: int, prof: Prof, db: Db):
    buscar_aluno(db, prof["id"], aluno_id)
    db.execute("DELETE FROM alunos WHERE id = ?", (aluno_id,))


# ---------- Sessões do aluno ----------
@router.get("/{aluno_id}/sessoes", response_model=list[Sessao], tags=["Sessões"])
def sessoes_do_aluno(aluno_id: int, prof: Prof, db: Db):
    buscar_aluno(db, prof["id"], aluno_id)
    rows = db.execute(
        """
        SELECT s.*, a.nome AS aluno_nome
        FROM sessoes s JOIN alunos a ON a.id = s.aluno_id
        WHERE s.aluno_id = ?
        ORDER BY s.data DESC, s.hora_inicio DESC
        """,
        (aluno_id,),
    ).fetchall()
    return [dict(r) for r in rows]


# ---------- Evolução ----------
@router.post(
    "/{aluno_id}/evolucoes",
    response_model=Evolucao,
    status_code=status.HTTP_201_CREATED,
    tags=["Evolução"],
)
def registrar_evolucao(aluno_id: int, dados: EvolucaoCriar, prof: Prof, db: Db):
    buscar_aluno(db, prof["id"], aluno_id)
    if dados.sessao_id is not None:
        sessao = db.execute(
            "SELECT id FROM sessoes WHERE id = ? AND aluno_id = ?", (dados.sessao_id, aluno_id)
        ).fetchone()
        if sessao is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sessão não pertence a este aluno")
    cur = db.execute(
        """
        INSERT INTO evolucoes (aluno_id, sessao_id, data, peso_kg, gordura_pct, descricao, observacoes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            aluno_id,
            dados.sessao_id,
            dados.data.isoformat(),
            dados.peso_kg,
            dados.gordura_pct,
            dados.descricao,
            dados.observacoes,
        ),
    )
    return dict(db.execute("SELECT * FROM evolucoes WHERE id = ?", (cur.lastrowid,)).fetchone())


@router.get("/{aluno_id}/evolucoes", response_model=list[Evolucao], tags=["Evolução"])
def listar_evolucoes(
    aluno_id: int,
    prof: Prof,
    db: Db,
    data_inicio: str | None = Query(None, description="YYYY-MM-DD"),
    data_fim: str | None = Query(None, description="YYYY-MM-DD"),
):
    buscar_aluno(db, prof["id"], aluno_id)
    sql = "SELECT * FROM evolucoes WHERE aluno_id = ?"
    params: list = [aluno_id]
    if data_inicio:
        sql += " AND data >= ?"
        params.append(data_inicio)
    if data_fim:
        sql += " AND data <= ?"
        params.append(data_fim)
    sql += " ORDER BY data, id"
    return [dict(r) for r in db.execute(sql, params).fetchall()]


@router.get("/{aluno_id}/evolucoes/resumo", tags=["Evolução"])
def resumo_evolucao(aluno_id: int, prof: Prof, db: Db):
    """Compara a primeira e a última medição de peso/gordura e conta as sessões."""
    buscar_aluno(db, prof["id"], aluno_id)
    primeira = db.execute(
        """SELECT data, peso_kg, gordura_pct FROM evolucoes
           WHERE aluno_id = ? AND peso_kg IS NOT NULL ORDER BY data, id LIMIT 1""",
        (aluno_id,),
    ).fetchone()
    ultima = db.execute(
        """SELECT data, peso_kg, gordura_pct FROM evolucoes
           WHERE aluno_id = ? AND peso_kg IS NOT NULL ORDER BY data DESC, id DESC LIMIT 1""",
        (aluno_id,),
    ).fetchone()
    contagem = db.execute(
        """SELECT
               COUNT(*) FILTER (WHERE status = 'realizada') AS realizadas,
               COUNT(*) FILTER (WHERE status = 'falta')     AS faltas,
               COUNT(*) FILTER (WHERE status = 'agendada')  AS agendadas
           FROM sessoes WHERE aluno_id = ?""",
        (aluno_id,),
    ).fetchone()

    variacao = None
    if primeira and ultima:
        variacao = {
            "peso_kg": round(ultima["peso_kg"] - primeira["peso_kg"], 2),
            "gordura_pct": (
                round(ultima["gordura_pct"] - primeira["gordura_pct"], 2)
                if ultima["gordura_pct"] is not None and primeira["gordura_pct"] is not None
                else None
            ),
        }
    return {
        "aluno_id": aluno_id,
        "primeira_medicao": dict(primeira) if primeira else None,
        "ultima_medicao": dict(ultima) if ultima else None,
        "variacao": variacao,
        "sessoes": dict(contagem),
    }


@router.get("/{aluno_id}/dados")
def exportar_dados(aluno_id: int, prof: Prof, db: Db):
    """Tudo o que existe sobre o aluno em um arquivo, para atender um pedido dele (LGPD)."""
    from app.routers.conta import arquivo_json, dados_do_aluno

    return arquivo_json(dados_do_aluno(db, buscar_aluno(db, prof["id"], aluno_id)), f"dados-aluno-{aluno_id}")
