import type { ReactNode } from "react";
import { CalendarCheck2, CalendarX2, ClipboardPen, Scale, UserX } from "lucide-react";
import type { Evolucao, Sessao } from "../../types/api";
import { duracaoMin, formatDataLonga, formatDuracao, formatMesAno, parseISODate } from "../../utils/date";
import { STATUS_META, capitalizar, cx, formatNumero } from "../../utils/format";

export type ItemLinha =
  | { tipo: "evolucao"; data: string; ordem: string; item: Evolucao }
  | { tipo: "sessao"; data: string; ordem: string; item: Sessao };

export function montarLinhaDoTempo(evolucoes: Evolucao[], sessoes: Sessao[]): ItemLinha[] {
  return [
    ...evolucoes.map((e) => ({ tipo: "evolucao" as const, data: e.data, ordem: `${e.data}~${String(e.id).padStart(8, "0")}`, item: e })),
    ...sessoes.map((s) => ({ tipo: "sessao" as const, data: s.data, ordem: `${s.data} ${s.hora_inicio}`, item: s })),
  ].sort((a, b) => b.ordem.localeCompare(a.ordem));
}

/** Linha do tempo vertical, agrupada por mês. */
export function Timeline({ itens, sessoesPorId }: { itens: ItemLinha[]; sessoesPorId?: Map<number, Sessao> }) {
  const grupos: { mes: string; itens: ItemLinha[] }[] = [];
  for (const it of itens) {
    const mes = formatMesAno(parseISODate(it.data));
    const g = grupos[grupos.length - 1];
    if (g?.mes === mes) g.itens.push(it);
    else grupos.push({ mes, itens: [it] });
  }

  return (
    <div className="space-y-6">
      {grupos.map((g) => (
        <div key={g.mes}>
          <h3 className="mb-3 text-[13px] font-semibold text-ink-2">{g.mes}</h3>
          <ol className="relative ml-[15px] space-y-4 border-l border-line pl-6">
            {g.itens.map((it) =>
              it.tipo === "evolucao" ? (
                <ItemEvolucao key={`e${it.item.id}`} e={it.item} sessao={it.item.sessao_id ? sessoesPorId?.get(it.item.sessao_id) : undefined} />
              ) : (
                <ItemSessao key={`s${it.item.id}`} s={it.item} />
              ),
            )}
          </ol>
        </div>
      ))}
    </div>
  );
}

function Marcador({ children, className }: { children: ReactNode; className: string }) {
  return (
    <span
      className={cx(
        "absolute -left-[39px] flex size-[30px] items-center justify-center rounded-full border-4 border-surface [&>svg]:size-3.5",
        className,
      )}
    >
      {children}
    </span>
  );
}

function ItemEvolucao({ e, sessao }: { e: Evolucao; sessao?: Sessao }) {
  const temMedida = e.peso_kg != null || e.gordura_pct != null;
  return (
    <li className="relative">
      <Marcador className="bg-navy text-white">
        <ClipboardPen />
      </Marcador>
      <div className="rounded-[10px] border border-line bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13.5px] font-medium text-ink">Registro de evolução</p>
          <p className="text-xs text-muted">
            {formatDataLonga(e.data)}
            {sessao ? `, sessão das ${sessao.hora_inicio}` : ""}
          </p>
        </div>
        <p className="mt-2 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-2">{e.descricao}</p>
        {temMedida && (
          <div className="mt-3 flex flex-wrap gap-2">
            {e.peso_kg != null && (
              <span className="tnum inline-flex items-center gap-1.5 rounded-md bg-sunken px-2 py-1 text-xs font-medium text-ink-2">
                <Scale className="size-3.5 text-faint" /> {formatNumero(e.peso_kg, 1)} kg
              </span>
            )}
            {e.gordura_pct != null && (
              <span className="tnum inline-flex items-center gap-1.5 rounded-md bg-sunken px-2 py-1 text-xs font-medium text-ink-2">
                {formatNumero(e.gordura_pct, 1)}% de gordura
              </span>
            )}
          </div>
        )}
        {e.observacoes && <p className="mt-3 border-t border-line pt-3 text-[13px] text-muted">{e.observacoes}</p>}
      </div>
    </li>
  );
}

function ItemSessao({ s }: { s: Sessao }) {
  const icone =
    s.status === "realizada" ? <CalendarCheck2 /> : s.status === "falta" ? <UserX /> : s.status === "cancelada" ? <CalendarX2 /> : <CalendarCheck2 />;
  const cor = {
    realizada: "bg-emerald-50 text-emerald-700",
    falta: "bg-amber-50 text-amber",
    cancelada: "bg-sunken text-faint",
    agendada: "bg-navy-50 text-navy-700",
  }[s.status];
  return (
    <li className="relative py-1">
      <Marcador className={cor}>{icone}</Marcador>
      <p className="text-[13.5px] text-ink-2">
        <span className="font-medium text-ink">{capitalizar(s.tipo)}</span>
        <span className="text-muted">
          {" "}
          de {formatDuracao(duracaoMin(s.hora_inicio, s.hora_fim))}, {STATUS_META[s.status].label.toLowerCase()}
        </span>
      </p>
      <p className="tnum text-xs text-muted">
        {formatDataLonga(s.data)}, {s.hora_inicio}–{s.hora_fim}
        {s.observacoes ? `. ${s.observacoes}` : ""}
      </p>
    </li>
  );
}
