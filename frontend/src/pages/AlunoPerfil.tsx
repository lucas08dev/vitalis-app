import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarPlus,
  ClipboardPen,
  Mail,
  Cake,
  Pencil,
  Phone,
  UserRoundX,
  CalendarClock,
  History,
} from "lucide-react";
import { Button } from "../components/ui/Button";
import { Textarea } from "../components/ui/Field";
import { Avatar, Badge, EmptyState, ErrorState, Panel, Segmented, Skeleton, SkeletonRows } from "../components/ui/Display";
import { ActionMenu } from "../components/ui/Menu";
import { SessaoLinha } from "../components/sessoes/SessaoLinha";
import { Timeline, montarLinhaDoTempo } from "../components/evolucao/Timeline";
import { GraficoMedidas, contarMedicoes } from "../components/evolucao/GraficoMedidas";
import { PainelMetas } from "../components/evolucao/Progresso";
import { useAcoes } from "../contexts/AcoesContext";
import { useAcoesAluno } from "../hooks/useAcoesAluno";
import { useAluno, useEvolucoes, useResumoEvolucao, useSalvarAluno, useSessoesAluno } from "../hooks/useApi";
import { useProgresso } from "../hooks/useModulos";
import { ApiError, mensagemErro } from "../services/http";
import { agoraMin, formatData, formatMesAno, hojeISO, idade, parseISODate, toMin } from "../utils/date";
import { capitalizar, cx, formatNumero, formatPct, formatTelefone } from "../utils/format";
import { taxaComparecimento } from "../utils/stats";

type FiltroLinha = "tudo" | "evolucoes" | "sessoes";

export default function AlunoPerfil() {
  const id = Number(useParams().id);
  const alunoQ = useAluno(id);
  const sessoesQ = useSessoesAluno(id);
  const evolucoesQ = useEvolucoes(Number.isFinite(id) ? id : null);
  const resumoQ = useResumoEvolucao(Number.isFinite(id) ? id : null);
  const progressoQ = useProgresso(id);
  const { agendar, editarAluno, registrarEvolucao } = useAcoes();
  const acoesAluno = useAcoesAluno();
  const [filtro, setFiltro] = useState<FiltroLinha>("tudo");

  const sessoes = sessoesQ.data ?? [];
  const evolucoes = evolucoesQ.data ?? [];

  const { proximas, historico, sessoesPorId } = useMemo(() => {
    const hoje = hojeISO();
    const agora = agoraMin();
    const futura = (s: (typeof sessoes)[number]) =>
      s.status === "agendada" && (s.data > hoje || (s.data === hoje && toMin(s.hora_fim) > agora));
    return {
      proximas: sessoes.filter(futura).sort((a, b) => (a.data + a.hora_inicio).localeCompare(b.data + b.hora_inicio)),
      historico: sessoes.filter((s) => !futura(s)),
      sessoesPorId: new Map(sessoes.map((s) => [s.id, s])),
    };
  }, [sessoes]);

  const linha = useMemo(
    () =>
      montarLinhaDoTempo(filtro === "sessoes" ? [] : evolucoes, filtro === "evolucoes" ? [] : historico),
    [evolucoes, historico, filtro],
  );

  if (alunoQ.error) {
    const naoExiste = alunoQ.error instanceof ApiError && alunoQ.error.status === 404;
    return naoExiste ? (
      <EmptyState
        icon={<UserRoundX className="size-5" />}
        title="Cadastro não encontrado"
        description="Este aluno ou paciente pode ter sido excluído."
        action={
          <Link to="/alunos">
            <Button variant="primary">Ver todos os cadastros</Button>
          </Link>
        }
      />
    ) : (
      <Panel>
        <ErrorState message={mensagemErro(alunoQ.error)} onRetry={() => alunoQ.refetch()} />
      </Panel>
    );
  }

  const aluno = alunoQ.data;
  const resumo = resumoQ.data;
  const taxa = taxaComparecimento(sessoes);
  const anos = aluno ? idade(aluno.data_nascimento) : null;

  return (
    <div className="space-y-5">
      <Link to="/alunos" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Alunos e pacientes
      </Link>

      {/* Cabeçalho do perfil */}
      <section className="rounded-[var(--radius-panel)] border border-line bg-surface p-5 shadow-[var(--shadow-panel)] sm:p-6">
        {!aluno ? (
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-4 w-40" />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <Avatar nome={aluno.nome} id={aluno.id} size="xl" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-[24px] font-semibold tracking-[-0.025em] text-ink">{aluno.nome}</h1>
                  {aluno.ativo ? <Badge tone="positive">Ativo</Badge> : <Badge>Inativo</Badge>}
                </div>
                <p className="mt-1 text-[13.5px] text-muted">
                  {capitalizar(
                    [aluno.objetivo, anos != null ? `${anos} anos` : null, `acompanhado desde ${formatMesAno(parseISODate(aluno.criado_em)).toLowerCase()}`]
                      .filter(Boolean)
                      .join(", "),
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button icon={<Pencil className="size-4" />} onClick={() => editarAluno(aluno)}>
                Editar
              </Button>
              <Button icon={<ClipboardPen className="size-4" />} onClick={() => registrarEvolucao({ aluno_id: aluno.id })}>
                Registrar evolução
              </Button>
              <Button
                variant="primary"
                icon={<CalendarPlus className="size-4" />}
                onClick={() => agendar({ aluno_id: aluno.id })}
                disabled={!aluno.ativo}
                title={aluno.ativo ? undefined : "Reative o cadastro para agendar"}
              >
                Agendar sessão
              </Button>
              <ActionMenu items={acoesAluno(aluno, { noPerfil: true }).filter((i) => !["Editar cadastro", "Agendar sessão", "Registrar evolução"].includes(i.label))} />
            </div>
          </div>
        )}

        {/* Resumo de atividades */}
        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line sm:grid-cols-4">
          <Resumo termo="Sessões realizadas" valor={resumo?.sessoes.realizadas} loading={resumoQ.isLoading} />
          <Resumo termo="Faltas" valor={resumo?.sessoes.faltas} loading={resumoQ.isLoading} />
          <Resumo
            termo="Comparecimento"
            valor={taxa == null ? "—" : formatPct(Math.round(taxa))}
            loading={sessoesQ.isLoading}
            destaque={taxa != null && taxa >= 80}
          />
          <Resumo
            termo="Variação de peso"
            loading={resumoQ.isLoading}
            valor={
              resumo?.variacao
                ? `${resumo.variacao.peso_kg > 0 ? "+" : ""}${formatNumero(resumo.variacao.peso_kg, 1)} kg`
                : "—"
            }
            detalhe={
              resumo?.primeira_medicao && resumo.ultima_medicao && resumo.primeira_medicao.data !== resumo.ultima_medicao.data
                ? `${formatNumero(resumo.primeira_medicao.peso_kg ?? 0, 1)} → ${formatNumero(resumo.ultima_medicao.peso_kg ?? 0, 1)} kg`
                : "precisa de 2 medições"
            }
          />
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Coluna lateral */}
        <div className="space-y-5">
          <Panel title="Informações pessoais">
            {!aluno ? (
              <SkeletonRows rows={3} />
            ) : (
              <dl className="space-y-3.5 text-[13.5px]">
                <Info icone={<Mail />} termo="E-mail">
                  {aluno.email ? (
                    <a href={`mailto:${aluno.email}`} className="text-navy hover:underline">
                      {aluno.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </Info>
                <Info icone={<Phone />} termo="Telefone">
                  <span className="tnum">{formatTelefone(aluno.telefone)}</span>
                </Info>
                <Info icone={<Cake />} termo="Nascimento">
                  {formatData(aluno.data_nascimento)}
                  {anos != null && <span className="text-muted"> ({anos} anos)</span>}
                </Info>
                <Info icone={<CalendarClock />} termo="Cadastro">
                  {formatData(aluno.criado_em)}
                </Info>
              </dl>
            )}
          </Panel>

          {aluno && <Observacoes alunoId={aluno.id} texto={aluno.observacoes} />}

          <PainelMetas metas={progressoQ.data?.metas} alunoId={id} erro={progressoQ.error} onRetry={() => progressoQ.refetch()} />

          <Panel
            title="Próximas sessões"
            actions={
              aluno?.ativo && (
                <Button size="sm" variant="ghost" icon={<CalendarPlus className="size-3.5" />} onClick={() => agendar({ aluno_id: id })}>
                  Agendar
                </Button>
              )
            }
          >
            {sessoesQ.isLoading ? (
              <SkeletonRows rows={2} />
            ) : proximas.length === 0 ? (
              <p className="text-[13px] text-muted">Nenhuma sessão agendada.</p>
            ) : (
              <ul className="divide-y divide-line">
                {proximas.slice(0, 5).map((s) => (
                  <SessaoLinha key={s.id} sessao={s} mostrarAluno={false} />
                ))}
              </ul>
            )}
          </Panel>
        </div>

        {/* Coluna principal */}
        <div className="space-y-5">
          {contarMedicoes(evolucoes) >= 2 && (
            <Panel title="Medidas" description="Peso e gordura registrados nas evoluções">
              <GraficoMedidas evolucoes={evolucoes} />
            </Panel>
          )}

          <Panel
            title="Linha do tempo"
            description="Atendimentos e registros de evolução, do mais recente ao mais antigo"
            actions={
              <Segmented
                label="Mostrar"
                value={filtro}
                onChange={setFiltro}
                options={[
                  { value: "tudo", label: "Tudo" },
                  { value: "evolucoes", label: "Evoluções" },
                  { value: "sessoes", label: "Sessões" },
                ]}
              />
            }
          >
            {evolucoesQ.isLoading || sessoesQ.isLoading ? (
              <SkeletonRows rows={4} />
            ) : evolucoesQ.isError ? (
              <ErrorState message={mensagemErro(evolucoesQ.error)} onRetry={() => evolucoesQ.refetch()} />
            ) : linha.length === 0 ? (
              <EmptyState
                compact
                icon={<History className="size-5" />}
                title="Nada registrado ainda"
                description="Sessões encerradas e registros de evolução aparecem aqui."
                action={
                  <Button size="sm" variant="primary" icon={<ClipboardPen className="size-3.5" />} onClick={() => registrarEvolucao({ aluno_id: id })}>
                    Registrar evolução
                  </Button>
                }
              />
            ) : (
              <Timeline itens={linha} sessoesPorId={sessoesPorId} />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Resumo({
  termo,
  valor,
  detalhe,
  loading,
  destaque,
}: {
  termo: string;
  valor?: number | string;
  detalhe?: string;
  loading?: boolean;
  destaque?: boolean;
}) {
  return (
    <div className="bg-surface px-4 py-3.5">
      <dt className="text-xs text-muted">{termo}</dt>
      <dd className="mt-1">
        {loading ? (
          <Skeleton className="h-6 w-12" />
        ) : (
          <span className={cx("tnum text-xl font-semibold tracking-tight", destaque ? "text-emerald-700" : "text-ink")}>
            {valor ?? 0}
          </span>
        )}
        {detalhe && !loading && <span className="tnum mt-0.5 block text-[11.5px] text-muted">{detalhe}</span>}
      </dd>
    </div>
  );
}

function Info({ icone, termo, children }: { icone: ReactNode; termo: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-faint [&>svg]:size-4">{icone}</span>
      <div className="min-w-0">
        <dt className="text-xs text-muted">{termo}</dt>
        <dd className="truncate text-ink">{children}</dd>
      </div>
    </div>
  );
}

/** Observações do profissional, editáveis no próprio perfil (PUT /alunos/{id}). */
function Observacoes({ alunoId, texto }: { alunoId: number; texto: string | null }) {
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState(texto ?? "");
  const salvar = useSalvarAluno();

  useEffect(() => {
    if (!editando) setValor(texto ?? "");
  }, [texto, editando]);

  return (
    <Panel
      title="Observações do profissional"
      actions={
        !editando && (
          <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditando(true)}>
            {texto ? "Editar" : "Adicionar"}
          </Button>
        )
      }
    >
      {editando ? (
        <div className="space-y-3">
          <Textarea
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            rows={5}
            autoFocus
            placeholder="Lesões, restrições, medicações, preferências de treino"
            aria-label="Observações"
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setEditando(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={salvar.isPending}
              onClick={() =>
                salvar.mutate(
                  { id: alunoId, dados: { observacoes: valor.trim() || null } },
                  { onSuccess: () => setEditando(false) },
                )
              }
            >
              Salvar observações
            </Button>
          </div>
        </div>
      ) : texto ? (
        <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-ink-2">{texto}</p>
      ) : (
        <p className="text-[13px] text-muted">Sem observações. Registre restrições e cuidados importantes.</p>
      )}
    </Panel>
  );
}
