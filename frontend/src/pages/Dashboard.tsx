import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CalendarCheck2, CalendarPlus, CircleHelp, Clock3, Search, UserCheck, Users } from "lucide-react";
import { Button } from "../components/ui/Button";
import { EmptyState, ErrorState, Panel, Segmented, Skeleton, SkeletonRows } from "../components/ui/Display";
import { KpiCard } from "../components/dashboard/KpiCard";
import { SeuDia } from "../components/dashboard/SeuDia";
import { Sparkline } from "../components/charts/Sparkline";
import { CORES_GRAFICO, ChartTooltip, EIXO, Legenda } from "../components/charts/ChartTooltip";
import { SessaoLinha } from "../components/sessoes/SessaoLinha";
import { useAlunos, useExpediente, useHorariosLivres, useSessoes } from "../hooks/useApi";
import { useAcoes } from "../contexts/AcoesContext";
import { useProfissional } from "../contexts/ProfissionalContext";
import { useAbrirBusca, useAlternarAssistente } from "../layouts/AppLayout";
import { mensagemErro } from "../services/http";
import {
  addDays,
  agoraMin,
  diaSemanaApi,
  formatDataLonga,
  hhmm,
  hojeISO,
  startOfWeek,
  toISODate,
  toMin,
  NOMES_DIAS,
} from "../utils/date";
import { capitalizar, formatNumero, formatPct } from "../utils/format";
import {
  ativa,
  contarPorTipo,
  crescimentoAlunos,
  minutosOcupados,
  noPeriodo,
  sessoesPorDiaDaSemana,
  taxaComparecimento,
} from "../utils/stats";

export default function Dashboard() {
  const { profissional, preferencias } = useProfissional();
  const { agendar } = useAcoes();
  const abrirBusca = useAbrirBusca();
  const alternarAssistente = useAlternarAssistente();
  const hoje = hojeISO();
  const dHoje = new Date();

  const alunosQ = useAlunos();
  const sessoesQ = useSessoes();
  const expedienteQ = useExpediente();
  const livresQ = useHorariosLivres(hoje, preferencias.duracaoPadrao, preferencias.duracaoPadrao);

  const alunos = alunosQ.data ?? [];
  const sessoes = sessoesQ.data ?? [];
  const expHoje = expedienteQ.data?.find((e) => e.dia_semana === diaSemanaApi(dHoje)) ?? null;

  const [semana, setSemana] = useState<"atual" | "anterior">("atual");

  const m = useMemo(() => {
    const ativos = alunos.filter((a) => a.ativo);
    const mesAtual = hoje.slice(0, 7);
    const mesAnterior = toISODate(new Date(dHoje.getFullYear(), dHoje.getMonth() - 1, 1)).slice(0, 7);
    const novosMes = alunos.filter((a) => a.criado_em.startsWith(mesAtual)).length;
    const novosMesAnterior = alunos.filter((a) => a.criado_em.startsWith(mesAnterior)).length;

    const sessoesHoje = sessoes.filter((s) => s.data === hoje);
    const hojeAtivas = sessoesHoje.filter(ativa);
    const mesmoDiaSemanaPassada = toISODate(addDays(dHoje, -7));
    const semanaPassadaAtivas = sessoes.filter((s) => s.data === mesmoDiaSemanaPassada && ativa(s)).length;
    const ultimos14 = Array.from({ length: 14 }, (_, i) => {
      const d = toISODate(addDays(dHoje, i - 13));
      return sessoes.filter((s) => s.data === d && ativa(s)).length;
    });

    const ini30 = toISODate(addDays(dHoje, -29));
    const ini60 = toISODate(addDays(dHoje, -59));
    const fim60 = toISODate(addDays(dHoje, -30));
    const taxa30 = taxaComparecimento(noPeriodo(sessoes, ini30, hoje));
    const taxaAnt = taxaComparecimento(noPeriodo(sessoes, ini60, fim60));
    const taxasSemanais = Array.from({ length: 8 }, (_, i) => {
      const seg = startOfWeek(addDays(dHoje, -7 * (7 - i)));
      return taxaComparecimento(noPeriodo(sessoes, toISODate(seg), toISODate(addDays(seg, 6)))) ?? 0;
    });

    const ocupado = minutosOcupados(sessoesHoje);
    const totalExp = expHoje ? toMin(hhmm(expHoje.fim)) - toMin(hhmm(expHoje.inicio)) : 0;

    const agora = agoraMin();
    const proximas = sessoes
      .filter((s) => s.status === "agendada" && (s.data > hoje || (s.data === hoje && toMin(s.hora_fim) > agora)))
      .sort((a, b) => (a.data + a.hora_inicio).localeCompare(b.data + b.hora_inicio))
      .slice(0, 6);
    // Sessões de hoje que já terminaram e ainda esperam presença/falta
    const pendentesHoje = sessoes.filter(
      (s) => s.status === "agendada" && (s.data < hoje || (s.data === hoje && toMin(s.hora_fim) <= agora)),
    );

    return {
      ativos: ativos.length,
      novosMes,
      novosMesAnterior,
      sessoesHoje,
      hojeAtivas: hojeAtivas.length,
      semanaPassadaAtivas,
      ultimos14,
      taxa30,
      taxaAnt,
      taxasSemanais,
      ocupacao: totalExp ? Math.round((ocupado / totalExp) * 100) : 0,
      proximas,
      pendentesHoje,
      crescimento: crescimentoAlunos(alunos, 6),
      porTipo: contarPorTipo(noPeriodo(sessoes, ini30, toISODate(addDays(dHoje, 30))).filter(ativa)),
    };
  }, [alunos, sessoes, hoje, expHoje]); // eslint-disable-line react-hooks/exhaustive-deps

  const segunda = startOfWeek(semana === "atual" ? dHoje : addDays(dHoje, -7));
  const porDia = sessoesPorDiaDaSemana(sessoes, segunda);
  const totalSemana = porDia.reduce((a, d) => a + d.realizada + d.agendada + d.falta, 0);

  // Arredonda antes de comparar, para não mostrar "-0 p.p." como queda
  const variacaoTaxa = m.taxa30 != null && m.taxaAnt != null ? Math.round(m.taxa30 - m.taxaAnt) || 0 : null;
  const carregando = alunosQ.isLoading || sessoesQ.isLoading;
  const erro = alunosQ.error || sessoesQ.error;
  const livresHoje = livresQ.data?.horarios_livres.length ?? 0;

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-[13px] font-medium text-muted">{formatDataLonga(dHoje)}</p>
          <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink">
            {saudacaoCompleta(profissional?.nome)}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={abrirBusca}
            className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-faint transition-colors hover:border-line-strong md:w-64 md:flex-none"
          >
            <Search className="size-4" />
            <span className="min-w-0 flex-1 truncate text-left">Buscar aluno</span>
            <kbd className="hidden rounded border border-line px-1.5 text-[11px] text-muted sm:inline">Ctrl K</kbd>
          </button>
          <Button
            aria-label="Ajuda"
            icon={<CircleHelp className="size-4" />}
            onClick={alternarAssistente}
          >
            <span className="hidden sm:inline">Ajuda</span>
          </Button>
          <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => agendar()}>
            Novo agendamento
          </Button>
        </div>
      </div>

      {erro ? (
        <Panel>
          <ErrorState
            message={mensagemErro(erro)}
            onRetry={() => {
              alunosQ.refetch();
              sessoesQ.refetch();
            }}
          />
        </Panel>
      ) : (
        <>
          <SeuDia
            data={hoje}
            expediente={expHoje}
            sessoes={m.sessoesHoje}
            loading={expedienteQ.isLoading || sessoesQ.isLoading}
          />

          {/* Indicadores */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Alunos ativos"
              icon={<Users />}
              loading={carregando}
              value={formatNumero(m.ativos)}
              delta={m.novosMes - m.novosMesAnterior}
              deltaLabel={`${m.novosMes} ${m.novosMes === 1 ? "novo" : "novos"}`}
              footer={`este mês, ${m.novosMesAnterior} no anterior`}
              chart={<Sparkline values={m.crescimento.map((c) => c.total)} />}
            />
            <KpiCard
              label="Sessões hoje"
              icon={<CalendarCheck2 />}
              loading={carregando}
              value={m.hojeAtivas}
              delta={m.hojeAtivas - m.semanaPassadaAtivas}
              deltaLabel={`${m.hojeAtivas - m.semanaPassadaAtivas >= 0 ? "+" : ""}${m.hojeAtivas - m.semanaPassadaAtivas}`}
              footer={`vs. ${NOMES_DIAS[diaSemanaApi(dHoje)].toLowerCase()} passada`}
              chart={<Sparkline values={m.ultimos14} />}
            />
            <KpiCard
              label="Horários livres hoje"
              icon={<Clock3 />}
              loading={livresQ.isLoading || carregando}
              value={livresQ.isError ? "—" : livresHoje}
              footer={
                livresQ.data?.expediente
                  ? `de ${preferencias.duracaoPadrao} min, agenda ${m.ocupacao}% ocupada`
                  : "sem expediente hoje"
              }
              chart={
                livresQ.data?.expediente ? (
                  <div className="mb-1 h-1.5 w-24 overflow-hidden rounded-full bg-sunken" title={`${m.ocupacao}% ocupado`}>
                    <div className="h-full rounded-full bg-navy" style={{ width: `${m.ocupacao}%` }} />
                  </div>
                ) : undefined
              }
            />
            <KpiCard
              label="Taxa de comparecimento"
              icon={<UserCheck />}
              loading={carregando}
              value={m.taxa30 == null ? "—" : formatPct(Math.round(m.taxa30))}
              delta={variacaoTaxa}
              deltaLabel={
                variacaoTaxa != null ? `${variacaoTaxa >= 0 ? "+" : ""}${variacaoTaxa} p.p.` : undefined
              }
              footer={m.taxa30 == null ? "sem presenças ou faltas em 30 dias" : "últimos 30 dias"}
              chart={m.taxa30 != null ? <Sparkline values={m.taxasSemanais} color="#059669" /> : undefined}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            {/* Próximas sessões */}
            <Panel
              title="Próximas sessões"
              description={
                m.pendentesHoje.length > 0
                  ? `${m.pendentesHoje.length} ${m.pendentesHoje.length === 1 ? "sessão encerrada aguarda" : "sessões encerradas aguardam"} presença ou falta`
                  : "Agendadas a partir de agora"
              }
              actions={
                <Link to="/sessoes" className="text-[13px] font-medium text-navy hover:underline">
                  Ver todas
                </Link>
              }
            >
              {carregando ? (
                <SkeletonRows rows={4} />
              ) : m.proximas.length === 0 ? (
                <EmptyState
                  compact
                  icon={<CalendarPlus className="size-5" />}
                  title="Nenhuma sessão pela frente"
                  description="Agende a próxima sessão e ela aparece aqui."
                  action={
                    <Button size="sm" variant="primary" onClick={() => agendar()}>
                      Novo agendamento
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-line">
                  {m.proximas.map((s) => (
                    <SessaoLinha key={s.id} sessao={s} />
                  ))}
                </ul>
              )}
            </Panel>

            {/* Sessões na semana */}
            <Panel
              title="Sessões na semana"
              description={`${totalSemana} ${totalSemana === 1 ? "sessão" : "sessões"} de ${segunda.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "")} a ${addDays(segunda, 6).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "")}`}
              actions={
                <Segmented
                  label="Semana"
                  value={semana}
                  onChange={setSemana}
                  options={[
                    { value: "anterior", label: "Anterior" },
                    { value: "atual", label: "Atual" },
                  ]}
                />
              }
            >
              {carregando ? (
                <Skeleton className="h-64 w-full" />
              ) : (
                <>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={porDia} barSize={22} margin={{ top: 8, right: 0, left: -24, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="#EEF2F6" />
                        <XAxis dataKey="label" {...EIXO} tickFormatter={capitalizar} />
                        <YAxis {...EIXO} allowDecimals={false} />
                        <Tooltip cursor={{ fill: "#F1F5F9" }} content={<ChartTooltip formatLabel={capitalizar} />} />
                        <Bar dataKey="realizada" name="Realizadas" stackId="a" fill="#059669" />
                        <Bar dataKey="falta" name="Faltas" stackId="a" fill="#F59E0B" />
                        <Bar dataKey="agendada" name="Agendadas" stackId="a" fill="#0F2747" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <Legenda
                    itens={[
                      { cor: "#059669", label: "Realizadas" },
                      { cor: "#F59E0B", label: "Faltas" },
                      { cor: "#0F2747", label: "Agendadas" },
                    ]}
                  />
                </>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            {/* Distribuição por tipo */}
            <Panel title="Distribuição dos atendimentos" description="Por tipo, 30 dias para trás e para frente">
              {carregando ? (
                <Skeleton className="h-52 w-full" />
              ) : m.porTipo.length === 0 ? (
                <EmptyState compact icon={<CalendarCheck2 className="size-5" />} title="Sem sessões no período" />
              ) : (
                <div className="flex flex-col items-center gap-5 sm:flex-row">
                  <div className="relative size-44 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={m.porTipo}
                          dataKey="total"
                          nameKey="tipo"
                          innerRadius={56}
                          outerRadius={84}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {m.porTipo.map((_, i) => (
                            <Cell key={i} fill={CORES_GRAFICO[i % CORES_GRAFICO.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="tnum text-2xl font-semibold tracking-tight text-ink">
                        {m.porTipo.reduce((a, t) => a + t.total, 0)}
                      </span>
                      <span className="text-xs text-muted">sessões</span>
                    </div>
                  </div>
                  <ul className="w-full space-y-2">
                    {m.porTipo.slice(0, 6).map((t, i) => {
                      const total = m.porTipo.reduce((a, x) => a + x.total, 0);
                      return (
                        <li key={t.tipo} className="flex items-center gap-2.5 text-[13px]">
                          <span className="size-2.5 rounded-sm" style={{ background: CORES_GRAFICO[i % CORES_GRAFICO.length] }} />
                          <span className="flex-1 truncate text-ink-2">{capitalizar(t.tipo)}</span>
                          <span className="tnum font-medium text-ink">{t.total}</span>
                          <span className="tnum w-10 text-right text-muted">{Math.round((t.total / total) * 100)}%</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </Panel>

            {/* Crescimento de alunos */}
            <Panel title="Alunos e pacientes cadastrados" description="Total acumulado por mês, pela data de cadastro">
              {carregando ? (
                <Skeleton className="h-52 w-full" />
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={m.crescimento} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                      <defs>
                        <linearGradient id="grad-alunos" x1="0" x2="0" y1="0" y2="1">
                          <stop offset="0%" stopColor="#0F2747" stopOpacity={0.16} />
                          <stop offset="100%" stopColor="#0F2747" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="#EEF2F6" />
                      <XAxis dataKey="mes" {...EIXO} tickFormatter={capitalizar} />
                      <YAxis {...EIXO} allowDecimals={false} />
                      <Tooltip content={<ChartTooltip formatLabel={capitalizar} />} />
                      <Area type="monotone" dataKey="total" name="Total" stroke="#0F2747" strokeWidth={2} fill="url(#grad-alunos)" />
                      <Area type="monotone" dataKey="novos" name="Novos no mês" stroke="#059669" strokeWidth={1.5} strokeDasharray="4 3" fill="none" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

function saudacaoCompleta(nome?: string) {
  const h = new Date().getHours();
  const s = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const primeiro = nome?.split(" ")[0];
  return primeiro ? `${s}, ${primeiro}` : s;
}
