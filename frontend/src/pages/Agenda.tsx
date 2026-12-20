import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarPlus, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { Button, IconButton } from "../components/ui/Button";
import { Input, Select } from "../components/ui/Field";
import { ErrorState, Panel, Segmented, Skeleton } from "../components/ui/Display";
import { SessaoDetalheModal } from "../components/sessoes/SessaoDetalheModal";
import { useAcoes } from "../contexts/AcoesContext";
import { useProfissional } from "../contexts/ProfissionalContext";
import { useExpediente, useHorariosLivres, useSessoes } from "../hooks/useApi";
import { mensagemErro } from "../services/http";
import type { Expediente, Sessao, StatusSessao } from "../types/api";
import {
  NOMES_DIAS_CURTOS,
  addDays,
  addMonths,
  agoraMin,
  diaSemanaApi,
  formatDataLonga,
  formatDuracao,
  formatMesAno,
  fromMin,
  hhmm,
  hojeISO,
  parseISODate,
  startOfWeek,
  toISODate,
  toMin,
} from "../utils/date";
import { STATUS_META, STATUS_ORDEM, capitalizar, cx } from "../utils/format";
import { ativa, lacunasLivres, minutosOcupados } from "../utils/stats";

type Vista = "dia" | "semana" | "mes";
const PX_HORA = 60; // altura de 1 hora na grade
const PASSO = 30; // granularidade dos horários clicáveis

export default function Agenda() {
  const [params, setParams] = useSearchParams();
  const vista = (params.get("vista") as Vista) || "semana";
  const cursor = params.get("data") || hojeISO();
  const [detalhe, setDetalhe] = useState<number | null>(null);
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState("");
  const [statusVisiveis, setStatusVisiveis] = useState<StatusSessao[]>(["agendada", "realizada", "falta"]);

  const sessoesQ = useSessoes();
  const expedienteQ = useExpediente();
  const { agendar } = useAcoes();

  const ir = (data: string, v: Vista = vista) => setParams({ vista: v, data }, { replace: true });

  const dCursor = parseISODate(cursor);
  function navegar(dir: -1 | 1) {
    if (vista === "dia") ir(toISODate(addDays(dCursor, dir)));
    else if (vista === "semana") ir(toISODate(addDays(dCursor, 7 * dir)));
    else ir(toISODate(addMonths(dCursor, dir)));
  }

  // Atalhos de teclado: ← → navegam, T volta para hoje
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(alvo.tagName) || document.querySelector("[role=dialog]")) return;
      if (e.key === "ArrowLeft") navegar(-1);
      if (e.key === "ArrowRight") navegar(1);
      if (e.key.toLowerCase() === "t") ir(hojeISO());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const todas = sessoesQ.data ?? [];
  const tipos = useMemo(() => [...new Set(todas.map((s) => s.tipo))].sort(), [todas]);
  const termo = busca.trim().toLowerCase();
  const visiveis = useMemo(
    () =>
      todas.filter(
        (s) =>
          statusVisiveis.includes(s.status) &&
          (!tipo || s.tipo === tipo) &&
          (!termo || (s.aluno_nome ?? "").toLowerCase().includes(termo)),
      ),
    [todas, statusVisiveis, tipo, termo],
  );

  const expPorDia = useMemo(() => {
    const m = new Map<number, Expediente>();
    expedienteQ.data?.forEach((e) => m.set(e.dia_semana, e));
    return m;
  }, [expedienteQ.data]);

  const titulo =
    vista === "dia"
      ? formatDataLonga(cursor)
      : vista === "semana"
        ? tituloSemana(startOfWeek(dCursor))
        : formatMesAno(dCursor);

  const filtrosAtivos =
    !!tipo || !!termo || statusVisiveis.length !== 3 || statusVisiveis.includes("cancelada");

  return (
    <div>
      <PageHeader
        title="Agenda"
        description="Clique num horário livre para agendar. Use ← e → para navegar."
        actions={
          <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => agendar({ data: vista === "mes" ? undefined : cursor })}>
            Novo agendamento
          </Button>
        }
      />

      <Panel bodyClassName="p-0">
        {/* Barra de navegação */}
        <div className="flex flex-col gap-3 border-b border-line px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => ir(hojeISO())}>
              Hoje
            </Button>
            <div className="flex">
              <IconButton label="Anterior" size="sm" onClick={() => navegar(-1)}>
                <ChevronLeft className="size-4" />
              </IconButton>
              <IconButton label="Próximo" size="sm" onClick={() => navegar(1)}>
                <ChevronRight className="size-4" />
              </IconButton>
            </div>
            <h2 className="ml-1 text-[15px] font-semibold tracking-[-0.01em] text-ink">{titulo}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-48">
              <Input
                icon={<Search className="size-4" />}
                placeholder="Filtrar por aluno"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="h-8"
              />
            </div>
            <div className="w-40">
              <Select value={tipo} onChange={(e) => setTipo(e.target.value)} className="h-8" aria-label="Tipo de sessão">
                <option value="">Todos os tipos</option>
                {tipos.map((t) => (
                  <option key={t} value={t}>
                    {capitalizar(t)}
                  </option>
                ))}
              </Select>
            </div>
            <Segmented
              label="Visualização"
              value={vista}
              onChange={(v) => ir(cursor, v)}
              options={[
                { value: "dia", label: "Dia" },
                { value: "semana", label: "Semana" },
                { value: "mes", label: "Mês" },
              ]}
            />
          </div>
        </div>

        {/* Filtro de status */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-4 py-2.5">
          {STATUS_ORDEM.map((st) => {
            const on = statusVisiveis.includes(st);
            return (
              <button
                key={st}
                aria-pressed={on}
                onClick={() => setStatusVisiveis((v) => (on ? v.filter((x) => x !== st) : [...v, st]))}
                className={cx(
                  "flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors",
                  on ? "border-line-strong bg-surface text-ink" : "border-transparent text-faint hover:text-muted",
                )}
              >
                <span className={cx("size-2 rounded-full", on ? STATUS_META[st].dot : "bg-line-strong")} />
                {STATUS_META[st].label}
              </button>
            );
          })}
          <span className="ml-auto flex items-center gap-3 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <span className="free-stripes size-3 rounded-sm border border-dashed border-emerald/50" /> Livre
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3 rounded-sm bg-sunken" /> Fora do expediente
            </span>
            {filtrosAtivos && (
              <button
                onClick={() => {
                  setBusca("");
                  setTipo("");
                  setStatusVisiveis(["agendada", "realizada", "falta"]);
                }}
                className="flex items-center gap-1 font-medium text-navy hover:underline"
              >
                <X className="size-3" /> Limpar filtros
              </button>
            )}
          </span>
        </div>

        {sessoesQ.isError ? (
          <ErrorState message={mensagemErro(sessoesQ.error)} onRetry={() => sessoesQ.refetch()} />
        ) : sessoesQ.isLoading || expedienteQ.isLoading ? (
          <div className="p-4">
            <Skeleton className="h-[480px] w-full" />
          </div>
        ) : vista === "mes" ? (
          <VistaMes
            cursor={dCursor}
            sessoes={visiveis}
            todas={todas}
            expPorDia={expPorDia}
            onDia={(d) => ir(d, "dia")}
          />
        ) : (
          <div className={cx(vista === "dia" && "grid lg:grid-cols-[minmax(0,1fr)_300px]")}>
            <Grade
              dias={vista === "dia" ? [cursor] : Array.from({ length: 7 }, (_, i) => toISODate(addDays(startOfWeek(dCursor), i)))}
              sessoes={visiveis}
              todas={todas}
              expPorDia={expPorDia}
              onLivre={(data, hora) => agendar({ data, hora_inicio: hora })}
              onSessao={(s) => setDetalhe(s.id)}
              onCabecalho={(d) => ir(d, "dia")}
            />
            {vista === "dia" && <PainelDia data={cursor} todas={todas} exp={expPorDia.get(diaSemanaApi(dCursor))} />}
          </div>
        )}
      </Panel>

      <SessaoDetalheModal sessaoId={detalhe} onClose={() => setDetalhe(null)} />
    </div>
  );
}

function tituloSemana(seg: Date) {
  const dom = addDays(seg, 6);
  const f = (d: Date, mes: boolean) =>
    d.toLocaleDateString("pt-BR", mes ? { day: "numeric", month: "short" } : { day: "numeric" }).replace(".", "");
  return seg.getMonth() === dom.getMonth()
    ? `${f(seg, false)} a ${f(dom, true)} de ${dom.getFullYear()}`
    : `${f(seg, true)} a ${f(dom, true)} de ${dom.getFullYear()}`;
}

/* ---------------- Grade de dia/semana ---------------- */

function Grade({
  dias,
  sessoes,
  todas,
  expPorDia,
  onLivre,
  onSessao,
  onCabecalho,
}: {
  dias: string[];
  sessoes: Sessao[];
  todas: Sessao[];
  expPorDia: Map<number, Expediente>;
  onLivre: (data: string, hora: string) => void;
  onSessao: (s: Sessao) => void;
  onCabecalho: (d: string) => void;
}) {
  const hoje = hojeISO();
  const [agora, setAgora] = useState(agoraMin());
  useEffect(() => {
    const t = setInterval(() => setAgora(agoraMin()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Faixa de horas: do menor início ao maior fim do expediente (e das sessões fora dele)
  const exps = dias.map((d) => expPorDia.get(diaSemanaApi(parseISODate(d))));
  const doPeriodo = sessoes.filter((s) => dias.includes(s.data));
  const inicios = [...exps.filter(Boolean).map((e) => toMin(hhmm(e!.inicio))), ...doPeriodo.map((s) => toMin(s.hora_inicio))];
  const fins = [...exps.filter(Boolean).map((e) => toMin(hhmm(e!.fim))), ...doPeriodo.map((s) => toMin(s.hora_fim))];
  const ini = inicios.length ? Math.floor(Math.min(...inicios) / 60) * 60 : 7 * 60;
  const fim = fins.length ? Math.ceil(Math.max(...fins) / 60) * 60 : 19 * 60;
  const horas = Array.from({ length: (fim - ini) / 60 }, (_, i) => ini + i * 60);
  const y = (m: number) => ((m - ini) / 60) * PX_HORA;
  const semana = dias.length > 1;

  return (
    <div className="overflow-x-auto">
      <div className={cx(semana && "min-w-[860px]")}>
        {/* Cabeçalho dos dias */}
        <div className="sticky top-0 z-20 grid border-b border-line bg-surface" style={{ gridTemplateColumns: `56px repeat(${dias.length}, minmax(0,1fr))` }}>
          <div />
          {dias.map((d, i) => {
            const dt = parseISODate(d);
            const eHoje = d === hoje;
            const exp = exps[i];
            const doDia = todas.filter((s) => s.data === d && ativa(s));
            return (
              <button
                key={d}
                onClick={() => onCabecalho(d)}
                disabled={!semana}
                className={cx("flex flex-col items-start border-l border-line px-3 py-2 text-left", semana && "hover:bg-canvas")}
              >
                <span className={cx("text-xs font-medium", eHoje ? "text-navy" : "text-muted")}>
                  {NOMES_DIAS_CURTOS[diaSemanaApi(dt)]}
                </span>
                <span className="flex items-baseline gap-2">
                  <span
                    className={cx(
                      "tnum text-lg font-semibold leading-tight tracking-tight",
                      eHoje ? "flex size-7 items-center justify-center rounded-full bg-navy text-[15px] text-white" : "text-ink",
                    )}
                  >
                    {dt.getDate()}
                  </span>
                  <span className="text-[11.5px] text-muted">
                    {exp ? `${doDia.length} ${doDia.length === 1 ? "sessão" : "sessões"}` : "Fechado"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Corpo */}
        <div className="relative grid" style={{ gridTemplateColumns: `56px repeat(${dias.length}, minmax(0,1fr))` }}>
          <div className="relative" style={{ height: y(fim) }}>
            {horas.map((h) => (
              <span key={h} className="tnum absolute right-2 -translate-y-1/2 text-[11px] text-faint" style={{ top: y(h) }}>
                {h === ini ? "" : fromMin(h)}
              </span>
            ))}
          </div>

          {dias.map((d, i) => {
            const exp = exps[i];
            const expIni = exp ? toMin(hhmm(exp.inicio)) : null;
            const expFim = exp ? toMin(hhmm(exp.fim)) : null;
            const ocupadas = todas.filter((s) => s.data === d && ativa(s));
            const daColuna = sessoes.filter((s) => s.data === d);
            const passadoAte = d < hoje ? Infinity : d === hoje ? agora : -1;
            const celulas: number[] = [];
            for (let m = ini; m < fim; m += PASSO) celulas.push(m);

            return (
              <div key={d} className="relative border-l border-line" style={{ height: y(fim) }}>
                {/* linhas de hora */}
                {horas.map((h) => (
                  <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line/70" style={{ top: y(h) }} />
                ))}

                {/* células de 30 min */}
                {celulas.map((m) => {
                  const dentro = expIni !== null && m >= expIni && m + PASSO <= expFim!;
                  const ocupada = ocupadas.some((s) => toMin(s.hora_inicio) < m + PASSO && toMin(s.hora_fim) > m);
                  const passada = m < passadoAte;
                  const livre = dentro && !ocupada && !passada;
                  if (!dentro) {
                    return <div key={m} className="absolute inset-x-0 bg-sunken/70" style={{ top: y(m), height: (PASSO / 60) * PX_HORA }} />;
                  }
                  if (!livre) return null;
                  return (
                    <button
                      key={m}
                      onClick={() => onLivre(d, fromMin(m))}
                      className="free-stripes group absolute inset-x-1 flex items-center justify-center rounded-[5px] border border-dashed border-transparent text-[11px] font-medium text-emerald-700 transition-colors hover:border-emerald/60 hover:bg-emerald-50"
                      style={{ top: y(m) + 1, height: (PASSO / 60) * PX_HORA - 2 }}
                      title={`Agendar ${formatDataLonga(d)} às ${fromMin(m)}`}
                    >
                      <span className="opacity-0 transition-opacity group-hover:opacity-100">+ {fromMin(m)}</span>
                    </button>
                  );
                })}

                {/* sessões */}
                {daColuna.map((s) => {
                  const a = toMin(s.hora_inicio);
                  const b = toMin(s.hora_fim);
                  const altura = Math.max(y(b) - y(a) - 2, 18);
                  const cancelada = s.status === "cancelada";
                  return (
                    <button
                      key={s.id}
                      onClick={() => onSessao(s)}
                      className={cx(
                        "absolute overflow-hidden rounded-md border px-2 py-1 text-left shadow-[var(--shadow-panel)] transition-[transform,box-shadow] hover:z-10 hover:-translate-y-px hover:shadow-[var(--shadow-pop)]",
                        STATUS_META[s.status].bloco,
                        cancelada ? "right-1 w-[42%] opacity-80" : "inset-x-1",
                      )}
                      style={{ top: y(a) + 1, height: altura }}
                      title={`${s.aluno_nome}, ${s.hora_inicio}–${s.hora_fim}, ${capitalizar(s.tipo)} (${STATUS_META[s.status].label})`}
                    >
                      <p className="truncate text-[12px] font-semibold leading-tight">{s.aluno_nome}</p>
                      {altura > 34 && (
                        <p className="tnum truncate text-[11px] leading-tight opacity-75">
                          {s.hora_inicio}–{s.hora_fim}
                          {altura > 50 ? `, ${capitalizar(s.tipo)}` : ""}
                        </p>
                      )}
                    </button>
                  );
                })}

                {/* linha do agora */}
                {d === hoje && agora > ini && agora < fim && (
                  <div className="pointer-events-none absolute inset-x-0 z-10 h-px bg-emerald" style={{ top: y(agora) }}>
                    <span className="absolute -left-1 -top-1 size-2 rounded-full bg-emerald" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Painel lateral da visão diária ---------------- */

function PainelDia({ data, todas, exp }: { data: string; todas: Sessao[]; exp?: Expediente }) {
  const { preferencias } = useProfissional();
  const [duracao, setDuracao] = useState(preferencias.duracaoPadrao);
  const livres = useHorariosLivres(data, duracao, 30, !!exp);
  const { agendar } = useAcoes();
  const doDia = todas.filter((s) => s.data === data);
  const ocupado = minutosOcupados(doDia);
  const total = exp ? toMin(hhmm(exp.fim)) - toMin(hhmm(exp.inicio)) : 0;
  const lacunas = exp ? lacunasLivres({ inicio: hhmm(exp.inicio), fim: hhmm(exp.fim) }, doDia) : [];

  return (
    <aside className="border-t border-line p-4 lg:border-l lg:border-t-0">
      <h3 className="text-sm font-semibold text-ink">Resumo do dia</h3>
      {exp ? (
        <>
          <p className="tnum mt-0.5 text-[13px] text-muted">
            Expediente {hhmm(exp.inicio)}–{hhmm(exp.fim)}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {(["agendada", "realizada", "falta"] as const).map((st) => (
              <div key={st} className="rounded-lg border border-line px-2 py-2.5">
                <p className="tnum text-lg font-semibold text-ink">{doDia.filter((s) => s.status === st).length}</p>
                <p className="text-[11.5px] text-muted">{STATUS_META[st].label}s</p>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-xs text-muted">
              <span>Ocupação</span>
              <span className="tnum">
                {formatDuracao(ocupado)} de {formatDuracao(total)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken">
              <div className="h-full rounded-full bg-navy" style={{ width: `${total ? Math.min(100, (ocupado / total) * 100) : 0}%` }} />
            </div>
            {lacunas.length > 0 && (
              <p className="mt-2 text-xs text-muted">
                Maior intervalo livre: {formatDuracao(Math.max(...lacunas.map((l) => l.minutos)))}
              </p>
            )}
          </div>

          <div className="mt-6 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Horários livres</h3>
            <select
              value={duracao}
              onChange={(e) => setDuracao(Number(e.target.value))}
              className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs text-ink-2"
              aria-label="Duração da sessão"
            >
              {[30, 45, 60, 90].map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
          </div>
          <div className="mt-3">
            {livres.isLoading ? (
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 8 }, (_, i) => (
                  <Skeleton key={i} className="h-8 w-14" />
                ))}
              </div>
            ) : livres.isError ? (
              <p className="text-[13px] text-rose">{mensagemErro(livres.error)}</p>
            ) : livres.data?.horarios_livres.length ? (
              <div className="flex flex-wrap gap-1.5">
                {livres.data.horarios_livres.map((h) => (
                  <button
                    key={h.inicio}
                    onClick={() => agendar({ data, hora_inicio: h.inicio })}
                    className="tnum h-8 rounded-md border border-line bg-surface px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:border-emerald hover:bg-emerald-50 hover:text-emerald-700"
                  >
                    {h.inicio}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-muted">Nenhum horário livre de {duracao} minutos.</p>
            )}
          </div>
        </>
      ) : (
        <p className="mt-1 text-[13px] text-muted">Sem expediente neste dia da semana.</p>
      )}
    </aside>
  );
}

/* ---------------- Visão mensal ---------------- */

function VistaMes({
  cursor,
  sessoes,
  todas,
  expPorDia,
  onDia,
}: {
  cursor: Date;
  sessoes: Sessao[];
  todas: Sessao[];
  expPorDia: Map<number, Expediente>;
  onDia: (d: string) => void;
}) {
  const hoje = hojeISO();
  const primeiro = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const inicio = startOfWeek(primeiro);
  const dias = Array.from({ length: 42 }, (_, i) => addDays(inicio, i));
  const semanas = dias[35].getMonth() !== cursor.getMonth() ? dias.slice(0, 35) : dias;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px]">
        <div className="grid grid-cols-7 border-b border-line">
          {NOMES_DIAS_CURTOS.map((n) => (
            <div key={n} className="px-3 py-2 text-xs font-medium text-muted">
              {n}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {semanas.map((d) => {
            const iso = toISODate(d);
            const doMes = d.getMonth() === cursor.getMonth();
            const exp = expPorDia.get(diaSemanaApi(d));
            const doDia = sessoes.filter((s) => s.data === iso).sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
            const ocupado = minutosOcupados(todas.filter((s) => s.data === iso));
            const total = exp ? toMin(hhmm(exp.fim)) - toMin(hhmm(exp.inicio)) : 0;
            const ocup = total ? Math.min(100, (ocupado / total) * 100) : 0;
            return (
              <button
                key={iso}
                onClick={() => onDia(iso)}
                className={cx(
                  "group flex min-h-[116px] flex-col border-b border-r border-line p-2 text-left transition-colors [&:nth-child(7n)]:border-r-0",
                  !exp && "bg-sunken/50",
                  doMes ? "hover:bg-canvas" : "opacity-45",
                )}
              >
                <span
                  className={cx(
                    "tnum mb-1 flex size-6 items-center justify-center rounded-full text-[13px] font-medium",
                    iso === hoje ? "bg-navy text-white" : "text-ink-2",
                  )}
                >
                  {d.getDate()}
                </span>
                <div className="flex-1 space-y-0.5">
                  {doDia.slice(0, 3).map((s) => (
                    <div key={s.id} className="flex items-center gap-1.5 truncate text-[11.5px] text-ink-2">
                      <span className={cx("size-1.5 shrink-0 rounded-full", STATUS_META[s.status].dot)} />
                      <span className="tnum text-muted">{s.hora_inicio}</span>
                      <span className={cx("truncate", s.status === "cancelada" && "line-through")}>{s.aluno_nome?.split(" ")[0]}</span>
                    </div>
                  ))}
                  {doDia.length > 3 && <p className="text-[11px] font-medium text-muted">+{doDia.length - 3} sessões</p>}
                </div>
                {exp && (
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-emerald-100" title={`${Math.round(ocup)}% ocupado`}>
                    <div className="h-full bg-navy" style={{ width: `${ocup}%` }} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
        <p className="px-4 py-2.5 text-xs text-muted">
          A barra de cada dia mostra a ocupação do expediente: azul ocupado, verde livre.
        </p>
      </div>
    </div>
  );
}
