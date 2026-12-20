"""Funções compartilhadas pelas análises."""
import sqlite3
from datetime import date, timedelta

DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]
DIAS_PLURAL = ["segundas", "terças", "quartas", "quintas", "sextas", "sábados", "domingos"]


def minutos(hhmm: str) -> int:
    h, m = map(int, hhmm.split(":")[:2])
    return h * 60 + m


def inicio_mes(d: date, desloc: int = 0) -> date:
    """Primeiro dia do mês de `d`, deslocado em meses."""
    n = d.year * 12 + d.month - 1 + desloc
    return date(n // 12, n % 12 + 1, 1)


def fim_mes(d: date) -> date:
    return inicio_mes(d, 1) - timedelta(days=1)


def mesmo_dia_mes_anterior(d: date) -> date:
    return min(inicio_mes(d, -1) + timedelta(days=d.day - 1), fim_mes(inicio_mes(d, -1)))


def variacao_pct(atual: float, anterior: float) -> float | None:
    return round((atual - anterior) / anterior * 100, 1) if anterior else None


def reais(valor: float) -> str:
    return "R$ " + f"{valor:,.2f}".replace(",", "_").replace(".", ",").replace("_", ".")


def sessoes_do_profissional(db: sqlite3.Connection, prof_id: int) -> list[dict]:
    return [dict(r) for r in db.execute(
        """SELECT s.*, a.nome AS aluno_nome, a.ativo AS aluno_ativo
           FROM sessoes s JOIN alunos a ON a.id = s.aluno_id
           WHERE a.profissional_id = ? ORDER BY s.data, s.hora_inicio""", (prof_id,))]


def insight(tipo: str, titulo: str, texto: str, base: str, rota: str | None = None) -> dict:
    """tipo: oportunidade, atencao ou positivo. `base` diz em que dados a frase se apoia."""
    return {"tipo": tipo, "titulo": titulo, "texto": texto, "base": base, "rota": rota}
