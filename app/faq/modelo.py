"""Modelo de dúvidas do dashboard.

É um classificador de texto treinado em `base.json`: cada pergunta do FAQ é uma
classe, e as frases de exemplo são os dados de treino. Ele só escolhe uma das
respostas escritas na base; não inventa texto. Sem confiança suficiente, ou
quando o assunto é outro, avisa que não sabe.

Para ensinar algo novo, edite `base.json` e reinicie a API. Para avaliar:
    python -m app.faq.modelo
"""
import json
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

BASE_PATH = Path(__file__).with_name("base.json")
FORA = "__fora_do_escopo__"
# Escolhido pela validação cruzada (`avaliar_treino`): é melhor sugerir opções do que errar.
CONFIANCA_MINIMA = 0.40

ABREVIACOES = {
    "pq": "por que", "oq": "o que", "vc": "voce", "vcs": "voces", "pra": "para",
    "pro": "para o", "ta": "esta", "to": "estou", "qto": "quanto", "qtos": "quantos",
    "qtas": "quantas", "hj": "hoje", "n": "nao", "q": "que",
}

# Palavras que significam a mesma coisa no Vitalis viram uma só
SINONIMOS = {
    "paciente": "aluno", "pacientes": "alunos", "cliente": "aluno", "clientes": "alunos", "aluna": "aluno",
    "alunas": "alunos", "atendimento": "sessao", "atendimentos": "sessoes", "consulta": "sessao",
    "consultas": "sessoes", "dashboard": "painel", "porcentagem": "percentual", "flecha": "seta",
    "setinha": "seta", "tracinho": "traco", "pesquisar": "buscar", "procurar": "buscar",
}


def normalizar(texto: str) -> str:
    """Minúsculas, sem acentos nem pontuação e com abreviações comuns expandidas."""
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    t = re.sub(r"\bp\.\s?p\b\.?", "pp", t)
    t = " ".join(ABREVIACOES.get(p, p) for p in re.findall(r"[a-z0-9]+", t))
    return " ".join(SINONIMOS.get(p, p) for p in t.split())


@lru_cache(maxsize=1)
def carregar_base() -> dict:
    return json.loads(BASE_PATH.read_text(encoding="utf-8"))


def dados_treino() -> tuple[list[str], list[str]]:
    base = carregar_base()
    pares = [(f, i["id"]) for i in base["itens"] for f in [i["pergunta"], *i["exemplos"]]]
    pares += [(f, FORA) for f in base["fora_do_escopo"]]
    return [p[0] for p in pares], [p[1] for p in pares]


def criar_pipeline():
    # Importado aqui para não atrasar a inicialização da API
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline, make_union

    return make_pipeline(
        make_union(
            TfidfVectorizer(preprocessor=normalizar, ngram_range=(1, 2), sublinear_tf=True),
            # Pedaços de palavras toleram erros de digitação e variações
            TfidfVectorizer(preprocessor=normalizar, analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True),
        ),
        LogisticRegression(C=30, class_weight="balanced", max_iter=2000),
    )


@lru_cache(maxsize=1)
def modelo_treinado():
    textos, classes = dados_treino()
    return criar_pipeline().fit(textos, classes)


def perguntar(pergunta: str) -> dict:
    """Retorna a resposta mais provável e outras dúvidas parecidas como sugestão."""
    modelo = modelo_treinado()
    probs = modelo.predict_proba([pergunta])[0]
    ordem = sorted(zip(modelo.classes_, map(float, probs)), key=lambda p: -p[1])
    itens = {i["id"]: i for i in carregar_base()["itens"]}
    melhor, confianca = ordem[0]
    respondida = melhor != FORA and confianca >= CONFIANCA_MINIMA
    # Assunto claramente de fora não recebe sugestões sem relação com a pergunta
    de_fora = melhor == FORA and confianca >= 0.4
    sugestoes = [] if de_fora else [itens[c] for c, p in ordem if c not in (FORA, melhor if respondida else None) and p >= 0.06]
    return {
        "respondida": respondida,
        "confianca": round(confianca, 3),
        "item": itens[melhor] if respondida else None,
        "sugestoes": sugestoes[: 2 if respondida else 3],
    }


def avaliar_treino():
    """Validação cruzada: acerto e erro para cada limite de confiança."""
    from sklearn.model_selection import StratifiedKFold, cross_val_predict

    textos, classes = dados_treino()
    cv = StratifiedKFold(5, shuffle=True, random_state=0)
    probs = cross_val_predict(criar_pipeline(), textos, classes, cv=cv, method="predict_proba")
    nomes = sorted(set(classes))
    print("limite  certas  erradas  não respondidas (dúvidas do dashboard) | fora do escopo recusadas")
    for limite in (0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5):
        certas = erradas = total = recusadas = fora = 0
        for linha, real in zip(probs, classes):
            k = linha.argmax()
            previsto = nomes[k] if linha[k] >= limite else FORA
            if real == FORA:
                fora += 1
                recusadas += previsto == FORA
            else:
                total += 1
                certas += previsto == real
                erradas += previsto not in (real, FORA)
        print(f"{limite:.2f}    {certas/total:5.0%}   {erradas/total:5.0%}    {(total-certas-erradas)/total:5.0%} | {recusadas/fora:5.0%}")


if __name__ == "__main__":
    avaliar_treino()
