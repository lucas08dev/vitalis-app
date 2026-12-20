"""
Assistente do Vitalis.

Entende pedidos comuns em português por regras (assunto, data, horário, nome do aluno)
e responde consultando o banco do profissional logado. Dúvidas sobre o uso do sistema
vão para o modelo do FAQ. Roda localmente e não altera nada: um pedido de agendamento
volta como proposta, que o profissional confirma no formulário.
"""
import re
import sqlite3
from datetime import date, datetime, timedelta

from app.analises import financeiro, previsao
from app.analises.comum import DIAS, fim_mes, inicio_mes, minutos, reais, sessoes_do_profissional
from app.faq import modelo
from app.faq.modelo import normalizar
from app.routers.agenda import calcular_livres, sugerir_horarios

EXEMPLOS = ["Quais são meus horários livres amanhã?", "Quais sessões estão sem registro?",
            "Quantos atendimentos realizei nesta semana?", "Encontre um horário para um novo aluno"]


def _resposta(texto: str, itens: list | None = None, acao: dict | None = None, rota: str | None = None,
              rota_rotulo: str | None = None, sugestoes: list[str] | None = None, fonte: str = "dados") -> dict:
    return {"texto": texto, "itens": itens or [], "acao": acao, "rota": rota, "rota_rotulo": rota_rotulo,
            "sugestoes": sugestoes or [], "fonte": fonte}


def _item(titulo: str, detalhe: str = "", rota: str | None = None, pergunta: str | None = None,
          acao: dict | None = None) -> dict:
    return {"titulo": titulo, "detalhe": detalhe, "rota": rota, "pergunta": pergunta, "acao": acao}


def _dia(d: date) -> str:
    hoje = date.today()
    nome = {0: "hoje", 1: "amanhã", -1: "ontem"}.get((d - hoje).days)
    return nome or f"{DIAS[d.weekday()]}, {d:%d/%m}"


def _pl(n: int, um: str, varios: str) -> str:
    return f"{n} {um if n == 1 else varios}"


# ---------- Leitura da frase ----------
def ler_periodo(t: str, hoje: date, passado: bool = False) -> tuple[date, date, str] | None:
    """`t` sem acentos. `passado` decide se "segunda" é a que passou ou a próxima."""
    if re.search(r"\bdepois de amanha\b", t):
        d = hoje + timedelta(days=2)
        return d, d, "depois de amanhã"
    for palavra, desloc, nome in (("hoje", 0, "hoje"), ("amanha", 1, "amanhã"), ("ontem", -1, "ontem")):
        if re.search(rf"\b{palavra}\b", t):
            d = hoje + timedelta(days=desloc)
            return d, d, nome
    if m := re.search(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{4}))?\b", t):
        try:
            d = date(int(m[3] or hoje.year), int(m[2]), int(m[1]))
            if not m[3] and not passado and d < hoje - timedelta(days=60):
                d = d.replace(year=d.year + 1)
            return d, d, f"{d:%d/%m}"
        except ValueError:
            return None
    seg = hoje - timedelta(days=hoje.weekday())
    if re.search(r"\bsemana\b", t):
        if re.search(r"\b(proxima semana|semana que vem)\b", t):
            return seg + timedelta(days=7), seg + timedelta(days=13), "na próxima semana"
        if re.search(r"\bsemana (passada|anterior)\b", t):
            return seg - timedelta(days=7), seg - timedelta(days=1), "na semana passada"
        if not re.search(r"\b(fim|final) de semana\b", t):
            return seg, seg + timedelta(days=6), "nesta semana"
    if re.search(r"\bmes\b", t):
        if re.search(r"\b(proximo mes|mes que vem)\b", t):
            ini = inicio_mes(hoje, 1)
            return ini, fim_mes(ini), "no próximo mês"
        if re.search(r"\bmes (passado|anterior)\b|\bultimo mes\b", t):
            ini = inicio_mes(hoje, -1)
            return ini, fim_mes(ini), "no mês passado"
        return inicio_mes(hoje), fim_mes(hoje), "neste mês"
    if m := re.search(r"\b(segunda|terca|quarta|quinta|sexta|sabado|domingo)\b", t):
        alvo = ["segunda", "terca", "quarta", "quinta", "sexta", "sabado", "domingo"].index(m[1])
        if passado or re.search(rf"\b{m[1]}( feira)? passad[ao]\b", t):
            d = hoje - timedelta(days=(hoje.weekday() - alvo) % 7 or 7)
        else:
            d = hoje + timedelta(days=(alvo - hoje.weekday()) % 7)
        return d, d, _dia(d)
    return None


def ler_hora(t: str) -> int | None:
    m = re.search(r"\b(\d{1,2}):(\d{2})\b", t) or re.search(r"\b(\d{1,2})\s?h(?:oras?)?\s?(\d{2})?\b", t) \
        or re.search(r"\bas (\d{1,2})()\b", t)
    if not m or int(m[1]) > 23 or int(m[2] or 0) > 59:
        return None
    return int(m[1]) * 60 + int(m[2] or 0)


def ler_turno(t: str) -> tuple[int, int] | None:
    if re.search(r"\b(de|pela|da) manha\b", t):
        return 0, 12 * 60
    if re.search(r"\btarde\b", t):
        return 12 * 60, 18 * 60
    if re.search(r"\bnoite\b", t):
        return 18 * 60, 24 * 60
    return None


def achar_alunos(t: str, alunos: list) -> list:
    """Alunos cujo primeiro nome aparece na frase; sobrenomes citados desempatam."""
    palavras = set(t.split())
    pontos = []
    for a in alunos:
        nome = _simples(a["nome"]).split()
        if nome and len(nome[0]) >= 3 and nome[0] in palavras:
            pontos.append((sum(p in palavras for p in nome if len(p) >= 3), a))
    melhor = max((p for p, _ in pontos), default=0)
    return [a for p, a in pontos if p == melhor]


def _simples(texto: str) -> str:
    """Minúsculas e sem acentos, mantendo ':' e '/' de horários e datas."""
    import unicodedata
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return " ".join(re.sub(r"[^a-z0-9:/ ]", " ", t).split())


# ---------- Respostas ----------
def responder(db: sqlite3.Connection, prof: sqlite3.Row, mensagem: str) -> dict:
    t, n = _simples(mensagem), normalizar(mensagem)
    hoje = date.today()
    pid = prof["id"]

    def tem(*padroes: str) -> bool:
        return any(re.search(rf"\b(?:{p})", n) for p in padroes)

    # "Como faço...", "o que é...": dúvida de uso, não consulta aos dados
    if re.match(r"(como (?!esta\b|estao\b|foi\b)|o que (?!tenho\b|tem\b|preciso\b)|por que|para que|onde)", n):
        return _faq(mensagem)

    alunos = db.execute("SELECT * FROM alunos WHERE profissional_id = ? ORDER BY nome", (pid,)).fetchall()
    citados = achar_alunos(t, alunos)

    if re.match(r"(?:\w+ ){0,4}(agende|agendar|marcar|marque|marca|reserve|reservar)\b", n) and not tem("quantos", "quantas", "qual", "quais"):
        return _propor_agendamento(db, prof, t, citados, hoje)
    if tem("conflito", "sobrepo", "choque de horario"):
        return _conflitos(db, pid)
    if tem("livre", "disponive", "vaga", "encaix", "brecha", "horario para", "horario novo"):
        return _livres(db, prof, t, n, hoje)
    if tem("risco", "abandon", "desist", "sumi", "afastando", "retencao"):
        return _risco(db, pid, alunos, citados)
    if tem("pagamento", "devendo", "deve", "atras", "inadimplen", "cobranca"):
        return _pagamentos(db, pid)
    if tem("fatur", "recebi", "receita", "ganhei", "lucro"):
        return _faturamento(db, pid, t, hoje)
    if tem("lembrete", "avisar"):
        return _lembretes(db, prof)
    if tem("pendente", "sem registro", "aguardando", "nao registr"):
        return _sem_registro(db, pid)
    if tem("quantos", "quantas", "total de", "numero de"):
        if tem("alunos") and not tem("sess", "falt", "cancel", "atendi"):
            ativos = sum(a["ativo"] for a in alunos)
            return _resposta(f"Você tem {_pl(ativos, 'aluno ativo', 'alunos ativos')} e "
                             f"{_pl(len(alunos) - ativos, 'inativo', 'inativos')}.", rota="/alunos", rota_rotulo="Abrir alunos")
        return _contagem(db, pid, t, n, citados, hoje)
    if citados or tem("agenda", "sessoes", "sessao", "quem", "proxim", "compromisso"):
        # Frases sobre as telas ("sessões na semana do gráfico") ficam com o FAQ
        if not tem("grafico", "card", "botao", "tela", "cor ", "seta"):
            return _agenda(db, pid, t, n, citados, hoje)
    return _faq(mensagem)


def _faq(mensagem: str) -> dict:
    r = modelo.perguntar(mensagem)
    if r["respondida"]:
        i = r["item"]
        return _resposta(i["resposta"], rota=i["rota"], rota_rotulo=i["rota_rotulo"],
                         sugestoes=[s["pergunta"] for s in r["sugestoes"]], fonte="ajuda")
    if r["sugestoes"]:
        return _resposta("Não tenho certeza do que você quer saber. É uma destas?",
                         sugestoes=[s["pergunta"] for s in r["sugestoes"]], fonte="ajuda")
    return _resposta("Só consigo ajudar com a sua agenda, seus alunos, o financeiro e o uso do Vitalis. "
                     "Experimente uma destas perguntas:", sugestoes=EXEMPLOS, fonte="ajuda")


def _acao_agendar(rotulo: str, data: str, inicio: str, aluno_id: int | None = None) -> dict:
    return {"tipo": "agendar", "rotulo": rotulo, "aluno_id": aluno_id, "data": data, "hora_inicio": inicio}


def _propor_agendamento(db, prof, t, citados, hoje) -> dict:
    periodo, hora = ler_periodo(t, hoje), ler_hora(t)
    if len(citados) > 1:
        resto = t
        for parte in _simples(citados[0]["nome"]).split()[:1]:
            resto = re.sub(rf"\b{parte}\b", "{nome}", resto, count=1)
        return _resposta("Encontrei mais de uma pessoa com esse nome. Qual delas?",
                         [_item(a["nome"], pergunta=resto.replace("{nome}", a["nome"])) for a in citados[:6]])
    aluno = citados[0] if citados else None
    if aluno and not aluno["ativo"]:
        return _resposta(f"{aluno['nome']} está com o cadastro inativo. Reative antes de agendar.",
                         rota=f"/alunos/{aluno['id']}", rota_rotulo="Abrir perfil")
    aid, para = (aluno["id"], f" para {aluno['nome']}") if aluno else (None, "")
    duracao = prof["duracao_padrao"]
    dia = periodo[0] if periodo and periodo[0] == periodo[1] else None
    if dia and dia < hoje:
        return _resposta("Essa data já passou. Diga um dia a partir de hoje.")
    if dia and hora is not None:
        hm = f"{hora // 60:02d}:{hora % 60:02d}"
        exatos = {h.inicio for h in calcular_livres(db, prof["id"], dia, duracao, 5).horarios_livres}
        if hm in exatos:
            return _resposta(f"O horário está livre: {_dia(dia)} às {hm}{para}, {duracao} minutos. "
                             "Confira e confirme no formulário.",
                             acao=_acao_agendar("Revisar agendamento", dia.isoformat(), hm, aid))
        inicio = f"{_dia(dia).capitalize()} às {hm} não está disponível."
    else:
        inicio = f"Posso preparar o agendamento{para}."
    opcoes = sugerir_horarios(db, prof["id"], dia or (periodo[0] if periodo and periodo[0] > hoje else hoje), duracao, hora)
    if not opcoes:
        return _resposta(f"{inicio} Não encontrei horário livre nas próximas três semanas.")
    return _resposta(f"{inicio} Estes horários estão livres:", _itens_horarios(opcoes, aid))


def _itens_horarios(opcoes: list[dict], aluno_id: int | None = None) -> list[dict]:
    return [_item(f"{_dia(date.fromisoformat(o['data'])).capitalize()} às {o['inicio']}",
                  acao=_acao_agendar("Agendar", o["data"], o["inicio"], aluno_id)) for o in opcoes]


def _livres(db, prof, t, n, hoje) -> dict:
    periodo, turno, hora = ler_periodo(t, hoje), ler_turno(t), ler_hora(t)
    m = re.search(r"\b(\d{2,3}) ?min", t)
    duracao = max(15, min(480, int(m[1]))) if m else prof["duracao_padrao"]

    def livres(d: date) -> list:
        return [h for h in calcular_livres(db, prof["id"], d, duracao, 30).horarios_livres
                if not turno or turno[0] <= minutos(h.inicio) < turno[1]]

    if periodo is None:
        opcoes = sugerir_horarios(db, prof["id"], hoje, duracao, hora, 60)
        if turno:
            opcoes = [o for o in opcoes if turno[0] <= minutos(o["inicio"]) < turno[1]]
        if not opcoes:
            return _resposta("Não encontrei horário livre nas próximas três semanas.", rota="/agenda", rota_rotulo="Abrir agenda")
        return _resposta(f"Os próximos horários livres para uma sessão de {duracao} minutos:", _itens_horarios(opcoes[:5]))
    ini, fim, nome = periodo
    if fim < hoje:
        return _resposta("Esse período já passou. Pergunte sobre hoje ou os próximos dias.")
    if ini == fim:
        achados = livres(ini)
        if not achados:
            opcoes = sugerir_horarios(db, prof["id"], ini + timedelta(days=1), duracao, hora, 3)
            return _resposta(f"Não há horário livre {nome} para uma sessão de {duracao} minutos." +
                             (" Os próximos são:" if opcoes else ""), _itens_horarios(opcoes))
        return _resposta(
            f"{nome.capitalize()} há {_pl(len(achados), 'horário livre', 'horários livres')} para começar uma sessão de {duracao} minutos:",
            [_item(f"{h.inicio} às {h.fim}", acao=_acao_agendar("Agendar", ini.isoformat(), h.inicio)) for h in achados[:12]],
            rota=f"/agenda?vista=dia&data={ini}", rota_rotulo="Ver o dia na agenda")
    itens = []
    d = max(ini, hoje)
    while d <= fim and len(itens) < 14:
        if achados := livres(d):
            itens.append(_item(_dia(d).capitalize(), ", ".join(h.inicio for h in achados[:8]) + (" e mais" if len(achados) > 8 else ""),
                               rota=f"/agenda?vista=dia&data={d}"))
        d += timedelta(days=1)
    if not itens:
        return _resposta(f"Não há horário livre {nome}.")
    return _resposta(f"Horários livres {nome}, para sessões de {duracao} minutos:", itens)


def _conflitos(db, pid) -> dict:
    from app.routers.inteligencia import conflitos_futuros
    lista = conflitos_futuros(db, pid)
    if not lista:
        return _resposta("Nenhum conflito nas sessões futuras.")
    return _resposta(f"Encontrei {_pl(len(lista), 'problema', 'problemas')} na agenda:", [
        _item(f"{c['aluno_nome']}, {_dia(date.fromisoformat(c['data']))} às {c['hora_inicio']}", c["motivo"].capitalize(),
              rota=f"/agenda?vista=dia&data={c['data']}") for c in lista[:10]])


def _risco(db, pid, alunos, citados) -> dict:
    r = previsao.analisar([dict(a) for a in (citados or alunos)], sessoes_do_profissional(db, pid))["riscos"]
    if citados and r:
        x = r[0]
        if x["nivel"] is None:
            return _resposta(f"Ainda não há histórico suficiente de {x['aluno_nome']} para estimar o risco.")
        return _resposta(f"O risco de afastamento de {x['aluno_nome']} é {x['nivel']}, com confiança {x['confianca']}." +
                         ("" if x["sinais"] else " Não há sinais de queda."), [_item(s) for s in x["sinais"]],
                         rota=f"/alunos/{x['aluno_id']}", rota_rotulo="Abrir perfil")
    em_risco = [x for x in r if x["nivel"] in ("alto", "médio")]
    sem = sum(x["nivel"] is None for x in r)
    nota = f" {_pl(sem, 'aluno ainda não tem', 'alunos ainda não têm')} histórico suficiente." if sem else ""
    if not em_risco:
        return _resposta("Nenhum aluno com sinais de afastamento agora." + nota)
    return _resposta(f"{_pl(len(em_risco), 'aluno merece', 'alunos merecem')} atenção. São sinais, não certezas.{nota}",
                     [_item(x["aluno_nome"], f"Risco {x['nivel']}. {x['sinais'][0]}", rota=f"/alunos/{x['aluno_id']}")
                      for x in em_risco[:8]], rota="/inteligencia?aba=previsoes", rota_rotulo="Abrir previsões")


def _pagamentos(db, pid) -> dict:
    r = financeiro.analisar(db, pid, date.today())
    if not r["pendente"]:
        return _resposta("Nenhum pagamento pendente lançado no financeiro.", rota="/financeiro", rota_rotulo="Abrir financeiro")
    texto = f"Há {reais(r['pendente'])} a receber"
    texto += f", dos quais {reais(r['vencido'])} já venceram:" if r["vencido"] else ". Nada está em atraso."
    return _resposta(texto, [_item(d["aluno_nome"], f"{reais(d['total'])}, desde {date.fromisoformat(d['desde']):%d/%m}",
                                   rota=f"/alunos/{d['aluno_id']}" if d["aluno_id"] else None) for d in r["devedores"][:8]],
                     rota="/financeiro", rota_rotulo="Abrir financeiro")


def _faturamento(db, pid, t, hoje) -> dict:
    periodo = ler_periodo(t, hoje, passado=True) or (inicio_mes(hoje), fim_mes(hoje), "neste mês")
    total, quantos = db.execute(
        """SELECT COALESCE(SUM(valor_centavos), 0), COUNT(*) FROM lancamentos WHERE profissional_id = ? AND tipo = 'receita'
           AND pago_em BETWEEN ? AND ?""", (pid, periodo[0].isoformat(), periodo[1].isoformat())).fetchone()
    if not quantos:
        return _resposta(f"Nenhum recebimento registrado {periodo[2]}.", rota="/financeiro", rota_rotulo="Abrir financeiro")
    texto = f"Você recebeu {reais(total / 100)} {periodo[2]}, em {_pl(quantos, 'pagamento', 'pagamentos')}."
    if periodo[2] == "neste mês":
        v = financeiro.analisar(db, pid, hoje)["variacao_pct"]
        if v is not None:
            texto += f" É {abs(v):.0f}% {'a mais' if v >= 0 else 'a menos'} que nos mesmos dias do mês passado."
    return _resposta(texto, rota="/financeiro", rota_rotulo="Abrir financeiro")


def _lembretes(db, prof) -> dict:
    from app.mensagens import a_enviar
    lista = a_enviar(db, prof)
    if not lista:
        return _resposta("Nenhum lembrete a enviar agora.", rota="/mensagens", rota_rotulo="Abrir mensagens")
    return _resposta(f"{_pl(len(lista), 'mensagem está pronta', 'mensagens estão prontas')} para envio:", [
        _item(m["aluno_nome"], f"{'Lembrete' if m['tipo'] == 'lembrete' else 'Aviso de cancelamento'}: "
              f"{_dia(date.fromisoformat(m['data']))} às {m['hora_inicio']}") for m in lista[:8]],
        rota="/mensagens", rota_rotulo="Revisar e enviar")


def _sem_registro(db, pid) -> dict:
    agora = datetime.now()
    lista = [s for s in sessoes_do_profissional(db, pid) if s["status"] == "agendada"
             and (s["data"], s["hora_fim"]) <= (agora.date().isoformat(), agora.strftime("%H:%M"))]
    if not lista:
        return _resposta("Tudo em dia: nenhuma sessão encerrada está sem registro.")
    return _resposta(f"{_pl(len(lista), 'sessão encerrada aguarda', 'sessões encerradas aguardam')} presença ou falta:",
                     [_item(s["aluno_nome"], f"{_dia(date.fromisoformat(s['data'])).capitalize()} às {s['hora_inicio']}",
                            rota=f"/alunos/{s['aluno_id']}") for s in lista[-10:][::-1]],
                     rota="/sessoes", rota_rotulo="Registrar agora")


def _contagem(db, pid, t, n, citados, hoje) -> dict:
    ini, fim, nome = ler_periodo(t, hoje, passado=True) or (inicio_mes(hoje), fim_mes(hoje), "neste mês")
    ids = {a["id"] for a in citados}
    lista = [s for s in sessoes_do_profissional(db, pid) if ini.isoformat() <= s["data"] <= fim.isoformat()
             and (not ids or s["aluno_id"] in ids)]
    c = {k: sum(s["status"] == k for s in lista) for k in ("realizada", "falta", "cancelada", "agendada")}
    quem = f" de {citados[0]['nome']}" if len(citados) == 1 else ""
    if re.search(r"\bfalt", n):
        texto = f"{_pl(c['falta'], 'falta', 'faltas')}{quem} {nome}."
    elif re.search(r"\bcancel", n):
        texto = f"{_pl(c['cancelada'], 'cancelamento', 'cancelamentos')}{quem} {nome}."
    else:
        texto = f"{_pl(c['realizada'], 'sessão realizada', 'sessões realizadas')}{quem} {nome}."
        extra = [_pl(c["falta"], "falta", "faltas")] if c["falta"] else []
        extra += [_pl(c["cancelada"], "cancelada", "canceladas")] if c["cancelada"] else []
        extra += [f"{c['agendada']} ainda como {'agendada' if c['agendada'] == 1 else 'agendadas'}"] if c["agendada"] else []
        if extra:
            texto += " Além disso: " + ", ".join(extra) + "."
    return _resposta(texto, rota="/sessoes", rota_rotulo="Abrir sessões")


def _agenda(db, pid, t, n, citados, hoje) -> dict:
    todas = sessoes_do_profissional(db, pid)
    agora = (hoje.isoformat(), datetime.now().strftime("%H:%M"))

    def item(s: dict) -> dict:
        return _item(f"{s['hora_inicio']}, {s['aluno_nome']}", f"{_dia(date.fromisoformat(s['data'])).capitalize()}, {s['tipo']}",
                     rota=f"/alunos/{s['aluno_id']}")

    if len(citados) > 1:
        return _resposta("Encontrei mais de uma pessoa com esse nome:",
                         [_item(a["nome"], rota=f"/alunos/{a['id']}") for a in citados[:6]])
    periodo = ler_periodo(t, hoje)
    if citados and periodo is None:
        a = citados[0]
        dele = [s for s in todas if s["aluno_id"] == a["id"]]
        prox = next((s for s in dele if s["status"] == "agendada" and (s["data"], s["hora_inicio"]) >= agora), None)
        ult = next((s for s in reversed(dele) if s["status"] == "realizada"), None)
        partes = [f"A próxima sessão de {a['nome']} é {_dia(date.fromisoformat(prox['data']))} às {prox['hora_inicio']}."
                  if prox else f"{a['nome']} não tem sessão futura agendada."]
        if ult:
            partes.append(f"A última realizada foi {_dia(date.fromisoformat(ult['data']))}.")
        return _resposta(" ".join(partes), rota=f"/alunos/{a['id']}", rota_rotulo="Abrir perfil")
    if periodo is None and re.search(r"\b(proxim[ao]|seguida|agora)\b", n) or periodo is None and "quem" in n.split():
        prox = [s for s in todas if s["status"] == "agendada" and (s["data"], s["hora_inicio"]) >= agora][:3]
        if not prox:
            return _resposta("Você não tem sessões futuras agendadas.", rota="/agenda", rota_rotulo="Abrir agenda")
        return _resposta("Suas próximas sessões:", [item(s) for s in prox])
    ini, fim, nome = periodo or (hoje, hoje, "hoje")
    lista = [s for s in todas if ini.isoformat() <= s["data"] <= fim.isoformat() and s["status"] != "cancelada"
             and (not citados or s["aluno_id"] == citados[0]["id"])]
    rota = f"/agenda?vista={'dia' if ini == fim else 'semana'}&data={ini}"
    if not lista:
        return _resposta(f"Nenhuma sessão {nome}.", rota=rota, rota_rotulo="Abrir agenda")
    return _resposta(f"{_pl(len(lista), 'sessão', 'sessões')} {nome}:", [item(s) for s in lista[:15]], rota=rota,
                     rota_rotulo="Abrir agenda")
