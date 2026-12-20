import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarX2, Plus } from "lucide-react";
import type { Expediente, Sessao } from "../../types/api";
import { agoraMin, formatDuracao, fromMin, hhmm, toMin } from "../../utils/date";
import { STATUS_META, cx } from "../../utils/format";
import { lacunasLivres } from "../../utils/stats";
import { useAcoes } from "../../contexts/AcoesContext";
import { Skeleton } from "../ui/Display";

/**
 * Faixa "Seu dia": o expediente de hoje como uma linha do tempo horizontal.
 * Sessões aparecem como blocos; intervalos livres podem ser clicados para agendar.
 */
export function SeuDia({
  data,
  expediente,
  sessoes,
  loading,
}: {
  data: string;
  expediente: Expediente | null | undefined;
  sessoes: Sessao[];
  loading: boolean;
}) {
  const navigate = useNavigate();
  const { agendar } = useAcoes();
  const [agora, setAgora] = useState(agoraMin());

  useEffect(() => {
    const t = setInterval(() => setAgora(agoraMin()), 60_000);
    return () => clearInterval(t);
  }, []);

  const doDia = useMemo(
    () => sessoes.filter((s) => s.status !== "cancelada").sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio)),
    [sessoes],
  );

  if (loading) {
    return (
      <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-5 shadow-[var(--shadow-panel)]">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-6 h-16 w-full rounded-lg" />
      </div>
    );
  }

  if (!expediente) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-[var(--radius-panel)] border border-line bg-surface p-5 shadow-[var(--shadow-panel)] sm:flex-row sm:items-center">
        <span className="flex size-10 items-center justify-center rounded-full border border-line bg-canvas text-muted">
          <CalendarX2 className="size-5" />
        </span>
        <div className="flex-1">
          <p className="text-sm font-medium text-ink">Hoje não há expediente</p>
          <p className="text-[13px] text-muted">Sem horário de atendimento configurado para este dia da semana.</p>
        </div>
        <Link to="/configuracoes" className="text-[13px] font-medium text-navy hover:underline">
          Ajustar expediente
        </Link>
      </div>
    );
  }

  const ini = toMin(hhmm(expediente.inicio));
  const fim = toMin(hhmm(expediente.fim));
  const total = fim - ini;
  const pct = (m: number) => ((m - ini) / total) * 100;
  const lacunas = lacunasLivres({ inicio: hhmm(expediente.inicio), fim: hhmm(expediente.fim) }, doDia);
  const livresDaquiPraFrente = lacunas.reduce((acc, l) => {
    const a = Math.max(toMin(l.inicio), agora);
    return acc + Math.max(0, toMin(l.fim) - a);
  }, 0);
  const restantes = doDia.filter((s) => s.status === "agendada" && toMin(s.hora_fim) > agora).length;
  const horas: number[] = [];
  for (let h = Math.ceil(ini / 60) * 60; h <= fim; h += 60) horas.push(h);
  const agoraDentro = agora > ini && agora < fim;

  return (
    <section className="rounded-[var(--radius-panel)] border border-line bg-surface shadow-[var(--shadow-panel)]">
      <header className="flex flex-wrap items-end justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Seu dia</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            {agora >= fim ? (
              <>
                Expediente encerrado: {doDia.length} {doDia.length === 1 ? "sessão" : "sessões"} hoje,{" "}
                {doDia.filter((s) => s.status === "realizada").length} com presença registrada
              </>
            ) : (
              <>
                {restantes === 0
                  ? "Nenhuma sessão pela frente"
                  : `${restantes} ${restantes === 1 ? "sessão pela frente" : "sessões pela frente"}`}
                {", "}
                {livresDaquiPraFrente > 0 ? (
                  <>
                    <span className="font-medium text-emerald-700">{formatDuracao(livresDaquiPraFrente)} livres</span> até{" "}
                    {hhmm(expediente.fim)}
                  </>
                ) : (
                  "agenda cheia até o fim do expediente"
                )}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-muted">
          <span className="hidden items-center gap-1.5 sm:flex">
            <span className="size-2.5 rounded-sm bg-navy" /> Agendada
          </span>
          <span className="hidden items-center gap-1.5 sm:flex">
            <span className="size-2.5 rounded-sm border border-emerald-100 bg-emerald-50" /> Realizada
          </span>
          <span className="hidden items-center gap-1.5 sm:flex">
            <span className="free-stripes size-2.5 rounded-sm border border-dashed border-emerald/50" /> Livre
          </span>
          <Link to="/agenda" className="font-medium text-navy hover:underline">
            Abrir agenda
          </Link>
        </div>
      </header>

      <div className="overflow-x-auto px-5 pb-5 pt-6">
        <div className="relative min-w-[720px]">
          <div className="relative h-[72px] rounded-lg bg-canvas ring-1 ring-inset ring-line">
            {lacunas.map((l) => {
              const a = toMin(l.inicio);
              const b = toMin(l.fim);
              const passada = b <= agora;
              const inicioClicavel = Math.max(a, Math.ceil(agora / 15) * 15);
              const clicavel = !passada && b - inicioClicavel >= 15;
              return (
                <button
                  key={l.inicio}
                  type="button"
                  disabled={!clicavel}
                  onClick={() => agendar({ data, hora_inicio: fromMin(clicavel && a < agora ? inicioClicavel : a) })}
                  className={cx(
                    "group absolute inset-y-1.5 flex items-center justify-center rounded-md border border-dashed text-[11.5px] font-medium transition-colors",
                    clicavel
                      ? "free-stripes border-emerald/40 text-emerald-700 hover:border-emerald hover:bg-emerald-50"
                      : "border-transparent text-faint",
                  )}
                  style={{ left: `calc(${pct(a)}% + 2px)`, width: `calc(${pct(b) - pct(a)}% - 4px)` }}
                  title={clicavel ? `Agendar a partir de ${fromMin(a < agora ? inicioClicavel : a)}` : "Horário já passou"}
                >
                  {clicavel && b - a >= 40 && (
                    <span className="flex items-center gap-1 truncate px-1">
                      <Plus className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
                      {formatDuracao(l.minutos)}
                    </span>
                  )}
                </button>
              );
            })}

            {doDia.map((s) => {
              const a = toMin(s.hora_inicio);
              const b = toMin(s.hora_fim);
              const larg = pct(b) - pct(a);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => navigate(`/alunos/${s.aluno_id}`)}
                  title={`${s.aluno_nome}, ${s.hora_inicio}–${s.hora_fim} (${STATUS_META[s.status].label})`}
                  className={cx(
                    "absolute inset-y-1.5 overflow-hidden rounded-md border px-2 text-left transition-transform hover:-translate-y-px",
                    STATUS_META[s.status].bloco,
                    s.status === "agendada" && b <= agora && "opacity-70",
                  )}
                  style={{ left: `calc(${pct(a)}% + 2px)`, width: `calc(${larg}% - 4px)` }}
                >
                  <span className="tnum block truncate pt-2 text-[11px] opacity-75">{s.hora_inicio}</span>
                  <span className="block truncate text-[12.5px] font-medium">{s.aluno_nome?.split(" ")[0]}</span>
                </button>
              );
            })}

            {agoraDentro && (
              <div className="pointer-events-none absolute -inset-y-2 z-10 w-px bg-emerald" style={{ left: `${pct(agora)}%` }}>
                <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-emerald ring-2 ring-surface" />
              </div>
            )}
          </div>

          <div className="relative mt-2 h-4">
            {horas.map((h) => (
              <span
                key={h}
                className="tnum absolute -translate-x-1/2 text-[11px] text-faint"
                style={{ left: `${pct(h)}%` }}
              >
                {fromMin(h)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
