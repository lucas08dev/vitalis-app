"""Lembretes, avisos e comunicação com os clientes."""
from fastapi import APIRouter, HTTPException, status

from app import mensagens as servico
from app.auth import Prof
from app.database import Db
from app.routers.alunos import buscar_aluno
from app.routers.sessoes import buscar_sessao
from app.schemas import MensagemCriar

router = APIRouter(prefix="/mensagens", tags=["Mensagens"])


@router.get("")
def historico(prof: Prof, db: Db):
    return [dict(r) for r in db.execute(
        """SELECT m.id, m.aluno_id, a.nome AS aluno_nome, m.sessao_id, m.tipo, m.canal, m.texto, m.status, m.erro,
                  m.criado_em
           FROM mensagens m JOIN alunos a ON a.id = m.aluno_id
           WHERE m.profissional_id = ? ORDER BY m.id DESC LIMIT 200""", (prof["id"],))]


@router.get("/pendentes")
def pendentes(prof: Prof, db: Db):
    """Lembretes das próximas horas e cancelamentos recentes ainda sem aviso."""
    return servico.a_enviar(db, prof)


@router.get("/rascunho")
def rascunho(tipo: str, aluno_id: int, prof: Prof, db: Db):
    """Texto inicial para uma mensagem de retenção ou cobrança; o profissional edita antes de enviar."""
    if tipo not in ("retencao", "cobranca"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tipo de mensagem inválido")
    aluno = buscar_aluno(db, prof["id"], aluno_id)
    vencido = db.execute(
        """SELECT COALESCE(SUM(valor_centavos), 0) FROM lancamentos WHERE profissional_id = ? AND aluno_id = ?
           AND tipo = 'receita' AND pago_em IS NULL AND vencimento < date('now', 'localtime')""",
        (prof["id"], aluno_id)).fetchone()[0] / 100
    return {"tipo": tipo, "aluno_id": aluno_id, "aluno_nome": aluno["nome"], "email": aluno["email"],
            "telefone": aluno["telefone"], "aceita_mensagens": bool(aluno["aceita_mensagens"]),
            "texto": servico.texto_padrao(tipo, aluno, valor=vencido)}


@router.post("", status_code=status.HTTP_201_CREATED)
def enviar(dados: MensagemCriar, prof: Prof, db: Db):
    """
    E-mail: envia agora. WhatsApp: registra que a conversa foi aberta; o envio é feito
    pelo profissional no aplicativo, e o sistema não tem como confirmar a entrega.
    """
    aluno = buscar_aluno(db, prof["id"], dados.aluno_id)
    sessao = buscar_sessao(db, prof["id"], dados.sessao_id) if dados.sessao_id else None
    if sessao and sessao["aluno_id"] != aluno["id"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sessão não pertence a este aluno")
    if not aluno["aceita_mensagens"]:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Este aluno optou por não receber mensagens")
    if dados.canal == "email":
        if not servico.smtp_configurado():
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "O envio por e-mail ainda não foi configurado no servidor")
        if not aluno["email"]:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Este aluno não tem e-mail cadastrado")
        mid = servico.registrar_e_enviar(db, prof, aluno, dados.tipo, dados.texto, sessao)
    else:
        if not aluno["telefone"]:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Este aluno não tem telefone cadastrado")
        chave = servico.chave_sessao(dados.tipo, sessao) if sessao else None
        db.execute("UPDATE mensagens SET chave = NULL WHERE chave = ?", (chave,))
        mid = db.execute(
            """INSERT INTO mensagens (profissional_id, aluno_id, sessao_id, tipo, canal, texto, status, chave)
               VALUES (?, ?, ?, ?, 'whatsapp', ?, 'aberta', ?)""",
            (prof["id"], aluno["id"], dados.sessao_id, dados.tipo, dados.texto, chave)).lastrowid
    return dict(db.execute("SELECT id, status, erro FROM mensagens WHERE id = ?", (mid,)).fetchone())
