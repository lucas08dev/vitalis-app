"""Testes da ajuda do dashboard e da qualidade do modelo de dúvidas."""
import json
from pathlib import Path


from app.faq.modelo import dados_treino, normalizar

AVALIACAO = json.loads(Path(__file__).with_name("faq_avaliacao.json").read_text(encoding="utf-8"))


def test_listar_faq(client):
    itens = client.get("/faq").json()
    assert len({i["id"] for i in itens}) == len(itens) >= 20
    assert all(i["pergunta"] and i["resposta"] for i in itens)
    assert "exemplos" not in itens[0]


def test_pergunta_vazia(client):
    assert client.post("/faq/perguntar", json={"pergunta": "   "}).status_code == 422


def test_frases_de_avaliacao_nao_estao_no_treino():
    treino = {normalizar(t) for t in dados_treino()[0]}
    assert not [c["frase"] for c in AVALIACAO if normalizar(c["frase"]) in treino]


def test_qualidade_do_modelo(client):
    """Mede o modelo com frases que ele nunca viu."""
    certas = erradas = recusadas = 0
    for caso in AVALIACAO:
        r = client.post("/faq/perguntar", json={"pergunta": caso["frase"]}).json()
        obtido = r["item"]["id"] if r["respondida"] else None
        if caso["esperado"] is None:
            recusadas += obtido is None
        elif obtido == caso["esperado"]:
            certas += 1
        elif obtido:
            erradas += 1
    duvidas = sum(c["esperado"] is not None for c in AVALIACAO)
    fora = len(AVALIACAO) - duvidas
    assert certas / duvidas >= 0.8
    assert erradas / duvidas <= 0.06
    assert recusadas / fora >= 0.9
