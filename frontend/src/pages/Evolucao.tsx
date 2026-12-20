import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ClipboardList, ClipboardPen, FileText, TrendingDown, TrendingUp, Users } from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Input, Select } from "../components/ui/Field";
import { Avatar, EmptyState, ErrorState, Panel, Segmented, Skeleton, SkeletonRows } from "../components/ui/Display";
import { Timeline, montarLinhaDoTempo } from "../components/evolucao/Timeline";
import { ComparacaoFrequencia, IndicadoresProgresso, PainelAvaliacoes, PainelMetas } from "../components/evolucao/Progresso";
import { useAcoes } from "../contexts/AcoesContext";
import { useAlunos, useEvolucoes, useResumoEvolucao, useSessoesAluno } from "../hooks/useApi";
import { useProgresso } from "../hooks/useModulos";
import { mensagemErro } from "../services/http";
import { PERIODOS_PROGRESSO, formatData, inicioPeriodo, type PeriodoProgresso } from "../utils/date";
import { cx, formatNumero } from "../utils/format";

export default function Evolucao() {
  const [params, setParams] = useSearchParams();
  const { data: alunos = [], isLoading: carregandoAlunos } = useAlunos();
  const { avaliar, registrarEvolucao } = useAcoes();
  const [periodo, setPeriodo] = useState<PeriodoProgresso>("90");

  const alunoId = params.get("aluno") ? Number(params.get("aluno")) : null;
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");

  const ordenados = useMemo(
    () => [...alunos].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, "pt-BR")),
    [alunos],
  );

  // Seleciona o primeiro aluno ativo automaticamente
  useEffect(() => {
    if (alunoId == null && ordenados.length > 0) setParams({ aluno: String(ordenados[0].id) }, { replace: true });
  }, [alunoId, ordenados, setParams]);

  const filtro = { data_inicio: dataInicio || undefined, data_fim: dataFim || undefined };
  const evolucoesQ = useEvolucoes(alunoId, filtro);
  const progressoQ = useProgresso(alunoId, { inicio: inicioPeriodo(periodo) });
  const resumoQ = useResumoEvolucao(alunoId);
  const sessoesQ = useSessoesAluno(alunoId ?? NaN);
  const aluno = alunos.find((a) => a.id === alunoId);
  const evolucoes = evolucoesQ.data ?? [];
  const sessoesPorId = useMemo(() => new Map((sessoesQ.data ?? []).map((s) => [s.id, s])), [sessoesQ.data]);
  const resumo = resumoQ.data;

  if (!carregandoAlunos && alunos.length === 0) {
    return (
      <div>
        <PageHeader title="Evolução" />
        <Panel>
          <EmptyState
            icon={<Users className="size-5" />}
            title="Cadastre um aluno primeiro"
            description="A evolução é registrada para cada aluno ou paciente."
            action={
              <Link to="/alunos">
                <Button variant="primary">Ir para alunos e pacientes</Button>
              </Link>
            }
          />
        </Panel>
      </div>
    );
  }

  const ultimo = evolucoes.length ? [...evolucoes].sort((a, b) => b.data.localeCompare(a.data))[0] : null;

  return (
    <div>
      <PageHeader
        title="Evolução"
        description="Treinos, atendimentos e medidas de cada aluno ou paciente."
        actions={
          <>
          {alunoId != null && (
            <>
              <Link to={`/alunos/${alunoId}/relatorio`}>
                <Button icon={<FileText className="size-4" />}>Relatório</Button>
              </Link>
              <Button icon={<ClipboardList className="size-4" />} onClick={() => avaliar(alunoId)}>
                Nova avaliação
              </Button>
            </>
          )}
          <Button
            variant="primary"
            icon={<ClipboardPen className="size-4" />}
            onClick={() => registrarEvolucao(alunoId ? { aluno_id: alunoId } : undefined)}
          >
            Registrar evolução
          </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Seleção do aluno */}
        <Panel title="Aluno ou paciente" bodyClassName="p-2 pt-3">
          <div className="px-2 pb-2 lg:hidden">
            <Select value={alunoId ?? ""} onChange={(e) => setParams({ aluno: e.target.value })} aria-label="Aluno">
              {ordenados.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </Select>
          </div>
          <ul className="hidden max-h-[560px] overflow-y-auto lg:block">
            {carregandoAlunos ? (
              <div className="p-3">
                <SkeletonRows rows={5} />
              </div>
            ) : (
              ordenados.map((a) => (
                <li key={a.id}>
                  <button
                    onClick={() => setParams({ aluno: String(a.id) })}
                    className={cx(
                      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                      a.id === alunoId ? "bg-navy-50" : "hover:bg-sunken",
                      !a.ativo && "opacity-60",
                    )}
                  >
                    <Avatar nome={a.nome} id={a.id} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className={cx("block truncate text-[13px] font-medium", a.id === alunoId ? "text-navy" : "text-ink")}>
                        {a.nome}
                      </span>
                      <span className="block truncate text-[11.5px] text-muted">{a.objetivo ?? (a.ativo ? "Sem objetivo" : "Inativo")}</span>
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </Panel>

        <div className="space-y-5">
          {/* Indicadores de progresso */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Indicador
              titulo="Peso"
              loading={resumoQ.isLoading}
              valor={resumo?.ultima_medicao?.peso_kg != null ? `${formatNumero(resumo.ultima_medicao.peso_kg, 1)} kg` : "—"}
              variacao={resumo?.variacao?.peso_kg ?? null}
              unidade="kg"
              desde={resumo?.primeira_medicao?.data}
            />
            <Indicador
              titulo="Gordura corporal"
              loading={resumoQ.isLoading}
              valor={resumo?.ultima_medicao?.gordura_pct != null ? `${formatNumero(resumo.ultima_medicao.gordura_pct, 1)}%` : "—"}
              variacao={resumo?.variacao?.gordura_pct ?? null}
              unidade="p.p."
              desde={resumo?.primeira_medicao?.data}
            />
            <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-5 shadow-[var(--shadow-panel)]">
              <p className="text-[13px] font-medium text-muted">Sessões</p>
              {resumoQ.isLoading ? (
                <Skeleton className="mt-3 h-8 w-24" />
              ) : (
                <>
                  <p className="tnum mt-2 text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink">
                    {resumo?.sessoes.realizadas ?? 0}
                  </p>
                  <p className="mt-2 text-[12.5px] text-muted">
                    realizadas, {resumo?.sessoes.faltas ?? 0} faltas, {resumo?.sessoes.agendadas ?? 0} agendadas
                  </p>
                </>
              )}
            </div>
          </div>

          {alunoId != null && (
            <>
              <Panel
                title={aluno ? `Progresso de ${aluno.nome.split(" ")[0]}` : "Progresso"}
                actions={<Segmented label="Período" value={periodo} onChange={setPeriodo} options={PERIODOS_PROGRESSO} />}
              >
                {progressoQ.isError ? (
                  <ErrorState message={mensagemErro(progressoQ.error)} onRetry={() => progressoQ.refetch()} />
                ) : !progressoQ.data ? (
                  <Skeleton className="h-60 w-full" />
                ) : (
                  <div className="space-y-5">
                    <ComparacaoFrequencia p={progressoQ.data} />
                    <IndicadoresProgresso p={progressoQ.data} alunoId={alunoId} />
                  </div>
                )}
              </Panel>
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <PainelMetas metas={progressoQ.data?.metas} alunoId={alunoId} erro={progressoQ.error} onRetry={() => progressoQ.refetch()} />
                <PainelAvaliacoes alunoId={alunoId} />
              </div>
            </>
          )}

          <Panel
            title="Histórico de registros"
            description={
              ultimo ? `${evolucoes.length} ${evolucoes.length === 1 ? "registro" : "registros"}, último em ${formatData(ultimo.data)}` : undefined
            }
            actions={
              <div className="hidden items-center gap-1.5 sm:flex">
                <Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className="h-8 w-36" aria-label="De" />
                <span className="text-xs text-muted">até</span>
                <Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="h-8 w-36" aria-label="Até" />
              </div>
            }
          >
            {evolucoesQ.isError ? (
              <ErrorState message={mensagemErro(evolucoesQ.error)} onRetry={() => evolucoesQ.refetch()} />
            ) : evolucoesQ.isLoading || alunoId == null ? (
              <SkeletonRows rows={3} />
            ) : evolucoes.length === 0 ? (
              <EmptyState
                compact
                icon={<ClipboardPen className="size-5" />}
                title={dataInicio || dataFim ? "Nenhum registro no período" : "Nenhum registro ainda"}
                description="Registre o treino ou atendimento realizado e acompanhe a evolução aqui."
                action={
                  <Button size="sm" variant="primary" onClick={() => registrarEvolucao({ aluno_id: alunoId })}>
                    Registrar evolução
                  </Button>
                }
              />
            ) : (
              <Timeline itens={montarLinhaDoTempo(evolucoes, [])} sessoesPorId={sessoesPorId} />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Indicador({
  titulo,
  valor,
  variacao,
  unidade,
  desde,
  loading,
}: {
  titulo: string;
  valor: string;
  variacao: number | null;
  unidade: string;
  desde?: string;
  loading?: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-5 shadow-[var(--shadow-panel)]">
      <p className="text-[13px] font-medium text-muted">{titulo}</p>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-24" />
      ) : (
        <>
          <p className="tnum mt-2 text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink">{valor}</p>
          <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-muted">
            {variacao != null ? (
              <>
                <span className="inline-flex items-center gap-1 font-medium text-ink-2">
                  {variacao < 0 ? <TrendingDown className="size-3.5" /> : <TrendingUp className="size-3.5" />}
                  {variacao > 0 ? "+" : ""}
                  {formatNumero(variacao, 1)} {unidade}
                </span>
                {desde && `desde ${formatData(desde)}`}
              </>
            ) : (
              "sem medições para comparar"
            )}
          </p>
        </>
      )}
    </div>
  );
}
