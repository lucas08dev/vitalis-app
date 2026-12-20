"""Inteligência de negócio: demanda, ocupação, faltas e desempenho mensal."""
import sqlite3
from collections import Counter
from datetime import date, datetime, timedelta

from app.analises.comum import (
    DIAS, DIAS_PLURAL, inicio_mes, insight, mesmo_dia_mes_anterior, minutos, sessoes_do_profissional,
)


def _pct(parte: float, total: float) -> float | None:
    return round(parte / total * 100, 1) if total else None


def analisar(db: sqlite3.Connection, prof_id: int, dias: int, hoje: date | None = None) -> dict:
    hoje = hoje or date.today()
    todas = sessoes_do_profissional(db, prof_id)
    alunos = db.execute("SELECT id, nome, ativo FROM alunos WHERE profissional_id = ?", (prof_id,)).fetchall()
    expediente = {r["dia_semana"]: minutos(r["fim"]) - minutos(r["inicio"]) for r in db.execute(
        "SELECT * FROM expediente WHERE profissional_id = ?", (prof_id,))}

    # O período não começa antes da primeira sessão, para não diluir a ocupação com semanas sem uso
    inicio = hoje - timedelta(days=dias - 1)
    if todas:
        inicio = max(inicio, min(date.fromisoformat(todas[0]["data"]), hoje))
    sessoes = [s | {"dia": date.fromisoformat(s["data"]).weekday()} for s in todas
               if inicio.isoformat() <= s["data"] <= hoje.isoformat()]
    ativas = [s for s in sessoes if s["status"] != "cancelada"]
    status = Counter(s["status"] for s in sessoes)

    # ---------- Por dia da semana ----------
    ocorrencias = Counter((inicio + timedelta(days=i)).weekday() for i in range((hoje - inicio).days + 1)) if todas else Counter()
    por_dia = []
    uso_total = oferta_total = 0
    for d in range(7):
        do_dia = [s for s in sessoes if s["dia"] == d]
        c = Counter(s["status"] for s in do_dia)
        oferta = expediente.get(d, 0) * ocorrencias[d]
        uso = sum(minutos(s["hora_fim"]) - minutos(s["hora_inicio"]) for s in do_dia if s["status"] != "cancelada")
        if oferta:
            uso_total += uso
            oferta_total += oferta
        por_dia.append({
            "dia_semana": d, "nome": DIAS[d], "atende": d in expediente, "vezes": ocorrencias[d],
            "sessoes": len(do_dia) - c["cancelada"], "faltas": c["falta"], "canceladas": c["cancelada"],
            "taxa_falta": _pct(c["falta"], c["falta"] + c["realizada"]),
            "ocupacao": min(100.0, _pct(uso, oferta)) if oferta else None,
        })

    horas = Counter((s["dia"], int(s["hora_inicio"][:2])) for s in ativas)
    por_hora = Counter(int(s["hora_inicio"][:2]) for s in ativas)

    # ---------- Alunos ----------
    limite = (hoje - timedelta(days=30)).isoformat()
    vistos = {s["aluno_id"] for s in todas if s["status"] == "realizada" and s["data"] >= limite}
    futuros = {s["aluno_id"] for s in todas if s["status"] == "agendada" and s["data"] >= hoje.isoformat()}
    parados = [{"id": a["id"], "nome": a["nome"]} for a in alunos
               if a["ativo"] and a["id"] not in vistos and a["id"] not in futuros]

    # ---------- Desempenho mensal ----------
    recebido = {r["mes"]: r["total"] / 100 for r in db.execute(
        """SELECT substr(pago_em, 1, 7) AS mes, SUM(valor_centavos) AS total FROM lancamentos
           WHERE profissional_id = ? AND tipo = 'receita' AND pago_em IS NOT NULL GROUP BY mes""", (prof_id,))}
    meses = []
    for i in range(-5, 1):
        mes = inicio_mes(hoje, i).isoformat()[:7]
        c = Counter(s["status"] for s in todas if s["data"][:7] == mes and s["data"] <= hoje.isoformat())
        meses.append({"mes": mes, "realizadas": c["realizada"], "faltas": c["falta"],
                      "canceladas": c["cancelada"], "recebido": recebido.get(mes, 0)})

    agora = datetime.now().strftime("%H:%M") if hoje == date.today() else "00:00"
    sem_registro = sum(s["status"] == "agendada" and (s["data"], s["hora_fim"]) <= (hoje.isoformat(), agora) for s in todas)
    r = {
        "periodo": {"inicio": inicio.isoformat(), "fim": hoje.isoformat()},
        "totais": {
            "sessoes": len(sessoes), "realizadas": status["realizada"], "faltas": status["falta"],
            "canceladas": status["cancelada"], "sem_registro": sem_registro,
            "ocupacao": min(100.0, _pct(uso_total, oferta_total)) if oferta_total else None,
            "taxa_falta": _pct(status["falta"], status["falta"] + status["realizada"]),
            "taxa_cancelamento": _pct(status["cancelada"], len(sessoes)),
        },
        "alunos": {"ativos": sum(a["ativo"] for a in alunos), "inativos": sum(not a["ativo"] for a in alunos),
                   "sem_atendimento": parados},
        "por_dia": por_dia,
        "mapa_horarios": [{"dia_semana": d, "hora": h, "sessoes": n} for (d, h), n in sorted(horas.items())],
        "por_hora": [{"hora": h, "sessoes": n} for h, n in sorted(por_hora.items())],
        "meses": meses,
    }
    r["insights"] = _insights(r, todas, hoje)
    return r


def _insights(r: dict, todas: list[dict], hoje: date) -> list[dict]:
    """Cada frase só aparece com uma quantidade mínima de dados, informada em `base`."""
    saida = []
    t = r["totais"]
    if n := t["sem_registro"]:
        saida.append(insight(
            "atencao", f"{n} {'sessão encerrada' if n == 1 else 'sessões encerradas'} sem registro",
            "Marque presença ou falta. Enquanto isso, elas ficam fora das taxas e das previsões.",
            "Sessões que já terminaram e seguem como agendadas", "/sessoes"))

    dias = [d for d in r["por_dia"] if d["ocupacao"] is not None and d["vezes"] >= 4]
    if len(dias) >= 2 and t["sessoes"] >= 20:
        alto, baixo = max(dias, key=lambda d: d["ocupacao"]), min(dias, key=lambda d: d["ocupacao"])
        if alto["ocupacao"] - baixo["ocupacao"] >= 20:
            fraco = DIAS_PLURAL[baixo["dia_semana"]]
            no = "nos" if baixo["dia_semana"] >= 5 else "nas"
            no_alto = "nos" if alto["dia_semana"] >= 5 else "nas"
            saida.append(insight(
                "oportunidade", f"Há espaço {no} {fraco}",
                f"A ocupação é de {alto['ocupacao']:.0f}% {no_alto} {DIAS_PLURAL[alto['dia_semana']]} e de "
                f"{baixo['ocupacao']:.0f}% {no} {fraco}. "
                "Ofereça esses horários a quem quer remarcar ou a novos alunos.",
                f"{baixo['vezes']} semanas de agenda, com o expediente atual", "/agenda"))

    ativas = sum(h["sessoes"] for h in r["por_hora"])
    if ativas >= 20:
        pico = max(r["por_hora"], key=lambda h: h["sessoes"])
        parte = pico["sessoes"] / ativas * 100
        if parte >= 15:
            saida.append(insight(
                "oportunidade", f"{pico['hora']}h é seu horário mais procurado",
                f"{parte:.0f}% das sessões começam nessa hora. Reserve-a para quem não tem outra opção e "
                "sugira horários vizinhos aos demais.", f"{ativas} sessões no período", "/agenda"))

    if t["taxa_falta"]:
        piores = [d for d in r["por_dia"] if d["sessoes"] >= 10 and d["faltas"] >= 3
                  and d["taxa_falta"] and d["taxa_falta"] >= 1.5 * t["taxa_falta"]]
        if piores:
            d = max(piores, key=lambda x: x["taxa_falta"])
            saida.append(insight(
                "atencao", f"Mais faltas {'nos' if d['dia_semana'] >= 5 else 'nas'} {DIAS_PLURAL[d['dia_semana']]}",
                f"A taxa de falta é de {d['taxa_falta']:.0f}%, contra {t['taxa_falta']:.0f}% no geral. "
                "Um lembrete na véspera pode ajudar.", f"{d['sessoes']} sessões nesse dia da semana", "/mensagens"))

    # Mês corrente comparado aos mesmos dias do mês anterior
    def realizadas(ini: date, fim: date) -> int:
        return sum(s["status"] == "realizada" and ini.isoformat() <= s["data"] <= fim.isoformat() for s in todas)

    atual = realizadas(inicio_mes(hoje), hoje)
    anterior = realizadas(inicio_mes(hoje, -1), mesmo_dia_mes_anterior(hoje))
    if anterior >= 8 and hoje.day >= 7:
        var = (atual - anterior) / anterior * 100
        if abs(var) >= 10:
            saida.append(insight(
                "positivo" if var > 0 else "atencao",
                f"Atendimentos {'subiram' if var > 0 else 'caíram'} {abs(var):.0f}%",
                f"Foram {atual} sessões realizadas neste mês, contra {anterior} nos mesmos dias do mês passado.",
                f"Dias 1 a {hoje.day} dos dois meses", "/sessoes"))

    n = len(r["alunos"]["sem_atendimento"])
    if n and len(todas) >= 10:
        saida.append(insight(
            "atencao", f"{n} {'aluno ativo' if n == 1 else 'alunos ativos'} sem atendimento",
            "Sem sessão realizada nos últimos 30 dias e sem nada agendado. Vale um contato ou a revisão do cadastro.",
            "Alunos com cadastro ativo", "/inteligencia?aba=previsoes"))
    return saida
