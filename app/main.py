"""Ponto de entrada da API: Controle de Agenda e Sessões (Saúde/Fitness)."""
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import inicializar_banco
from app import mensagens
from app.routers import (
    agenda, alunos, conta, faq, financeiro, inteligencia, progresso, sessoes,
)
from app.routers import mensagens as rotas_mensagens


@asynccontextmanager
async def lifespan(_: FastAPI):
    inicializar_banco()
    parar = mensagens.iniciar_rotina() if mensagens.smtp_configurado() else None
    yield
    if parar:
        parar.set()


app = FastAPI(
    title="Vitalis",
    description="Agenda, evolução, financeiro e inteligência para profissionais de saúde e fitness. "
                "Crie uma conta em POST /conta; os demais endpoints exigem login.",
    version="2.0.0",
    lifespan=lifespan,
)

for rotas in (conta, alunos, progresso, sessoes, agenda, financeiro, inteligencia, rotas_mensagens, faq):
    app.include_router(rotas.router)


@app.get("/", tags=["Status"])
def raiz():
    return {"status": "ok", "documentacao": "/docs"}
