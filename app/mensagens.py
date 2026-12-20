"""
Mensagens aos clientes: textos, envio por e-mail e rotina de lembretes automáticos.

O envio automático só funciona com um servidor de e-mail (variáveis SMTP_*) e com a
opção ligada pelo profissional. Pelo WhatsApp, o sistema apenas prepara a conversa:
quem envia é o profissional, no próprio aplicativo.
"""
import logging
import os
import smtplib
import sqlite3
import ssl
import threading
from datetime import date, datetime, timedelta
from email.message import EmailMessage

from app.analises.comum import DIAS, reais
from app.database import conectar

log = logging.getLogger("uvicorn.error")
INTERVALO = 300  # segundos entre verificações
ESPERA_CANCELAMENTO = 10  # minutos, para dar tempo de desfazer um clique errado


def smtp_configurado() -> bool:
    return bool(os.environ.get("SMTP_HOST") and os.environ.get("SMTP_REMETENTE"))


def enviar_email(para: str, assunto: str, texto: str, remetente_nome: str, responder_para: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = assunto
    msg["From"] = os.environ["SMTP_REMETENTE"]
    msg["To"] = para
    msg["Reply-To"] = responder_para
    msg.set_content(f"{texto}\n\n{remetente_nome}")
    with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.environ.get("SMTP_PORTA", "587")), timeout=20) as s:
        s.starttls(context=ssl.create_default_context())
        if os.environ.get("SMTP_USUARIO"):
            s.login(os.environ["SMTP_USUARIO"], os.environ.get("SMTP_SENHA", ""))
        s.send_message(msg)


def quando(sessao) -> str:
    d = date.fromisoformat(sessao["data"])
    return f"{DIAS[d.weekday()]}, {d:%d/%m}, às {sessao['hora_inicio']}"


def texto_padrao(tipo: str, aluno, sessao=None, valor: float = 0) -> str:
    """Sem informações de saúde: a mensagem pode ser lida por outras pessoas."""
    nome = aluno["nome"].split()[0]
    if tipo == "lembrete" and sessao:
        return f"Olá, {nome}! Lembrando do nosso horário na {quando(sessao)}. Se precisar remarcar, me avise por aqui."\
            .replace("na sábado", "no sábado").replace("na domingo", "no domingo")
    if tipo == "cancelamento" and sessao:
        return f"Olá, {nome}! Nosso horário de {quando(sessao)} foi cancelado. Quer marcar outro dia?"
    if tipo == "cobranca":
        detalhe = f" de {reais(valor)}" if valor else ""
        return f"Olá, {nome}! Passando para lembrar do pagamento{detalhe} em aberto. Se já pagou, me envie o comprovante."
    return f"Olá, {nome}! Senti sua falta nos últimos dias. Está tudo bem? Se quiser, encontramos um horário melhor para você."


ASSUNTOS = {
    "lembrete": "Lembrete do seu horário", "cancelamento": "Horário cancelado",
    "retencao": "Como você está?", "cobranca": "Pagamento em aberto",
}


def chave_sessao(tipo: str, sessao) -> str:
    """Muda quando a sessão é reagendada, para o novo horário ganhar um novo lembrete."""
    return f"{tipo}:{sessao['id']}:{sessao['data']}T{sessao['hora_inicio']}"


def a_enviar(db: sqlite3.Connection, prof: sqlite3.Row, agora: datetime | None = None) -> list[dict]:
    """Lembretes das próximas horas e avisos de cancelamento recentes que ainda não foram enviados."""
    agora = agora or datetime.now()
    limite = agora + timedelta(hours=prof["lembrete_horas"])
    linhas = db.execute(
        """SELECT s.*, a.nome, a.email, a.telefone, a.aceita_mensagens FROM sessoes s JOIN alunos a ON a.id = s.aluno_id
           WHERE a.profissional_id = ? AND a.ativo = 1 AND s.data || 'T' || s.hora_inicio > ?
             AND ((s.status = 'agendada' AND s.data || 'T' || s.hora_inicio <= ?)
               OR (s.status = 'cancelada' AND s.status_em >= ?))
           ORDER BY s.data, s.hora_inicio""",
        (prof["id"], agora.strftime("%Y-%m-%dT%H:%M"), limite.strftime("%Y-%m-%dT%H:%M"),
         (agora - timedelta(hours=48)).strftime("%Y-%m-%d %H:%M:%S"))).fetchall()
    tratadas = {r["chave"] for r in db.execute(
        "SELECT chave FROM mensagens WHERE profissional_id = ? AND chave IS NOT NULL AND status <> 'falhou'", (prof["id"],))}
    saida = []
    for s in linhas:
        tipo = "lembrete" if s["status"] == "agendada" else "cancelamento"
        if chave_sessao(tipo, s) in tratadas:
            continue
        saida.append({
            "tipo": tipo, "aluno_id": s["aluno_id"], "aluno_nome": s["nome"], "sessao_id": s["id"], "data": s["data"],
            "hora_inicio": s["hora_inicio"], "email": s["email"], "telefone": s["telefone"], "status_em": s["status_em"],
            "aceita_mensagens": bool(s["aceita_mensagens"]), "texto": texto_padrao(tipo, s, s),
        })
    return saida


def registrar_e_enviar(db: sqlite3.Connection, prof, aluno, tipo: str, texto: str, sessao=None,
                       automatica: bool = False) -> int | None:
    """Grava antes de enviar: a chave única impede que o mesmo aviso saia duas vezes."""
    chave = chave_sessao(tipo, sessao) if sessao else None
    if chave and not automatica:
        db.execute("UPDATE mensagens SET chave = NULL WHERE chave = ?", (chave,))
    try:
        mid = db.execute(
            """INSERT INTO mensagens (profissional_id, aluno_id, sessao_id, tipo, canal, texto, status, chave)
               VALUES (?, ?, ?, ?, 'email', ?, 'enviando', ?)""",
            (prof["id"], aluno["id"], sessao["id"] if sessao else None, tipo, texto, chave)).lastrowid
    except sqlite3.IntegrityError:
        return None
    db.commit()
    try:
        enviar_email(aluno["email"], ASSUNTOS[tipo], texto, prof["nome"], prof["email"])
        db.execute("UPDATE mensagens SET status = 'enviada' WHERE id = ?", (mid,))
    except Exception as e:  # rede, credencial, endereço recusado: fica registrado para o profissional ver
        log.warning("Falha ao enviar mensagem %s: %s", mid, type(e).__name__)
        db.execute("UPDATE mensagens SET status = 'falhou', erro = ? WHERE id = ?",
                   ("O servidor de e-mail recusou ou não respondeu", mid))
    db.commit()
    return mid


def processar_automaticas(db: sqlite3.Connection, agora: datetime | None = None) -> int:
    agora = agora or datetime.now()
    enviadas = 0
    for prof in db.execute("SELECT * FROM profissionais WHERE lembrete_auto = 1").fetchall():
        for m in a_enviar(db, prof, agora):
            if not m["aceita_mensagens"] or not m["email"]:
                continue
            corte = (agora - timedelta(minutes=ESPERA_CANCELAMENTO)).strftime("%Y-%m-%d %H:%M:%S")
            if m["tipo"] == "cancelamento" and m["status_em"] > corte:
                continue
            sessao = {"id": m["sessao_id"], "data": m["data"], "hora_inicio": m["hora_inicio"]}
            aluno = {"id": m["aluno_id"], "email": m["email"]}
            if registrar_e_enviar(db, prof, aluno, m["tipo"], m["texto"], sessao, automatica=True):
                enviadas += 1
    return enviadas


def iniciar_rotina() -> threading.Event:
    """Verifica os lembretes em segundo plano enquanto a API estiver ligada."""
    parar = threading.Event()

    def rodar():
        while not parar.wait(INTERVALO):
            try:
                db = conectar()
                try:
                    processar_automaticas(db)
                finally:
                    db.close()
            except Exception:
                log.exception("Erro na rotina de lembretes")

    threading.Thread(target=rodar, daemon=True, name="lembretes").start()
    return parar
