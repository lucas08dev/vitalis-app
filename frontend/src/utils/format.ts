import type { StatusSessao } from "../types/api";

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

// Tons discretos para avatares, escolhidos de forma estável pelo id.
const TONS_AVATAR = [
  "bg-navy-50 text-navy-700",
  "bg-emerald-50 text-emerald-700",
  "bg-[#F1F0FB] text-[#4B4398]",
  "bg-[#FDF2EC] text-[#9A4A22]",
  "bg-[#EEF6FB] text-[#1F5F86]",
  "bg-[#F4F6EC] text-[#56651F]",
];

export const tomAvatar = (id: number) => TONS_AVATAR[Math.abs(id) % TONS_AVATAR.length];

export const STATUS_META: Record<
  StatusSessao,
  { label: string; badge: string; dot: string; bloco: string }
> = {
  agendada: {
    label: "Agendada",
    badge: "bg-navy-50 text-navy-700 ring-navy-100",
    dot: "bg-navy-500",
    bloco: "bg-navy text-white border-navy",
  },
  realizada: {
    label: "Realizada",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    dot: "bg-emerald",
    bloco: "bg-emerald-50 text-emerald-700 border-emerald-100",
  },
  falta: {
    label: "Falta",
    badge: "bg-amber-50 text-amber ring-amber-100",
    dot: "bg-amber",
    bloco: "bg-amber-50 text-amber border-amber-100",
  },
  cancelada: {
    label: "Cancelada",
    badge: "bg-sunken text-muted ring-line",
    dot: "bg-faint",
    bloco: "bg-sunken text-faint border-line line-through",
  },
};

export const STATUS_ORDEM: StatusSessao[] = ["agendada", "realizada", "falta", "cancelada"];

export const TIPOS_SESSAO = [
  "treino",
  "avaliação",
  "reavaliação",
  "consulta",
  "fisioterapia",
  "acompanhamento",
];

export const capitalizar = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function formatNumero(n: number, casas = 0): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

export function formatPct(n: number): string {
  return `${formatNumero(n, n % 1 === 0 ? 0 : 1)}%`;
}

const fmtReais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmtReaisCurto = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const formatReais = (n: number) => fmtReais.format(n);
export const formatReaisCurto = (n: number) => fmtReaisCurto.format(n);

/** Número com até 2 casas, sem zeros à direita. */
export const formatMedida = (n: number, unidade = "") =>
  `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}${unidade ? (unidade === "%" || unidade === "°" ? unidade : ` ${unidade}`) : ""}`;

export function formatTelefone(t: string | null): string {
  if (!t) return "—";
  const d = t.replace(/\D/g, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t;
}

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/** Lê "1.234,56", "1234,56" ou "1234.56"; null quando não é um número. */
export function lerNumero(t: string): number | null {
  const s = t.trim().replace(/^R\$\s*/, "");
  const n = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/\.(?=\d{3}(\D|$))/g, "");
  return /^-?\d+(\.\d+)?$/.test(n) ? Number(n) : null;
}
