import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Download } from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Avatar, EmptyState, ErrorState, Panel, Segmented, Skeleton } from "../components/ui/Display";
import { ChartTooltip, EIXO } from "../components/charts/ChartTooltip";
import { useAlunos, useSessoes } from "../hooks/useApi";
import { useToast } from "../contexts/ToastContext";
import { baixarCsv } from "../utils/arquivo";
import { mensagemErro } from "../services/http";
import { NOMES_DIAS_CURTOS, addDays, diaSemanaApi, duracaoMin, formatData, formatDuracao, hojeISO, parseISODate, toISODate } from "../utils/date";
import { STATUS_META, STATUS_ORDEM, capitalizar, cx, formatPct } from "../utils/format";
import { contarPorTipo, noPeriodo, taxaComparecimento } from "../utils/stats";

type Periodo = "7" | "30" | "90" | "tudo";

export default function Relatorios() {
  const sessoesQ = useSessoes();
  const alunosQ = useAlunos();
  const toast = useToast();
  const [periodo, setPeriodo] = useState<Periodo>("30");

  const hoje = hojeISO();
  const inicio = periodo === "tudo" ? "0000-01-01" : toISODate(addDays(new Date(), -Number(periodo) + 1));

  const r = useMemo(() => {
    const sessoes = noPeriodo(sessoesQ.data ?? [], inicio, hoje);
    const realizadas = sessoes.filter((s) => s.status === "realizada");
    const porStatus = STATUS_ORDEM.map((st) => ({ st, total: sessoes.filter((s) => s.status === st).length }));
    const porDiaSemana = NOMES_DIAS_CURTOS.map((label, i) => ({
      label,
      realizadas: realizadas.filter((s) => diaSemanaApi(parseISODate(s.data)) === i).length,
      faltas: sessoes.filter((s) => s.status === "falta" && diaSemanaApi(parseISODate(s.data)) === i).length,
    }));
    const horas = new Map<number, number>();
    sessoes.filter((s) => s.status !== "cancelada").forEach((s) => {
      const h = Number(s.hora_inicio.slice(0, 2));
      horas.set(h, (horas.get(h) ?? 0) + 1);
    });
    const hMin = Math.min(...horas.keys(), 8);
    const hMax = Math.max(...horas.keys(), 18);
    const porHora = Array.from({ length: hMax - hMin + 1 }, (_, i) => ({ hora: `${hMin + i}h`, total: horas.get(hMin + i) ?? 0 }));

    const alunos = new Map<number, { nome: string; realizadas: number; faltas: number; minutos: number }>();
    sessoes.forEach((s) => {
      const a = alunos.get(s.aluno_id) ?? { nome: s.aluno_nome ?? "?", realizadas: 0, faltas: 0, minutos: 0 };
      if (s.status === "realizada") {
        a.realizadas++;
        a.minutos += duracaoMin(s.hora_inicio, s.hora_fim);
      }
      if (s.status === "falta") a.faltas++;
      alunos.set(s.aluno_id, a);
    });
    const ranking = [...alunos.entries()]
      .map(([id, a]) => ({ id, ...a }))
      .filter((a) => a.realizadas + a.faltas > 0)
      .sort((a, b) => b.realizadas - a.realizadas || a.faltas - b.faltas)
      .slice(0, 8);

    return {
      sessoes,
      total: sessoes.length,
      realizadas: realizadas.length,
      taxa: taxaComparecimento(sessoes),
      canceladas: porStatus.find((p) => p.st === "cancelada")!.total,
      minutos: realizadas.reduce((a, s) => a + duracaoMin(s.hora_inicio, s.hora_fim), 0),
      novos: (alunosQ.data ?? []).filter((a) => a.criado_em.slice(0, 10) >= inicio).length,
      porStatus,
      porDiaSemana,
      porHora,
      porTipo: contarPorTipo(sessoes.filter((s) => s.status !== "cancelada")),
      ranking,
    };
  }, [sessoesQ.data, alunosQ.data, inicio, hoje]);

  function exportarCsv() {
    const cab = ["data", "inicio", "fim", "duracao_min", "aluno", "tipo", "status", "observacoes"];
    const linhas = [...r.sessoes]
      .sort((a, b) => (a.data + a.hora_inicio).localeCompare(b.data + b.hora_inicio))
      .map((s) => [s.data, s.hora_inicio, s.hora_fim, duracaoMin(s.hora_inicio, s.hora_fim), s.aluno_nome ?? "", s.tipo, s.status, s.observacoes ?? ""]);
    baixarCsv([cab, ...linhas], `vitalis-sessoes-${periodo === "tudo" ? "completo" : `${periodo}-dias`}-${hoje}.csv`);
    toast.success("Planilha exportada", `${linhas.length} sessões no arquivo CSV.`);
  }

  const carregando = sessoesQ.isLoading || alunosQ.isLoading;
  const descPeriodo = periodo === "tudo" ? "Todo o histórico" : `De ${formatData(inicio)} até hoje`;

  return (
    <div>
      <PageHeader
        title="Relatórios"
        description={descPeriodo}
        actions={
          <>
            <Segmented
              label="Período"
              value={periodo}
              onChange={setPeriodo}
              options={[
                { value: "7", label: "7 dias" },
                { value: "30", label: "30 dias" },
                { value: "90", label: "90 dias" },
                { value: "tudo", label: "Tudo" },
              ]}
            />
            <Button icon={<Download className="size-4" />} onClick={exportarCsv} disabled={carregando || r.total === 0}>
              Exportar CSV
            </Button>
          </>
        }
      />

      {sessoesQ.isError ? (
        <Panel>
          <ErrorState message={mensagemErro(sessoesQ.error)} onRetry={() => sessoesQ.refetch()} />
        </Panel>
      ) : carregando ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-[12px]" />
          <Skeleton className="h-72 w-full rounded-[12px]" />
        </div>
      ) : r.total === 0 ? (
        <Panel>
          <EmptyState icon={<BarChart3 className="size-5" />} title="Sem sessões no período" description="Escolha um período maior ou agende sessões para gerar relatórios." />
        </Panel>
      ) : (
        <div className="space-y-5">
          {/* Números do período */}
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line shadow-[var(--shadow-panel)] md:grid-cols-3 xl:grid-cols-6">
            <Numero termo="Sessões" valor={r.total} />
            <Numero termo="Realizadas" valor={r.realizadas} />
            <Numero termo="Comparecimento" valor={r.taxa == null ? "—" : formatPct(Math.round(r.taxa))} destaque />
            <Numero termo="Cancelamentos" valor={r.canceladas} />
            <Numero termo="Horas atendidas" valor={formatDuracao(r.minutos)} />
            <Numero termo="Novos cadastros" valor={r.novos} />
          </dl>

          {/* Distribuição por status */}
          <Panel title="Sessões por status">
            <div className="flex h-3 overflow-hidden rounded-full bg-sunken">
              {r.porStatus.map((p) =>
                p.total ? (
                  <div key={p.st} className={cx("h-full", STATUS_META[p.st].dot)} style={{ width: `${(p.total / r.total) * 100}%` }} title={`${STATUS_META[p.st].label}: ${p.total}`} />
                ) : null,
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[13px]">
              {r.porStatus.map((p) => (
                <span key={p.st} className="flex items-center gap-2 text-ink-2">
                  <span className={cx("size-2.5 rounded-sm", STATUS_META[p.st].dot)} />
                  {STATUS_META[p.st].label}
                  <span className="tnum font-medium text-ink">{p.total}</span>
                  <span className="tnum text-muted">{Math.round((p.total / r.total) * 100)}%</span>
                </span>
              ))}
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Panel title="Dias da semana" description="Presenças e faltas por dia">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={r.porDiaSemana} barGap={2} margin={{ top: 4, right: 0, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEF2F6" />
                    <XAxis dataKey="label" {...EIXO} />
                    <YAxis {...EIXO} allowDecimals={false} />
                    <Tooltip cursor={{ fill: "#F1F5F9" }} content={<ChartTooltip />} />
                    <Bar dataKey="realizadas" name="Realizadas" fill="#059669" radius={[3, 3, 0, 0]} barSize={14} />
                    <Bar dataKey="faltas" name="Faltas" fill="#F59E0B" radius={[3, 3, 0, 0]} barSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Horários mais procurados" description="Sessões por hora de início">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={r.porHora} margin={{ top: 4, right: 0, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEF2F6" />
                    <XAxis dataKey="hora" {...EIXO} interval={0} fontSize={11} />
                    <YAxis {...EIXO} allowDecimals={false} />
                    <Tooltip cursor={{ fill: "#F1F5F9" }} content={<ChartTooltip />} />
                    <Bar dataKey="total" name="Sessões" fill="#0F2747" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <Panel title="Tipos de atendimento">
              <ul className="space-y-3">
                {r.porTipo.map((t) => {
                  const max = r.porTipo[0].total;
                  return (
                    <li key={t.tipo}>
                      <div className="flex justify-between text-[13px]">
                        <span className="text-ink-2">{capitalizar(t.tipo)}</span>
                        <span className="tnum font-medium text-ink">{t.total}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken">
                        <div className="h-full rounded-full bg-navy-500" style={{ width: `${(t.total / max) * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>

            <Panel title="Alunos mais assíduos" description="Ordenados por sessões realizadas">
              {r.ranking.length === 0 ? (
                <p className="text-[13px] text-muted">Nenhuma presença ou falta registrada no período.</p>
              ) : (
                <table className="w-full text-[13.5px]">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th className="pb-2 font-medium">Aluno</th>
                      <th className="pb-2 text-right font-medium">Realizadas</th>
                      <th className="pb-2 text-right font-medium">Faltas</th>
                      <th className="pb-2 text-right font-medium">Presença</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {r.ranking.map((a) => {
                      const t = (a.realizadas / (a.realizadas + a.faltas)) * 100;
                      return (
                        <tr key={a.id}>
                          <td className="py-2">
                            <Link to={`/alunos/${a.id}`} className="flex items-center gap-2.5 font-medium text-ink hover:text-navy">
                              <Avatar nome={a.nome} id={a.id} size="sm" />
                              <span className="truncate">{a.nome}</span>
                            </Link>
                          </td>
                          <td className="tnum py-2 text-right text-ink">{a.realizadas}</td>
                          <td className="tnum py-2 text-right text-muted">{a.faltas}</td>
                          <td className={cx("tnum py-2 text-right font-medium", t >= 80 ? "text-emerald-700" : t < 60 ? "text-amber" : "text-ink-2")}>
                            {formatPct(Math.round(t))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

function Numero({ termo, valor, destaque }: { termo: string; valor: string | number; destaque?: boolean }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="text-xs text-muted">{termo}</dt>
      <dd className={cx("tnum mt-1 text-2xl font-semibold tracking-[-0.02em]", destaque ? "text-emerald-700" : "text-ink")}>{valor}</dd>
    </div>
  );
}
