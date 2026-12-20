"""Indicadores financeiros em regime de caixa: conta o que foi pago, na data do pagamento."""
import sqlite3
from collections import defaultdict
from datetime import date, timedelta

from app.analises.comum import (
    fim_mes, inicio_mes, insight, mesmo_dia_mes_anterior, minutos, reais, variacao_pct,
)


def _soma(linhas: list[dict], tipo: str, ini: date, fim: date) -> float:
    return sum(l["valor"] for l in linhas
               if l["tipo"] == tipo and l["pago_em"] and ini.isoformat() <= l["pago_em"] <= fim.isoformat())


def analisar(db: sqlite3.Connection, prof_id: int, mes: date, janela: int = 6, hoje: date | None = None) -> dict:
    hoje = hoje or date.today()
    h = hoje.isoformat()
    linhas = [dict(r) | {"valor": r["valor_centavos"] / 100} for r in db.execute(
        """SELECT l.*, a.nome AS aluno_nome, s.hora_inicio, s.hora_fim FROM lancamentos l
           LEFT JOIN alunos a ON a.id = l.aluno_id LEFT JOIN sessoes s ON s.id = l.sessao_id
           WHERE l.profissional_id = ?""", (prof_id,))]

    ini, fim = inicio_mes(mes), fim_mes(mes)
    em_curso = ini <= hoje <= fim
    # Mês em curso: compara com os mesmos dias do mês anterior, não com o mês cheio
    ate = hoje if em_curso else fim
    ant_ini = inicio_mes(mes, -1)
    ant_fim = mesmo_dia_mes_anterior(hoje) if em_curso else fim_mes(ant_ini)
    recebido, anterior = _soma(linhas, "receita", ini, ate), _soma(linhas, "receita", ant_ini, ant_fim)
    despesas = _soma(linhas, "despesa", ini, ate)

    abertas = [l for l in linhas if l["tipo"] == "receita" and not l["pago_em"]]
    vencidas = [l for l in abertas if l["vencimento"] < h]
    devedores: dict = defaultdict(lambda: {"total": 0.0, "quantidade": 0, "desde": "9999"})
    for l in vencidas:
        d = devedores[l["aluno_id"], l["aluno_nome"]]
        d["total"] += l["valor"]
        d["quantidade"] += 1
        d["desde"] = min(d["desde"], l["vencimento"])
    # Inadimplência: do que venceu nos últimos 90 dias, quanto segue sem pagar
    corte = (hoje - timedelta(days=90)).isoformat()
    venceu = sum(l["valor"] for l in linhas if l["tipo"] == "receita" and corte <= l["vencimento"] < h)
    vencido_90 = sum(l["valor"] for l in vencidas if l["vencimento"] >= corte)

    serie = []
    for i in range(-11, 1):
        m = inicio_mes(mes, i)
        serie.append({"mes": m.isoformat()[:7], "receitas": round(_soma(linhas, "receita", m, fim_mes(m)), 2),
                      "despesas": round(_soma(linhas, "despesa", m, fim_mes(m)), 2)})

    # ---------- Clientes e serviços na janela ----------
    ini_j = inicio_mes(mes, 1 - janela).isoformat()
    pagas = [l for l in linhas if l["tipo"] == "receita" and l["pago_em"] and ini_j <= l["pago_em"] <= fim.isoformat()]
    total_j = sum(l["valor"] for l in pagas)
    clientes: dict = defaultdict(float)
    servicos: dict = {}
    for l in pagas:
        clientes[l["aluno_id"], l["aluno_nome"] or "Sem aluno vinculado"] += l["valor"]
        s = servicos.setdefault(l["categoria"].strip().lower(), {
            "servico": l["categoria"], "total": 0.0, "quantidade": 0, "valor_com_hora": 0.0, "horas": 0.0})
        s["total"] += l["valor"]
        s["quantidade"] += 1
        if l["hora_inicio"]:
            s["valor_com_hora"] += l["valor"]
            s["horas"] += (minutos(l["hora_fim"]) - minutos(l["hora_inicio"])) / 60
    por_servico = sorted((
        {"servico": s["servico"], "total": round(s["total"], 2), "quantidade": s["quantidade"],
         "media": round(s["total"] / s["quantidade"], 2),
         # só com cobranças vinculadas a sessões, que têm duração conhecida
         "por_hora": round(s["valor_com_hora"] / s["horas"], 2) if s["horas"] else None}
        for s in servicos.values()), key=lambda s: -s["total"])

    r = {
        "mes": ini.isoformat()[:7], "em_curso": em_curso,
        "comparado_com": {"inicio": ant_ini.isoformat(), "fim": ant_fim.isoformat()},
        "recebido": round(recebido, 2), "recebido_anterior": round(anterior, 2),
        "variacao_pct": variacao_pct(recebido, anterior),
        "despesas": round(despesas, 2),
        "despesas_anterior": round(_soma(linhas, "despesa", ant_ini, ant_fim), 2),
        "resultado": round(recebido - despesas, 2),
        "margem_pct": round((recebido - despesas) / recebido * 100, 1) if recebido else None,
        "pendente": round(sum(l["valor"] for l in abertas), 2),
        "vencido": round(sum(l["valor"] for l in vencidas), 2),
        "inadimplencia_pct": round(vencido_90 / venceu * 100, 1) if venceu else None,
        "devedores": sorted(({"aluno_id": k[0], "aluno_nome": k[1] or "Sem aluno vinculado", **v,
                              "total": round(v["total"], 2)} for k, v in devedores.items()), key=lambda d: -d["total"]),
        "serie": serie, "janela_meses": janela,
        "por_cliente": [{"aluno_id": k[0], "aluno_nome": k[1], "total": round(v, 2),
                         "participacao": round(v / total_j * 100, 1)}
                        for k, v in sorted(clientes.items(), key=lambda kv: -kv[1])],
        "por_servico": por_servico,
        "projecao": projetar(linhas, hoje),
    }
    r["insights"] = _insights(r)
    return r


def projetar(linhas: list[dict], hoje: date) -> dict:
    """Média dos últimos meses fechados, com a faixa entre o pior e o melhor deles."""
    pagas = [l for l in linhas if l["tipo"] == "receita" and l["pago_em"]]
    fechados = []
    if pagas:
        # Se o uso começou depois do dia 5, o primeiro mês está incompleto e não conta
        primeiro = date.fromisoformat(min(l["pago_em"] for l in pagas))
        m = inicio_mes(primeiro) if primeiro.day <= 5 else inicio_mes(primeiro, 1)
        while m < inicio_mes(hoje):
            fechados.append(_soma(pagas, "receita", m, fim_mes(m)))
            m = inicio_mes(m, 1)
    usados = fechados[-6:]
    if len(usados) < 3:
        return {"disponivel": False, "meses_fechados": len(usados), "minimo": 3, "meses": [], "premissas": []}
    meses = []
    for i in (1, 2, 3):
        m = inicio_mes(hoje, i)
        lancado = sum(l["valor"] for l in linhas if l["tipo"] == "receita" and not l["pago_em"]
                      and m.isoformat() <= l["vencimento"] <= fim_mes(m).isoformat())
        meses.append({"mes": m.isoformat()[:7], "estimado": round(sum(usados) / len(usados), 2),
                      "minimo": round(min(usados), 2), "maximo": round(max(usados), 2), "ja_lancado": round(lancado, 2)})
    return {"disponivel": True, "meses_fechados": len(usados), "minimo": 3, "meses": meses, "premissas": [
        f"Média do que foi recebido nos últimos {len(usados)} meses completos; o mês atual não entra.",
        "A faixa vai do pior ao melhor desses meses.",
        "Supõe o mesmo ritmo de alunos e preços. Não considera férias, reajustes nem sazonalidade.",
    ]}


def _insights(r: dict) -> list[dict]:
    saida = []
    v = r["variacao_pct"]
    if v is not None and abs(v) >= 5:
        base = "mesmos dias dos dois meses" if r["em_curso"] else "meses completos"
        saida.append(insight(
            "positivo" if v > 0 else "atencao", f"Faturamento {'subiu' if v > 0 else 'caiu'} {abs(v):.0f}%",
            f"Você recebeu {reais(r['recebido'])}, contra {reais(r['recebido_anterior'])} no mês anterior.",
            f"Pagamentos recebidos, {base}"))
    if r["vencido"]:
        n, maior = len(r["devedores"]), r["devedores"][0]["aluno_nome"]
        texto = (f"A cobrança é de {maior}." if n == 1
                 else f"{n} clientes têm cobranças vencidas. O maior valor é de {maior}.")
        saida.append(insight("atencao", f"{reais(r['vencido'])} em atraso", texto, "Cobranças vencidas e não pagas"))
    com_hora = [s for s in r["por_servico"] if s["por_hora"] and s["quantidade"] >= 3]
    if len(com_hora) >= 2:
        top, menor = max(com_hora, key=lambda s: s["por_hora"]), min(com_hora, key=lambda s: s["por_hora"])
        if top["por_hora"] >= 1.15 * menor["por_hora"]:
            saida.append(insight(
                "oportunidade", f"{top['servico'].capitalize()} rende mais por hora",
                f"São {reais(top['por_hora'])} por hora, contra {reais(menor['por_hora'])} em {menor['servico'].lower()}.",
                f"Cobranças vinculadas a sessões, últimos {r['janela_meses']} meses"))
    lider = next((c for c in r["por_cliente"] if c["aluno_id"]), None)
    if lider and lider["participacao"] >= 30 and len(r["por_cliente"]) >= 3:
        saida.append(insight(
            "atencao", "Receita concentrada",
            f"{lider['aluno_nome']} responde por {lider['participacao']:.0f}% do que você recebeu. "
            "Perder esse cliente pesaria bastante.", f"Últimos {r['janela_meses']} meses"))
    return saida
