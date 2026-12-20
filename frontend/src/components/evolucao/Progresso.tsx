import { useState } from "react";
import { Check, LineChart as LineChartIcon, RotateCcw, Target, Trash2, XCircle } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAcoes } from "../../contexts/AcoesContext";
import { useConfirm } from "../../contexts/ConfirmContext";
import { useAlterarMeta, useAvaliacoes, useExcluirAvaliacao, useExcluirMeta, useIndicadores } from "../../hooks/useModulos";
import { mensagemErro } from "../../services/http";
import type { IndicadorProgresso, Meta, Progresso } from "../../types/modulos";
import { formatData, formatDataCurta, hojeISO } from "../../utils/date";
import { cx, formatMedida, formatPct } from "../../utils/format";
import { ChartTooltip, EIXO } from "../charts/ChartTooltip";
import { Button, IconButton } from "../ui/Button";
import { Badge, EmptyState, ErrorState, Panel, SkeletonRows } from "../ui/Display";
import { ActionMenu } from "../ui/Menu";

const COR_SITUACAO = { melhorou: "text-emerald-700", piorou: "text-rose", estável: "text-muted", mudou: "text-ink-2" };
/** Variação com sinal. A diferença entre duas porcentagens é dada em pontos percentuais. */
export const sinal = (n: number, unidade = "") => `${n > 0 ? "+" : ""}${formatMedida(n, unidade === "%" ? "p.p." : unidade)}`;

/** Lista de indicadores à esquerda e o gráfico do escolhido à direita. */
export function IndicadoresProgresso({ p, alunoId }: { p: Progresso; alunoId: number }) {
  const { avaliar } = useAcoes();
  const [chave, setChave] = useState<string | null>(null);
  const atual = p.indicadores.find((i) => i.chave === chave) ?? p.indicadores[0];
  if (!atual)
    return (
      <EmptyState
        compact
        icon={<LineChartIcon className="size-5" />}
        title="Nenhuma medição no período"
        description="Registre uma avaliação para acompanhar cada indicador ao longo do tempo."
        action={
          <Button size="sm" variant="primary" onClick={() => avaliar(alunoId)}>
            Nova avaliação
          </Button>
        }
      />
    );
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
      <ul className="max-h-80 space-y-0.5 overflow-y-auto">
        {p.indicadores.map((i) => (
          <li key={i.chave}>
            <button
              onClick={() => setChave(i.chave)}
              aria-pressed={i.chave === atual.chave}
              className={cx(
                "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                i.chave === atual.chave ? "bg-navy-50" : "hover:bg-sunken",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-ink">{i.nome}</span>
                <Variacao i={i} />
              </span>
              <span className="tnum text-[13.5px] font-semibold text-ink">{formatMedida(i.ultimo.valor, i.unidade)}</span>
            </button>
          </li>
        ))}
      </ul>
      <GraficoIndicador i={atual} />
    </div>
  );
}

function Variacao({ i }: { i: IndicadorProgresso }) {
  if (i.variacao == null || !i.situacao) return <span className="text-xs text-muted">uma medição</span>;
  return (
    <span className={cx("tnum text-xs font-medium", COR_SITUACAO[i.situacao])}>
      {i.situacao === "mudou" ? "" : `${i.situacao} `}
      {i.variacao !== 0 && sinal(i.variacao, i.unidade)}
    </span>
  );
}

function GraficoIndicador({ i }: { i: IndicadorProgresso }) {
  const u = i.unidade;
  return (
    <div className="min-w-0">
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-[13px]">
        <Dado termo={`Início (${formatDataCurta(i.primeiro.data)})`} valor={formatMedida(i.primeiro.valor, u)} />
        {i.penultimo && <Dado termo={`Anterior (${formatDataCurta(i.penultimo.data)})`} valor={formatMedida(i.penultimo.valor, u)} />}
        <Dado termo={`Atual (${formatDataCurta(i.ultimo.data)})`} valor={formatMedida(i.ultimo.valor, u)} />
        {i.media_anterior != null && i.media_periodo != null && (
          <Dado termo="Média, agora e antes" valor={`${formatMedida(i.media_periodo, u)} / ${formatMedida(i.media_anterior, u)}`} />
        )}
      </dl>
      {i.pontos.length > 1 ? (
        <div className="mt-3 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={i.pontos} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#EEF2F6" />
              <XAxis dataKey="data" {...EIXO} tickFormatter={(d) => formatDataCurta(d)} minTickGap={24} />
              <YAxis {...EIXO} domain={["auto", "auto"]} tickFormatter={(v: number) => v.toLocaleString("pt-BR")} />
              <Tooltip content={<ChartTooltip unidade={u ? ` ${u}` : ""} formatLabel={formatData} />} />
              <Line type="monotone" dataKey="valor" name={i.nome} stroke="#0F2747" strokeWidth={2} dot={{ r: 3, fill: "#0F2747" }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-6 text-[13px] text-muted">O gráfico aparece a partir da segunda medição.</p>
      )}
    </div>
  );
}

function Dado({ termo, valor }: { termo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{termo}</dt>
      <dd className="tnum font-semibold text-ink">{valor}</dd>
    </div>
  );
}

export function ComparacaoFrequencia({ p }: { p: Progresso }) {
  const { frequencia: f, frequencia_anterior: a } = p;
  return (
    <p className="text-[13px] text-muted">
      <span className="font-medium text-ink-2">
        {f.realizadas} {f.realizadas === 1 ? "sessão realizada" : "sessões realizadas"}
      </span>
      , {f.faltas} {f.faltas === 1 ? "falta" : "faltas"}
      {f.taxa != null && `, ${formatPct(Math.round(f.taxa))} de comparecimento`}.
      {a && p.periodo_anterior && (
        <>
          {" "}
          Período anterior ({formatDataCurta(p.periodo_anterior.inicio)} a {formatDataCurta(p.periodo_anterior.fim)}): {a.realizadas}{" "}
          {a.realizadas === 1 ? "realizada" : "realizadas"}, {a.faltas} {a.faltas === 1 ? "falta" : "faltas"}.
        </>
      )}
    </p>
  );
}

export function PainelMetas({ metas, alunoId, erro, onRetry }: { metas?: Meta[]; alunoId: number; erro?: Error | null; onRetry?: () => void }) {
  const { novaMeta } = useAcoes();
  return (
    <Panel
      title="Metas"
      actions={
        <Button size="sm" variant="ghost" icon={<Target className="size-3.5" />} onClick={() => novaMeta(alunoId)}>
          Nova meta
        </Button>
      }
    >
      {erro ? (
        <ErrorState message={mensagemErro(erro)} onRetry={onRetry} />
      ) : !metas ? (
        <SkeletonRows rows={2} />
      ) : metas.length === 0 ? (
        <p className="text-[13px] text-muted">Nenhuma meta definida.</p>
      ) : (
        <ul className="-my-3 divide-y divide-line">
          {metas.map((m) => (
            <LinhaMeta key={m.id} m={m} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function situacaoMeta(m: Meta) {
  if (m.status !== "ativa") return m.status === "concluida" ? "Concluída" : "Encerrada";
  if (m.atingida) return "Valor atingido";
  return m.prazo && m.prazo < hojeISO() ? "Prazo vencido" : "Em andamento";
}

function LinhaMeta({ m }: { m: Meta }) {
  const alterar = useAlterarMeta();
  const excluir = useExcluirMeta();
  const confirm = useConfirm();
  const ativa = m.status === "ativa";
  const detalhe = [
    m.valor_alvo != null && `${m.indicador_nome}: ${m.valor_atual != null ? formatMedida(m.valor_atual, m.unidade) : "sem medição"} de ${formatMedida(m.valor_alvo, m.unidade)}`,
    m.prazo && `até ${formatData(m.prazo)}`,
  ].filter(Boolean);
  return (
    <li className="flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cx("text-[13.5px] font-medium", ativa ? "text-ink" : "text-muted")}>{m.descricao}</span>
          <Badge tone={m.status === "concluida" || (ativa && m.atingida) ? "positive" : "neutral"}>{situacaoMeta(m)}</Badge>
        </div>
        {detalhe.length > 0 && <p className="tnum mt-0.5 text-[12.5px] text-muted">{detalhe.join(", ")}</p>}
        {m.progresso != null && (
          <div className="mt-2 flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={m.progresso} aria-valuemin={0} aria-valuemax={100} aria-label={m.descricao}>
              <div className={cx("h-full rounded-full", m.atingida ? "bg-emerald" : "bg-navy")} style={{ width: `${m.progresso}%` }} />
            </div>
            <span className="tnum w-9 text-right text-xs font-medium text-ink-2">{m.progresso}%</span>
          </div>
        )}
      </div>
      <ActionMenu
        items={[
          { label: "Concluir meta", icon: <Check />, hidden: !ativa, onSelect: () => alterar.mutate({ id: m.id, status: "concluida" }) },
          { label: "Encerrar sem concluir", icon: <XCircle />, hidden: !ativa, onSelect: () => alterar.mutate({ id: m.id, status: "cancelada" }) },
          { label: "Reabrir meta", icon: <RotateCcw />, hidden: ativa, onSelect: () => alterar.mutate({ id: m.id, status: "ativa" }) },
          {
            label: "Excluir meta",
            icon: <Trash2 />,
            danger: true,
            onSelect: async () => {
              const ok = await confirm({ title: "Excluir meta?", description: `"${m.descricao}" será apagada. Isso não pode ser desfeito.`, confirmLabel: "Excluir meta", danger: true });
              if (ok) excluir.mutate(m.id);
            },
          },
        ]}
      />
    </li>
  );
}

export function PainelAvaliacoes({ alunoId }: { alunoId: number }) {
  const { data, error, refetch } = useAvaliacoes(alunoId);
  const { data: indicadores = [] } = useIndicadores();
  const excluir = useExcluirAvaliacao();
  const confirm = useConfirm();
  const [todas, setTodas] = useState(false);
  const porId = new Map(indicadores.map((i) => [i.id, i]));
  return (
    <Panel title="Avaliações" description={data && data.length > 0 ? `${data.length} ${data.length === 1 ? "registrada" : "registradas"}` : undefined}>
      {error ? (
        <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
      ) : !data ? (
        <SkeletonRows rows={2} />
      ) : data.length === 0 ? (
        <p className="text-[13px] text-muted">Nenhuma avaliação registrada.</p>
      ) : (
        <>
          <ul className="-my-3 divide-y divide-line">
            {(todas ? data : data.slice(0, 4)).map((a) => (
              <li key={a.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-medium text-ink">{formatData(a.data)}</p>
                  <p className="tnum mt-0.5 text-[13px] text-ink-2">
                    {a.valores.map((v) => `${porId.get(v.indicador_id)?.nome ?? "Indicador"}: ${formatMedida(v.valor, porId.get(v.indicador_id)?.unidade)}`).join(", ")}
                  </p>
                  {a.observacoes && <p className="mt-0.5 text-[13px] text-muted">{a.observacoes}</p>}
                </div>
                <IconButton
                  label="Excluir avaliação"
                  size="sm"
                  onClick={async () => {
                    const ok = await confirm({ title: "Excluir avaliação?", description: `A avaliação de ${formatData(a.data)} sairá dos gráficos e das metas. Isso não pode ser desfeito.`, confirmLabel: "Excluir avaliação", danger: true });
                    if (ok) excluir.mutate(a.id);
                  }}
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </li>
            ))}
          </ul>
          {data.length > 4 && (
            <Button size="sm" variant="ghost" className="mt-4" onClick={() => setTodas((t) => !t)}>
              {todas ? "Mostrar menos" : `Ver todas (${data.length})`}
            </Button>
          )}
        </>
      )}
    </Panel>
  );
}
