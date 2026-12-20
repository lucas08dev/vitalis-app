"""
Previsões sobre o comportamento dos alunos.

São modelos estatísticos simples e explicáveis, porque um profissional autônomo tem
dezenas ou centenas de sessões, pouco para modelos complexos:

* Chance de falta: taxa do próprio aluno, puxada para a média geral quando há pouco
  histórico (suavização bayesiana), ajustada pelo dia da semana. A qualidade é medida
  refazendo as previsões do passado só com o que se sabia em cada data.
* Risco de abandono: sinais objetivos (queda de frequência, ausências, tempo parado).
  É um nível (baixo, médio, alto), não uma probabilidade.

Sem histórico suficiente, o resultado é "dados insuficientes".
"""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from app.analises.comum import DIAS, DIAS_PLURAL

MIN_GERAL = 20       # sessões com presença/falta para estimar a média geral
MIN_ALUNO = 5        # idem, por aluno
PESO_GERAL = 6       # quantas sessões "vale" a média geral na taxa do aluno
PESO_DIA = 25        # idem, para o ajuste por dia da semana

SEMANAS_RECENTES = 3
SEMANAS_BASE = 8


def _total(c: Counter) -> int:
    return c["falta"] + c["realizada"]


def _estimar(aluno: Counter, dia: Counter, geral: Counter) -> float:
    media = (geral["falta"] + 1) / (_total(geral) + 10)  # +1/+10: evita 0% absoluto
    p = (aluno["falta"] + PESO_GERAL * media) / (_total(aluno) + PESO_GERAL)
    p_dia = (dia["falta"] + PESO_DIA * media) / (_total(dia) + PESO_DIA)
    return min(0.95, max(0.01, p * p_dia / media))


def prever_faltas(sessoes: list[dict], hoje: date, dias: int = 14) -> dict:
    """`sessoes` em ordem cronológica."""
    geral, por_aluno, por_dia = Counter(), defaultdict(Counter), defaultdict(Counter)
    testes = []  # (previsto, média conhecida na data, faltou)
    do_dia: list[dict] = []

    def aprender():
        for s in do_dia:
            for c in (geral, por_aluno[s["aluno_id"]], por_dia[date.fromisoformat(s["data"]).weekday()]):
                c[s["status"]] += 1
        do_dia.clear()

    for s in sessoes:
        if s["status"] not in ("realizada", "falta") or s["data"] > hoje.isoformat():
            continue
        if do_dia and do_dia[0]["data"] != s["data"]:
            aprender()
        # Previsão retroativa: usa apenas dias anteriores
        if _total(geral) >= MIN_GERAL and _total(por_aluno[s["aluno_id"]]) >= MIN_ALUNO:
            dia = por_dia[date.fromisoformat(s["data"]).weekday()]
            testes.append((_estimar(por_aluno[s["aluno_id"]], dia, geral), geral["falta"] / _total(geral),
                           s["status"] == "falta"))
        do_dia.append(s)
    aprender()

    n_geral = _total(geral)
    media = geral["falta"] / n_geral if n_geral else None
    qualidade = None
    if len(testes) >= 30:
        erro = sum((p - y) ** 2 for p, _, y in testes)
        erro_base = sum((b - y) ** 2 for _, b, y in testes)
        ganho = (1 - erro / erro_base) * 100 if erro_base else 0.0
        qualidade = {"testadas": len(testes), "ganho_pct": round(ganho, 1), "melhor_que_media": ganho > 1}

    limite = (hoje + timedelta(days=dias)).isoformat()
    agora = datetime.now().strftime("%H:%M") if hoje == date.today() else "00:00"
    previstas, sem_dados = [], 0
    for s in sessoes:
        if s["status"] != "agendada" or not (hoje.isoformat(), agora) <= (s["data"], s["hora_inicio"]) <= (limite, "99"):
            continue
        c = por_aluno[s["aluno_id"]]
        n = _total(c)
        if n_geral < MIN_GERAL or n < MIN_ALUNO:
            sem_dados += 1
            continue
        semana = date.fromisoformat(s["data"]).weekday()
        d = por_dia[semana]
        p = _estimar(c, d, geral)
        motivos = [f"Faltou a {c['falta']} de {n} sessões registradas"]
        if _total(d) >= 10 and media and d["falta"] / _total(d) >= 1.3 * media:
            motivos.append(f"{'Os' if semana >= 5 else 'As'} {DIAS_PLURAL[semana]} têm mais faltas que a média")
        previstas.append({
            "sessao_id": s["id"], "aluno_id": s["aluno_id"], "aluno_nome": s["aluno_nome"], "data": s["data"],
            "hora_inicio": s["hora_inicio"], "probabilidade": round(p * 100),
            "nivel": "alto" if p >= 0.35 else "médio" if p >= 0.2 else "baixo",
            "confianca": "alta" if n >= 25 else "média" if n >= 12 else "baixa", "motivos": motivos,
        })
    previstas.sort(key=lambda x: (-x["probabilidade"], x["data"], x["hora_inicio"]))
    return {
        "disponivel": n_geral >= MIN_GERAL, "sessoes_registradas": n_geral, "minimo": MIN_GERAL,
        "media_geral": round(media * 100, 1) if media is not None else None,
        "sessoes": previstas, "sem_dados": sem_dados, "qualidade": qualidade,
    }


def _n(v: float) -> str:
    return f"{v:.1f}".replace(".", ",")


def avaliar_risco(aluno: dict, sessoes: list[dict], hoje: date) -> dict:
    """Compara as últimas 3 semanas com as 8 anteriores. `sessoes` são só as deste aluno."""
    ini_rec = hoje - timedelta(days=7 * SEMANAS_RECENTES - 1)
    ini_base = ini_rec - timedelta(days=7 * SEMANAS_BASE)
    passadas = [s for s in sessoes if s["data"] <= hoje.isoformat()]
    realizadas = [s for s in passadas if s["status"] == "realizada"]
    recentes = [s for s in passadas if s["data"] >= ini_rec.isoformat()]
    feitas_rec = sum(s["status"] == "realizada" for s in recentes)
    feitas_base = sum(ini_base.isoformat() <= s["data"] < ini_rec.isoformat() for s in realizadas)
    sem_registro = sum(s["status"] == "agendada" and s["data"] < hoje.isoformat() for s in recentes)

    r = {"aluno_id": aluno["id"], "aluno_nome": aluno["nome"], "nivel": None, "confianca": None, "queda_pct": None,
         "ultima_sessao": realizadas[-1]["data"] if realizadas else None, "sinais": [], "acoes": [],
         "frequencia_recente": None, "frequencia_anterior": None}

    # Semanas de histórico antes da janela recente (quem entrou há pouco tem janela menor)
    primeira = date.fromisoformat(passadas[0]["data"]) if passadas else hoje
    semanas = min(SEMANAS_BASE, (ini_rec - primeira).days / 7)
    if semanas < 3 or feitas_base < 4:
        return r

    freq_base, freq_rec = feitas_base / semanas, feitas_rec / SEMANAS_RECENTES
    queda = (freq_base - freq_rec) / freq_base * 100
    r |= {"frequencia_recente": round(freq_rec, 1), "frequencia_anterior": round(freq_base, 1), "queda_pct": round(queda)}

    pontos = 0
    if queda >= 30:
        pontos += 3 if queda >= 60 else 2
        r["sinais"].append(f"Frequência caiu {queda:.0f}%: de {_n(freq_base)} para {_n(freq_rec)} "
                           "sessões por semana nas últimas 3 semanas")
    perdidas = sum(s["status"] in ("falta", "cancelada") for s in recentes)
    if perdidas >= 2 and perdidas / len(recentes) >= 0.4:
        pontos += 2
        r["sinais"].append(f"{perdidas} faltas ou cancelamentos em {len(recentes)} sessões recentes")
    parado = (hoje - date.fromisoformat(r["ultima_sessao"])).days
    intervalo = 7 / freq_base
    if parado > max(10, 2.5 * intervalo):
        pontos += 2
        r["sinais"].append(f"{parado} dias sem sessão realizada; antes, vinha a cada {_n(intervalo)} dias")
    futura = any(s["status"] == "agendada" and s["data"] >= hoje.isoformat() for s in sessoes)
    if not futura and pontos:
        pontos += 1
        r["sinais"].append("Nenhuma sessão futura agendada")

    r["nivel"] = "alto" if pontos >= 5 else "médio" if pontos >= 3 else "baixo"
    r["confianca"] = "alta" if feitas_base >= 12 and semanas >= 7 else "média" if feitas_base >= 7 else "baixa"
    if sem_registro:
        r["confianca"] = "baixa"
        r["sinais"].append("1 sessão recente sem presença ou falta registrada pode distorcer o resultado"
                           if sem_registro == 1 else
                           f"{sem_registro} sessões recentes sem presença ou falta registrada podem distorcer o resultado")
    if r["nivel"] != "baixo":
        if sem_registro:
            r["acoes"].append("Registre as sessões pendentes antes de concluir")
        r["acoes"].append("Entre em contato e pergunte como a pessoa está")
        if perdidas >= 2:
            r["acoes"].append("Ofereça outro dia ou horário")
        if not futura:
            r["acoes"].append("Proponha a data da próxima sessão")
    return r


def padroes_cancelamento(sessoes: list[dict], hoje: date) -> list[dict]:
    """Alunos e dias da semana que cancelam bem mais que a média, nos últimos 180 dias."""
    inicio = (hoje - timedelta(days=180)).isoformat()
    passadas = [s for s in sessoes if inicio <= s["data"] <= hoje.isoformat()]
    if len(passadas) < MIN_GERAL:
        return []
    media = sum(s["status"] == "cancelada" for s in passadas) / len(passadas)
    grupos: dict[tuple, list] = defaultdict(list)
    for s in passadas:
        dia = date.fromisoformat(s["data"]).weekday()
        grupos["aluno", s["aluno_id"], s["aluno_nome"]].append(s)
        grupos["dia", dia, DIAS[dia]].append(s)
    saida = []
    for (tipo, ident, nome), lista in grupos.items():
        canc = sum(s["status"] == "cancelada" for s in lista)
        taxa = canc / len(lista)
        if len(lista) >= (5 if tipo == "aluno" else 10) and canc >= 3 and taxa >= max(0.2, 1.5 * media):
            saida.append({"tipo": tipo, "aluno_id": ident if tipo == "aluno" else None, "nome": nome,
                          "canceladas": canc, "total": len(lista), "taxa": round(taxa * 100),
                          "media": round(media * 100)})
    return sorted(saida, key=lambda p: -p["taxa"])


def analisar(alunos: list[dict], sessoes: list[dict], hoje: date | None = None) -> dict:
    hoje = hoje or date.today()
    por_aluno = defaultdict(list)
    for s in sessoes:
        por_aluno[s["aluno_id"]].append(s)
    ordem = {"alto": 0, "médio": 1, "baixo": 2, None: 3}
    riscos = [avaliar_risco(a, por_aluno[a["id"]], hoje) for a in alunos if a["ativo"]]
    riscos.sort(key=lambda r: (ordem[r["nivel"]], -(r["queda_pct"] or 0), r["aluno_nome"]))
    return {"riscos": riscos, "faltas": prever_faltas(sessoes, hoje), "cancelamentos": padroes_cancelamento(sessoes, hoje)}
