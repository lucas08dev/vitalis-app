"""
Popula a API com dados de demonstração, usando apenas os endpoints REST existentes.

Uso (com a API rodando):
    python scripts/popular_demo.py                       # http://127.0.0.1:8000
    python scripts/popular_demo.py http://127.0.0.1:8010

Atenção: grava dados de verdade no banco que a API estiver usando.
Para não misturar com dados reais, rode a API com outro banco:
    $env:AGENDA_DB="demo.db"; uvicorn app.main:app --port 8000
"""
import http.cookiejar
import json
import random
import sys
import urllib.error
import urllib.request
from datetime import date, timedelta

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000").rstrip("/")
random.seed(7)
WEB = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def chamar(metodo, caminho, corpo=None):
    dados = json.dumps(corpo).encode() if corpo is not None else None
    req = urllib.request.Request(BASE + caminho, data=dados, method=metodo, headers={"Content-Type": "application/json"})
    try:
        with WEB.open(req) as r:
            texto = r.read()
            return json.loads(texto) if texto else None
    except urllib.error.HTTPError as e:
        return {"erro": e.code, "detalhe": e.read().decode()}


ALUNOS = [
    ("Mariana Costa", "Hipertrofia", 64.0, 27.0),
    ("Rafael Almeida", "Emagrecimento", 96.0, 29.0),
    ("Juliana Rocha", "Condicionamento físico", 58.0, 24.0),
    ("Pedro Nogueira", "Reabilitação", 81.0, None),
    ("Beatriz Lima", "Mobilidade", 61.0, 26.0),
    ("Lucas Martins", "Performance esportiva", 74.0, 14.0),
    ("Camila Ferreira", "Emagrecimento", 79.0, 33.0),
    ("Thiago Barbosa", "Hipertrofia", 70.0, 17.0),
    ("Fernanda Souza", "Saúde e qualidade de vida", 67.0, 30.0),
    ("Gustavo Ribeiro", "Reabilitação", 88.0, None),
    ("Larissa Mendes", "Condicionamento físico", 55.0, 22.0),
    ("André Carvalho", "Hipertrofia", 83.0, 19.0),
]
EXERCICIOS = [
    "Agachamento livre 4×10, 50 kg\nLeg press 3×12, 140 kg\nCadeira extensora 3×15",
    "Supino reto 4×8, 40 kg\nRemada curvada 4×10, 35 kg\nDesenvolvimento 3×12, 14 kg",
    "Corrida intervalada 6×400 m\nBurpees 4×12\nPrancha 4×45 s",
    "Mobilidade de quadril e tornozelo\nFortalecimento de glúteo médio com elástico\nPonte unilateral 3×12",
    "Levantamento terra 4×6, 70 kg\nAfundo 3×10 cada perna\nPanturrilha 4×15",
    "Liberação miofascial, alongamento ativo e exercícios de estabilização lombar",
]



CONTA = {"nome": "Profissional Demonstração", "email": "demo@exemplo.com", "senha": "demonstracao", "categoria": "personal"}
PRECO = {"treino": 120, "avaliação": 180, "fisioterapia": 160, "acompanhamento": 100, "reavaliação": 150}
# Rotina semanal fixa de cada aluno: (dias da semana, hora). Terças e quartas ficam cheias, sextas vazias.
ROTINA = [((1, 3), 8), ((1, 2), 9), ((0, 2), 10), ((1, 3), 14), ((0, 2), 15), ((1, 2), 16),
          ((1, 4), 11), ((0, 2), 17), ((1, 3), 10), ((2, 3), 11), ((1, 2), 13), ((0, 3), 16)]
PARARAM = {3: 18, 8: 24}         # alunos que deixaram de vir há N dias
FALTOSOS = {6: 0.45, 10: 0.3}    # chance de falta bem acima da média
CANCELA = {9: 0.35}


def entrar():
    """Cria a conta de demonstração ou entra nela. O login fica no cookie."""
    r = chamar("POST", "/conta", CONTA)
    if "erro" in r:
        r = chamar("POST", "/conta/entrar", {"email": CONTA["email"], "senha": CONTA["senha"]})
    if "erro" in r:
        sys.exit(f"Não foi possível entrar na conta de demonstração: {r}")
    if chamar("GET", "/alunos"):
        sys.exit("A conta de demonstração já tem dados. Use outro banco (AGENDA_DB) para começar do zero.")


def criar_alunos():
    ids = []
    for i, (nome, objetivo, _, _) in enumerate(ALUNOS):
        partes = nome.lower().split()
        ids.append(chamar("POST", "/alunos", {
            "nome": nome, "email": f"{partes[0]}.{partes[-1]}@exemplo.com", "telefone": f"1190000{i:04d}",
            "data_nascimento": str(date(1975 + i * 2, 1 + i % 12, 3 + i)), "objetivo": objetivo,
            "observacoes": "Dor lombar ocasional, evitar carga axial alta." if i % 4 == 1 else None,
            "aceita_mensagens": i != 11,
        })["id"])
    return ids


def criar_sessoes(ids, hoje):
    criadas = 0
    for desloc in range(-150, 15):
        dia = hoje + timedelta(days=desloc)
        for i, aluno in enumerate(ids):
            dias, hora = ROTINA[i]
            if dia.weekday() not in dias or (desloc > -PARARAM.get(i, -99)):
                continue
            tipo = "fisioterapia" if ALUNOS[i][1] == "Reabilitação" else random.choice(["treino"] * 8 + ["avaliação", "acompanhamento"])
            s = chamar("POST", "/sessoes", {"aluno_id": aluno, "data": str(dia), "hora_inicio": f"{hora:02d}:00",
                                            "hora_fim": f"{hora + 1:02d}:00", "tipo": tipo})
            if "erro" in s:
                print("Sessão não criada:", s)
                continue
            criadas += 1
            if desloc >= -1:  # ontem fica sem registro, para aparecer nos alertas
                continue
            r = random.random()
            falta = FALTOSOS.get(i, 0.06)
            status = "falta" if r < falta else "cancelada" if r < falta + CANCELA.get(i, 0.05) else "realizada"
            chamar("PATCH", f"/sessoes/{s['id']}/status", {"status": status})
            if status == "realizada":
                atrasado = i in (6, 9) and desloc > -40
                chamar("POST", "/financeiro/lancamentos", {
                    "tipo": "receita", "descricao": f"{tipo.capitalize()} em {dia:%d/%m}", "categoria": tipo.capitalize(),
                    "valor": PRECO[tipo], "vencimento": str(dia), "pago_em": None if atrasado else str(dia), "sessao_id": s["id"]})
    return criadas


def criar_despesas(hoje):
    for m in range(5, -1, -1):
        ref = date(hoje.year + (hoje.month - 1 - m) // 12, (hoje.month - 1 - m) % 12 + 1, 5)
        for descricao, categoria, valor in (("Aluguel da sala", "Aluguel", 1800), ("Transporte", "Transporte", 260 + 20 * m)):
            chamar("POST", "/financeiro/lancamentos", {"tipo": "despesa", "descricao": descricao, "categoria": categoria,
                   "valor": valor, "vencimento": str(ref), "pago_em": str(ref) if ref <= hoje else None})


def criar_evolucao(ids, hoje):
    indicadores = [i for i in chamar("GET", "/indicadores") if i["ativo"]]
    for idx, aluno in enumerate(ids):
        _, objetivo, peso, gordura = ALUNOS[idx]
        tendencia = -0.9 if objetivo == "Emagrecimento" else 0.35 if objetivo == "Hipertrofia" else -0.15
        for k, desloc in enumerate(range(-140, 1, 20)):
            data = str(hoje + timedelta(days=desloc))
            chamar("POST", f"/alunos/{aluno}/evolucoes", {
                "data": data, "descricao": random.choice(EXERCICIOS),
                "peso_kg": round(peso + tendencia * k + random.uniform(-0.3, 0.3), 1),
                "gordura_pct": round(gordura - 0.4 * k + random.uniform(-0.2, 0.2), 1) if gordura else None,
                "observacoes": "Boa execução, aumentar carga na próxima." if k % 3 == 0 else None})
            if k % 2 == 0:
                valores = []
                for n, ind in enumerate(indicadores):
                    passo = {"maior": 2.5, "menor": -1, "neutro": 0.2}[ind["melhor"]]
                    valores.append({"indicador_id": ind["id"], "valor": round(40 + 6 * n + passo * k + random.uniform(-0.5, 0.5), 1)})
                chamar("POST", f"/alunos/{aluno}/avaliacoes", {"data": data, "valores": valores})
        chamar("POST", f"/alunos/{aluno}/metas", {"descricao": f"Objetivo: {objetivo.lower()}", "prazo": str(hoje + timedelta(days=90))})
        chamar("POST", f"/alunos/{aluno}/metas", {"descricao": "Próxima meta de peso", "indicador": "peso",
               "valor_alvo": round(peso + tendencia * 11, 1), "prazo": str(hoje + timedelta(days=60))})


def main():
    if "erro" in (chamar("GET", "/") or {"erro": 1}):
        sys.exit(f"API não respondeu em {BASE}")
    entrar()
    hoje = date.today()
    ids = criar_alunos()
    criadas = criar_sessoes(ids, hoje)
    criar_despesas(hoje)
    criar_evolucao(ids, hoje)
    print(f"Pronto: {len(ids)} alunos e {criadas} sessões, com evolução e financeiro, em {BASE}.")
    print("Entre com o e-mail e a senha definidos em CONTA, neste arquivo.")


if __name__ == "__main__":
    main()
