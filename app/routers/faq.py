"""Ajuda do dashboard: perguntas frequentes e modelo de dúvidas."""
from fastapi import APIRouter
from pydantic import BaseModel, Field, field_validator

from app.auth import Prof
from app.faq import modelo

router = APIRouter(prefix="/faq", tags=["Ajuda"])


class ItemFaq(BaseModel):
    id: str
    categoria: str
    pergunta: str
    resposta: str
    rota: str | None = None  # tela do front-end relacionada à resposta
    rota_rotulo: str | None = None


class Pergunta(BaseModel):
    pergunta: str = Field(min_length=2, max_length=300)

    @field_validator("pergunta")
    @classmethod
    def sem_espacos_sobrando(cls, v: str) -> str:
        if len(v.strip()) < 2:
            raise ValueError("escreva sua dúvida")
        return v.strip()


class Resposta(BaseModel):
    respondida: bool
    confianca: float
    item: ItemFaq | None = None
    sugestoes: list[ItemFaq]


@router.get("", response_model=list[ItemFaq])
def listar_faq(_: Prof):
    return modelo.carregar_base()["itens"]


@router.post("/perguntar", response_model=Resposta)
def perguntar(dados: Pergunta, _: Prof):
    """Encontra a resposta do FAQ que melhor atende à pergunta escrita livremente."""
    return modelo.perguntar(dados.pergunta)
