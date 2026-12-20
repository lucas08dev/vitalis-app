"""Avaliações periódicas, indicadores personalizados, metas e progresso de cada aluno."""
import sqlite3
from collections import Counter, defaultdict
from datetime import date, timedelta

from fastapi import APIRouter, HTTPException, Query, status

from app.auth import Prof
from app.database import Db
from app.routers.alunos import buscar_aluno
from app.schemas import Avaliacao, AvaliacaoCriar, Indicador, IndicadorCriar, MetaCriar, MetaStatus

router = APIRouter(tags=["Evolução"])

# Medidas que já existem nos registros de evolução
FIXOS = {"peso": ("Peso", "kg", "peso_kg"), "gordura": ("Gordura corporal", "%", "gordura_pct")}


# ---------- Indicadores ----------
def _indicador(db: sqlite3.Connection, prof_id: int, indicador_id: int) -> sqlite3.Row:
    row = db.execute("SELECT * FROM indicadores WHERE id = ? AND profissional_id = ?",
                     (indicador_id, prof_id)).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")
    return row


@router.get("/indicadores", response_model=list[Indicador])
def listar_indicadores(prof: Prof, db: Db):
    return [dict(r) for r in db.execute("SELECT * FROM indicadores WHERE profissional_id = ? ORDER BY id", (prof["id"],))]


@router.post("/indicadores", response_model=Indicador, status_code=status.HTTP_201_CREATED)
def criar_indicador(dados: IndicadorCriar, prof: Prof, db: Db):
    if dados.nome.strip().lower() in {f[0].lower() for f in FIXOS.values()}:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Peso e gordura corporal já são acompanhados nos registros de evolução")
    try:
        cur = db.execute("INSERT INTO indicadores (profissional_id, nome, unidade, melhor) VALUES (?, ?, ?, ?)",
                         (prof["id"], dados.nome.strip(), dados.unidade.strip(), dados.melhor))
    except sqlite3.IntegrityError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um indicador com esse nome")
    return dict(_indicador(db, prof["id"], cur.lastrowid))


@router.put("/indicadores/{indicador_id}", response_model=Indicador)
def atualizar_indicador(indicador_id: int, dados: IndicadorCriar, prof: Prof, db: Db, ativo: bool = True):
    """Com `ativo=false` o indicador sai dos formulários, mas o histórico é mantido."""
    _indicador(db, prof["id"], indicador_id)
    try:
        db.execute("UPDATE indicadores SET nome = ?, unidade = ?, melhor = ?, ativo = ? WHERE id = ?",
                   (dados.nome.strip(), dados.unidade.strip(), dados.melhor, int(ativo), indicador_id))
    except sqlite3.IntegrityError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe um indicador com esse nome")
    return dict(_indicador(db, prof["id"], indicador_id))


# ---------- Avaliações ----------
@router.get("/alunos/{aluno_id}/avaliacoes", response_model=list[Avaliacao])
def listar_avaliacoes(aluno_id: int, prof: Prof, db: Db):
    buscar_aluno(db, prof["id"], aluno_id)
    valores = defaultdict(list)
    for v in db.execute("""SELECT v.* FROM avaliacao_valores v JOIN avaliacoes a ON a.id = v.avaliacao_id
                           WHERE a.aluno_id = ? ORDER BY v.indicador_id""", (aluno_id,)):
        valores[v["avaliacao_id"]].append(dict(v))
    return [dict(a) | {"valores": valores[a["id"]]} for a in db.execute(
        "SELECT * FROM avaliacoes WHERE aluno_id = ? ORDER BY data DESC, id DESC", (aluno_id,))]


@router.post("/alunos/{aluno_id}/avaliacoes", response_model=Avaliacao, status_code=status.HTTP_201_CREATED)
def registrar_avaliacao(aluno_id: int, dados: AvaliacaoCriar, prof: Prof, db: Db):
    buscar_aluno(db, prof["id"], aluno_id)
    ids = [v.indicador_id for v in dados.valores]
    if len(set(ids)) != len(ids):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Indicador repetido na avaliação")
    for i in ids:
        _indicador(db, prof["id"], i)
    av = db.execute("INSERT INTO avaliacoes (aluno_id, data, observacoes) VALUES (?, ?, ?)",
                    (aluno_id, dados.data.isoformat(), dados.observacoes)).lastrowid
    db.executemany("INSERT INTO avaliacao_valores VALUES (?, ?, ?)",
                   [(av, v.indicador_id, v.valor) for v in dados.valores])
    return {"id": av, "data": dados.data.isoformat(), "observacoes": dados.observacoes, "valores": dados.valores}


@router.delete("/avaliacoes/{avaliacao_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_avaliacao(avaliacao_id: int, prof: Prof, db: Db):
    cur = db.execute("""DELETE FROM avaliacoes WHERE id = ? AND aluno_id IN
                        (SELECT id FROM alunos WHERE profissional_id = ?)""", (avaliacao_id, prof["id"]))
    if cur.rowcount == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Avaliação não encontrada")


# ---------- Séries e progresso ----------
def series_do_aluno(db: sqlite3.Connection, prof_id: int, aluno_id: int) -> dict[str, dict]:
    series = {}
    evolucoes = db.execute("SELECT * FROM evolucoes WHERE aluno_id = ? ORDER BY data, id", (aluno_id,)).fetchall()
    for chave, (nome, unidade, coluna) in FIXOS.items():
        pontos = [{"data": e["data"], "valor": e[coluna]} for e in evolucoes if e[coluna] is not None]
        series[chave] = {"chave": chave, "nome": nome, "unidade": unidade, "melhor": "neutro", "pontos": pontos}
    for i in db.execute("SELECT * FROM indicadores WHERE profissional_id = ? ORDER BY id", (prof_id,)):
        series[str(i["id"])] = {"chave": str(i["id"]), "nome": i["nome"], "unidade": i["unidade"],
                                "melhor": i["melhor"], "pontos": []}
    for v in db.execute("""SELECT a.data, v.indicador_id, v.valor FROM avaliacao_valores v
                           JOIN avaliacoes a ON a.id = v.avaliacao_id
                           WHERE a.aluno_id = ? ORDER BY a.data, a.id""", (aluno_id,)):
        series[str(v["indicador_id"])]["pontos"].append({"data": v["data"], "valor": v["valor"]})
    return series


def _situacao(variacao: float, melhor: str) -> str:
    if variacao == 0:
        return "estável"
    if melhor == "neutro":
        return "mudou"  # o sistema não julga se é bom: depende do objetivo
    return "melhorou" if (variacao > 0) == (melhor == "maior") else "piorou"


def _media(pontos: list[dict], ini: str, fim: str) -> float | None:
    v = [p["valor"] for p in pontos if ini <= p["data"] <= fim]
    return round(sum(v) / len(v), 2) if v else None


def _frequencia(sessoes: list[sqlite3.Row], ini: str, fim: str) -> dict:
    c = Counter(s["status"] for s in sessoes if ini <= s["data"] <= fim)
    total = c["realizada"] + c["falta"]
    return {"realizadas": c["realizada"], "faltas": c["falta"], "canceladas": c["cancelada"],
            "taxa": round(c["realizada"] / total * 100, 1) if total else None}


@router.get("/alunos/{aluno_id}/progresso")
def progresso(
    aluno_id: int,
    prof: Prof,
    db: Db,
    inicio: date | None = Query(None, description="Sem data, usa todo o histórico"),
    fim: date | None = None,
):
    """Evolução de cada indicador no período, comparada com o período anterior de mesma duração."""
    buscar_aluno(db, prof["id"], aluno_id)
    fim = fim or date.today()
    if inicio and inicio > fim:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A data inicial precisa ser antes da final")
    ini_s, fim_s = inicio.isoformat() if inicio else "0000", fim.isoformat()
    anterior = None
    if inicio:
        ant_fim = inicio - timedelta(days=1)
        anterior = ((ant_fim - (fim - inicio)).isoformat(), ant_fim.isoformat())
    sessoes = db.execute("SELECT data, status FROM sessoes WHERE aluno_id = ?", (aluno_id,)).fetchall()
    series = series_do_aluno(db, prof["id"], aluno_id)

    indicadores = []
    for s in series.values():
        pontos = [p for p in s["pontos"] if ini_s <= p["data"] <= fim_s]
        if not pontos:
            continue
        primeiro, ultimo = pontos[0], pontos[-1]
        variacao = round(ultimo["valor"] - primeiro["valor"], 2) if len(pontos) > 1 else None
        indicadores.append({
            **s, "pontos": pontos, "primeiro": primeiro, "ultimo": ultimo,
            "penultimo": pontos[-2] if len(pontos) > 1 else None, "variacao": variacao,
            "variacao_pct": (round(variacao / abs(primeiro["valor"]) * 100, 1)
                             if variacao is not None and primeiro["valor"] else None),
            "situacao": _situacao(variacao, s["melhor"]) if variacao is not None else None,
            "media_periodo": _media(s["pontos"], ini_s, fim_s),
            "media_anterior": _media(s["pontos"], *anterior) if anterior else None,
        })

    por_mes: dict[str, Counter] = defaultdict(Counter)
    for s in sessoes:
        if ini_s <= s["data"] <= fim_s:
            por_mes[s["data"][:7]][s["status"]] += 1
    return {
        "periodo": {"inicio": inicio.isoformat() if inicio else None, "fim": fim_s},
        "periodo_anterior": {"inicio": anterior[0], "fim": anterior[1]} if anterior else None,
        "indicadores": indicadores,
        "frequencia": _frequencia(sessoes, ini_s, fim_s),
        "frequencia_anterior": _frequencia(sessoes, *anterior) if anterior else None,
        "por_mes": [{"mes": m, "realizadas": c["realizada"], "faltas": c["falta"]} for m, c in sorted(por_mes.items())],
        "metas": _metas(db, aluno_id, series),
    }


# ---------- Metas ----------
def _metas(db: sqlite3.Connection, aluno_id: int, series: dict) -> list[dict]:
    saida = []
    for m in db.execute("SELECT * FROM metas WHERE aluno_id = ? ORDER BY status, prazo IS NULL, prazo, id", (aluno_id,)):
        meta = dict(m) | {"indicador_nome": None, "unidade": "", "valor_atual": None, "progresso": None, "atingida": False}
        serie = series.get(m["indicador"]) if m["indicador"] else None
        if serie:
            meta |= {"indicador_nome": serie["nome"], "unidade": serie["unidade"]}
            if serie["pontos"]:
                atual, alvo = serie["pontos"][-1]["valor"], m["valor_alvo"]
                # Meta criada antes da primeira medição parte da primeira que existir
                inicial = m["valor_inicial"] if m["valor_inicial"] is not None else serie["pontos"][0]["valor"]
                falta = alvo - inicial
                p = (atual - inicial) / falta * 100 if falta else (100 if atual == alvo else 0)
                meta |= {"valor_inicial": inicial, "valor_atual": atual,
                         "progresso": round(max(0, min(100, p))), "atingida": p >= 100}
        saida.append(meta)
    return saida


@router.post("/alunos/{aluno_id}/metas", status_code=status.HTTP_201_CREATED)
def criar_meta(aluno_id: int, dados: MetaCriar, prof: Prof, db: Db):
    buscar_aluno(db, prof["id"], aluno_id)
    series = series_do_aluno(db, prof["id"], aluno_id)
    inicial = None
    if dados.indicador:
        if dados.indicador not in series:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Indicador não encontrado")
        pontos = series[dados.indicador]["pontos"]
        inicial = pontos[-1]["valor"] if pontos else None
    novo = db.execute(
        """INSERT INTO metas (aluno_id, descricao, indicador, valor_inicial, valor_alvo, prazo)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (aluno_id, dados.descricao.strip(), dados.indicador, inicial, dados.valor_alvo if dados.indicador else None,
         dados.prazo.isoformat() if dados.prazo else None)).lastrowid
    return next(m for m in _metas(db, aluno_id, series) if m["id"] == novo)


DO_PROFISSIONAL = "id = ? AND aluno_id IN (SELECT id FROM alunos WHERE profissional_id = ?)"


@router.patch("/metas/{meta_id}", status_code=status.HTTP_204_NO_CONTENT)
def alterar_meta(meta_id: int, dados: MetaStatus, prof: Prof, db: Db):
    if db.execute(f"UPDATE metas SET status = ? WHERE {DO_PROFISSIONAL}",
                  (dados.status, meta_id, prof["id"])).rowcount == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meta não encontrada")


@router.delete("/metas/{meta_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_meta(meta_id: int, prof: Prof, db: Db):
    if db.execute(f"DELETE FROM metas WHERE {DO_PROFISSIONAL}", (meta_id, prof["id"])).rowcount == 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meta não encontrada")
