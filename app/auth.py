"""Senhas, sessões de login e identificação do profissional em cada requisição."""
import hashlib
import hmac
import os
import secrets
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response, status

from app.database import Db

COOKIE = "vitalis_sessao"
DIAS_LOGADO = 14
MAX_TENTATIVAS = 5
JANELA_BLOQUEIO = 15 * 60  # segundos

_tentativas: dict[str, list[float]] = {}


def _scrypt(senha: str, sal: bytes) -> bytes:
    return hashlib.scrypt(senha.encode(), salt=sal, n=2**15, r=8, p=1, maxmem=64 * 1024 * 1024)


def gerar_hash(senha: str) -> str:
    sal = secrets.token_bytes(16)
    return f"{sal.hex()}${_scrypt(senha, sal).hex()}"


def senha_confere(senha: str, guardado: str) -> bool:
    sal, esperado = guardado.split("$")
    return hmac.compare_digest(_scrypt(senha, bytes.fromhex(sal)).hex(), esperado)


# Comparado quando o e-mail não existe, para a resposta levar o mesmo tempo
_HASH_FICTICIO = gerar_hash(secrets.token_hex(8))


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def autenticar(db: sqlite3.Connection, email: str, senha: str) -> sqlite3.Row:
    chave = email.lower()
    agora = time.monotonic()
    recentes = [t for t in _tentativas.get(chave, []) if agora - t < JANELA_BLOQUEIO]
    if len(recentes) >= MAX_TENTATIVAS:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            "Muitas tentativas. Aguarde 15 minutos e tente de novo.")
    prof = db.execute("SELECT * FROM profissionais WHERE email = ?", (email,)).fetchone()
    if not senha_confere(senha, prof["senha_hash"] if prof else _HASH_FICTICIO) or prof is None:
        if len(_tentativas) > 10_000:
            _tentativas.clear()
        _tentativas[chave] = [*recentes, agora]
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha incorretos")
    _tentativas.pop(chave, None)
    return prof


def abrir_acesso(db: sqlite3.Connection, resposta: Response, profissional_id: int) -> None:
    token = secrets.token_urlsafe(32)
    agora = datetime.now(timezone.utc)
    db.execute("DELETE FROM acessos WHERE expira_em < ?", (agora.isoformat(),))
    db.execute("INSERT INTO acessos VALUES (?, ?, ?)",
               (_hash_token(token), profissional_id, (agora + timedelta(days=DIAS_LOGADO)).isoformat()))
    resposta.set_cookie(
        COOKIE, token, max_age=DIAS_LOGADO * 86400, path="/",
        httponly=True,         # o JavaScript da página não consegue ler
        samesite="strict",     # outros sites não conseguem usar a sessão
        secure=os.environ.get("COOKIE_SEGURO") == "1",  # ligue ao publicar com HTTPS
    )


def encerrar_acesso(db: sqlite3.Connection, requisicao: Request, resposta: Response) -> None:
    if token := requisicao.cookies.get(COOKIE):
        db.execute("DELETE FROM acessos WHERE token_hash = ?", (_hash_token(token),))
    resposta.delete_cookie(COOKIE, path="/")


def profissional_logado(requisicao: Request, db: Db) -> sqlite3.Row:
    token = requisicao.cookies.get(COOKIE)
    prof = token and db.execute(
        """SELECT p.* FROM acessos a JOIN profissionais p ON p.id = a.profissional_id
           WHERE a.token_hash = ? AND a.expira_em > ?""",
        (_hash_token(token), datetime.now(timezone.utc).isoformat()),
    ).fetchone()
    if not prof:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Entre na sua conta para continuar")
    return prof


Prof = Annotated[sqlite3.Row, Depends(profissional_logado)]
