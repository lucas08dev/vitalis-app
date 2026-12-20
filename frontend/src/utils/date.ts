// Utilitários de data/hora. Datas trafegam como "YYYY-MM-DD" e horas como "HH:MM".

const pad = (n: number) => String(n).padStart(2, "0");

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export const hojeISO = () => toISODate(new Date());

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return r;
}

/** Segunda-feira da semana de `d` (a API usa 0 = segunda). */
export function startOfWeek(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() - diaSemanaApi(r));
  return r;
}

/** Dia da semana no padrão da API: 0 = segunda ... 6 = domingo. */
export function diaSemanaApi(d: Date): number {
  return (d.getDay() + 6) % 7;
}

export const NOMES_DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
export const NOMES_DIAS_CURTOS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function hhmm(s: string): string {
  return s.slice(0, 5);
}

export function toMin(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

export function fromMin(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

export function agoraMin(): number {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}

export function duracaoMin(inicio: string, fim: string): number {
  return toMin(fim) - toMin(inicio);
}

export function formatDuracao(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}

const fmtLonga = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const fmtCurta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });
const fmtMesAno = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const fmtCompleta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const formatDataLonga = (s: string | Date) =>
  capitalizar(fmtLonga.format(typeof s === "string" ? parseISODate(s) : s));
export const formatDataCurta = (s: string | Date) =>
  fmtCurta.format(typeof s === "string" ? parseISODate(s) : s).replace(".", "");
export const formatMesAno = (d: Date) => capitalizar(fmtMesAno.format(d));
export const formatData = (s: string | null | undefined) => (s ? fmtCompleta.format(parseISODate(s)) : "—");

export function idade(nascimento: string | null): number | null {
  if (!nascimento) return null;
  const n = parseISODate(nascimento);
  const h = new Date();
  let anos = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) anos--;
  return anos;
}

/** Descrição relativa curta: "Hoje", "Amanhã", "Ontem" ou a data. */
export function dataRelativa(s: string): string {
  const diff = Math.round((parseISODate(s).getTime() - parseISODate(hojeISO()).getTime()) / 86400000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Amanhã";
  if (diff === -1) return "Ontem";
  return formatDataCurta(s);
}

export function saudacao(d = new Date()): string {
  const h = d.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/** A sessão já terminou? (comparando data + hora_fim com agora) */
export function jaPassou(data: string, horaFim: string): boolean {
  const hoje = hojeISO();
  if (data < hoje) return true;
  if (data > hoje) return false;
  return toMin(horaFim) <= agoraMin();
}

/** "2026-12" vira "dez/26". */
export function formatMesCurto(mes: string): string {
  const d = parseISODate(`${mes}-01`);
  return `${d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}/${String(d.getFullYear()).slice(2)}`;
}

export type PeriodoProgresso = "30" | "90" | "365" | "tudo";
export const PERIODOS_PROGRESSO: { value: PeriodoProgresso; label: string }[] = [
  { value: "30", label: "30 dias" },
  { value: "90", label: "90 dias" },
  { value: "365", label: "1 ano" },
  { value: "tudo", label: "Tudo" },
];
export const inicioPeriodo = (p: PeriodoProgresso) =>
  p === "tudo" ? undefined : toISODate(addDays(new Date(), 1 - Number(p)));
