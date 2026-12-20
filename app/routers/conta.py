"""Cadastro, login, perfil do profissional e direitos sobre os dados (LGPD)."""
import json
import sqlite3
from datetime import date

from fastapi import APIRouter, HTTPException, Request, Response, status

from app.auth import Prof, abrir_acesso, autenticar, encerrar_acesso, gerar_hash, senha_confere
from app.database import Db
from app.mensagens import smtp_configurado
from app.schemas import Conta, ContaAtualizar, ContaCriar, Entrar, SenhaConfirmar, SenhaTrocar

router = APIRouter(prefix="/conta", tags=["Conta"])

# Ponto de partida por categoria; o profissional muda livremente em Configurações.
# Peso e gordura corporal já existem nos registros de evolução.
INDICADORES_INICIAIS = {
    "personal": [
        ("Agachamento, carga", "kg", "maior"), ("Supino, carga", "kg", "maior"),
        ("Flexões seguidas", "rep", "maior"), ("Cintura", "cm", "neutro"),
        ("Braço", "cm", "neutro"), ("Frequência cardíaca em repouso", "bpm", "neutro"),
    ],
    "fisioterapeuta": [
        ("Dor (0 a 10)", "", "menor"), ("Capacidade funcional", "%", "maior"),
        ("Amplitude de flexão", "°", "maior"), ("Amplitude de extensão", "°", "neutro"),
        ("Mobilidade (0 a 10)", "", "maior"), ("Força muscular (0 a 5)", "", "maior"),
    ],
    "nutricionista": [
        ("Cintura", "cm", "neutro"), ("Quadril", "cm", "neutro"), ("Massa magra", "kg", "maior"),
        ("Adesão ao plano", "%", "maior"), ("Água por dia", "L", "neutro"),
    ],
    "outro": [("Bem-estar (0 a 10)", "", "maior"), ("Dor (0 a 10)", "", "menor")],
}


def _conta(db: sqlite3.Connection, prof_id: int) -> dict:
    prof = db.execute("SELECT * FROM profissionais WHERE id = ?", (prof_id,)).fetchone()
    return {**dict(prof), "email_configurado": smtp_configurado()}


@router.post("", response_model=Conta, status_code=status.HTTP_201_CREATED)
def criar_conta(dados: ContaCriar, resposta: Response, db: Db):
    senha_hash = gerar_hash(dados.senha)
    db.execute("BEGIN IMMEDIATE")
    primeira = db.execute("SELECT 1 FROM profissionais").fetchone() is None
    try:
        prof_id = db.execute(
            "INSERT INTO profissionais (nome, email, senha_hash, categoria, registro) VALUES (?, ?, ?, ?, ?)",
            (dados.nome.strip(), dados.email, senha_hash, dados.categoria, dados.registro),
        ).lastrowid
    except sqlite3.IntegrityError:
        raise HTTPException(status.HTTP_409_CONFLICT, "Já existe uma conta com esse e-mail")
    if primeira:
        # Dados criados antes de existirem contas passam para a primeira conta
        db.execute("UPDATE alunos SET profissional_id = ? WHERE profissional_id IS NULL", (prof_id,))
        db.execute("UPDATE expediente SET profissional_id = ? WHERE profissional_id IS NULL", (prof_id,))
    if db.execute("SELECT 1 FROM expediente WHERE profissional_id = ?", (prof_id,)).fetchone() is None:
        db.executemany(
            "INSERT INTO expediente VALUES (?, ?, ?, ?)",
            [(prof_id, d, "08:00", "18:00") for d in range(5)] + [(prof_id, 5, "08:00", "12:00")],
        )
    db.executemany(
        "INSERT INTO indicadores (profissional_id, nome, unidade, melhor) VALUES (?, ?, ?, ?)",
        [(prof_id, *i) for i in INDICADORES_INICIAIS[dados.categoria]],
    )
    abrir_acesso(db, resposta, prof_id)
    return _conta(db, prof_id)


@router.post("/entrar", response_model=Conta)
def entrar(dados: Entrar, resposta: Response, db: Db):
    prof = autenticar(db, dados.email, dados.senha)
    abrir_acesso(db, resposta, prof["id"])
    return _conta(db, prof["id"])


@router.post("/sair", status_code=status.HTTP_204_NO_CONTENT)
def sair(requisicao: Request, resposta: Response, db: Db):
    encerrar_acesso(db, requisicao, resposta)


@router.get("", response_model=Conta)
def minha_conta(prof: Prof, db: Db):
    return _conta(db, prof["id"])


@router.put("", response_model=Conta)
def atualizar_conta(dados: ContaAtualizar, prof: Prof, db: Db):
    campos = {k: v for k, v in dados.model_dump(exclude_unset=True).items() if v is not None or k == "registro"}
    if campos:
        # nomes de coluna vêm do modelo Pydantic (lista fixa)
        sets = ", ".join(f"{c} = ?" for c in campos)
        db.execute(f"UPDATE profissionais SET {sets} WHERE id = ?", (*campos.values(), prof["id"]))
    return _conta(db, prof["id"])


@router.put("/senha", status_code=status.HTTP_204_NO_CONTENT)
def trocar_senha(dados: SenhaTrocar, resposta: Response, prof: Prof, db: Db):
    """Troca a senha e encerra os acessos abertos em outros aparelhos."""
    if not senha_confere(dados.senha_atual, prof["senha_hash"]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A senha atual não confere")
    db.execute("UPDATE profissionais SET senha_hash = ? WHERE id = ?", (gerar_hash(dados.senha_nova), prof["id"]))
    db.execute("DELETE FROM acessos WHERE profissional_id = ?", (prof["id"],))
    abrir_acesso(db, resposta, prof["id"])


def dados_do_aluno(db: sqlite3.Connection, aluno: sqlite3.Row) -> dict:
    def linhas(sql: str) -> list[dict]:
        return [dict(r) for r in db.execute(sql, (aluno["id"],))]

    return {
        "cadastro": {k: aluno[k] for k in aluno.keys() if k != "profissional_id"},
        "sessoes": linhas("SELECT * FROM sessoes WHERE aluno_id = ? ORDER BY data, hora_inicio"),
        "evolucoes": linhas("SELECT * FROM evolucoes WHERE aluno_id = ? ORDER BY data"),
        "avaliacoes": linhas(
            """SELECT a.id, a.data, a.observacoes, i.nome AS indicador, i.unidade, v.valor
               FROM avaliacoes a JOIN avaliacao_valores v ON v.avaliacao_id = a.id
               JOIN indicadores i ON i.id = v.indicador_id WHERE a.aluno_id = ? ORDER BY a.data"""),
        "metas": linhas("SELECT * FROM metas WHERE aluno_id = ?"),
        "lancamentos": linhas("SELECT * FROM lancamentos WHERE aluno_id = ?"),
        "mensagens": linhas("SELECT * FROM mensagens WHERE aluno_id = ?"),
    }


def arquivo_json(conteudo: dict, nome: str) -> Response:
    return Response(
        json.dumps(conteudo, ensure_ascii=False, indent=2), media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{nome}-{date.today()}.json"'},
    )


@router.get("/dados")
def exportar_tudo(prof: Prof, db: Db):
    """Todos os dados da conta em um arquivo (portabilidade)."""
    alunos = db.execute("SELECT * FROM alunos WHERE profissional_id = ?", (prof["id"],)).fetchall()
    return arquivo_json({
        "conta": {k: prof[k] for k in prof.keys() if k != "senha_hash"},
        "expediente": [dict(r) for r in db.execute("SELECT * FROM expediente WHERE profissional_id = ?", (prof["id"],))],
        "alunos": [dados_do_aluno(db, a) for a in alunos],
        "lancamentos": [dict(r) for r in db.execute("SELECT * FROM lancamentos WHERE profissional_id = ?", (prof["id"],))],
    }, "vitalis")


@router.post("/excluir", status_code=status.HTTP_204_NO_CONTENT)
def excluir_conta(dados: SenhaConfirmar, resposta: Response, prof: Prof, db: Db):
    """Apaga a conta e todos os dados dela. Não pode ser desfeito."""
    if not senha_confere(dados.senha, prof["senha_hash"]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "A senha não confere")
    db.execute("DELETE FROM profissionais WHERE id = ?", (prof["id"],))
    resposta.delete_cookie("vitalis_sessao", path="/")
