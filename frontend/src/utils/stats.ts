// Cálculos de indicadores a partir dos dados reais retornados pela API.
import type { Aluno, Sessao } from "../types/api";
import { addDays, duracaoMin, fromMin, parseISODate, toISODate, toMin } from "./date";

export const ativa = (s: Sessao) => s.status !== "cancelada";

export function noPeriodo(sessoes: Sessao[], inicio: string, fim: string) {
  return sessoes.filter((s) => s.data >= inicio && s.data <= fim);
}

/** Percentual de comparecimento: realizadas / (realizadas + faltas). */
export function taxaComparecimento(sessoes: Sessao[]): number | null {
  const realizadas = sessoes.filter((s) => s.status === "realizada").length;
  const faltas = sessoes.filter((s) => s.status === "falta").length;
  const total = realizadas + faltas;
  return total === 0 ? null : (realizadas / total) * 100;
}

export function variacaoPct(atual: number, anterior: number): number | null {
  if (anterior === 0) return atual === 0 ? 0 : null;
  return ((atual - anterior) / anterior) * 100;
}

/** Intervalos livres = expediente menos as sessões ativas do dia. */
export function lacunasLivres(
  expediente: { inicio: string; fim: string },
  sessoesDoDia: Sessao[],
  aPartirDe = 0,
): { inicio: string; fim: string; minutos: number }[] {
  const ini = Math.max(toMin(expediente.inicio), aPartirDe);
  const fim = toMin(expediente.fim);
  const ocupados = sessoesDoDia
    .filter(ativa)
    .map((s) => [toMin(s.hora_inicio), toMin(s.hora_fim)] as const)
    .sort((a, b) => a[0] - b[0]);
  const livres: { inicio: string; fim: string; minutos: number }[] = [];
  let cursor = ini;
  for (const [a, b] of ocupados) {
    if (a > cursor) livres.push({ inicio: fromMin(cursor), fim: fromMin(Math.min(a, fim)), minutos: Math.min(a, fim) - cursor });
    cursor = Math.max(cursor, b);
    if (cursor >= fim) break;
  }
  if (cursor < fim) livres.push({ inicio: fromMin(cursor), fim: fromMin(fim), minutos: fim - cursor });
  return livres.filter((l) => l.minutos > 0);
}

export function minutosOcupados(sessoesDoDia: Sessao[]): number {
  return sessoesDoDia.filter(ativa).reduce((acc, s) => acc + duracaoMin(s.hora_inicio, s.hora_fim), 0);
}

/** Total acumulado de alunos cadastrados mês a mês (pela data de cadastro). */
export function crescimentoAlunos(alunos: Aluno[], meses = 6) {
  const hoje = new Date();
  const pontos: { mes: string; total: number; novos: number }[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const ref = new Date(hoje.getFullYear(), hoje.getMonth() - i + 1, 0); // último dia do mês
    const inicioMes = new Date(ref.getFullYear(), ref.getMonth(), 1);
    const limite = toISODate(ref);
    const inicio = toISODate(inicioMes);
    const total = alunos.filter((a) => a.criado_em.slice(0, 10) <= limite).length;
    const novos = alunos.filter((a) => {
      const d = a.criado_em.slice(0, 10);
      return d >= inicio && d <= limite;
    }).length;
    pontos.push({
      mes: ref.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
      total,
      novos,
    });
  }
  return pontos;
}

export function contarPorTipo(sessoes: Sessao[]) {
  const mapa = new Map<string, number>();
  for (const s of sessoes) mapa.set(s.tipo, (mapa.get(s.tipo) ?? 0) + 1);
  return [...mapa.entries()].map(([tipo, total]) => ({ tipo, total })).sort((a, b) => b.total - a.total);
}

/** Sessões dos 7 dias da semana iniciada em `segunda`, separadas por status. */
export function sessoesPorDiaDaSemana(sessoes: Sessao[], segunda: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const dia = toISODate(addDays(segunda, i));
    const doDia = sessoes.filter((s) => s.data === dia);
    return {
      dia,
      label: parseISODate(dia).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
      realizada: doDia.filter((s) => s.status === "realizada").length,
      agendada: doDia.filter((s) => s.status === "agendada").length,
      falta: doDia.filter((s) => s.status === "falta").length,
    };
  });
}
