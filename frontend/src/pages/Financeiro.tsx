import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight, CircleDollarSign, Download, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, EIXO, Legenda } from "../components/charts/ChartTooltip";
import { FaixaNumeros, ListaInsights } from "../components/inteligencia/Comum";
import { PageHeader } from "../components/layout/PageHeader";
import { Button, IconButton } from "../components/ui/Button";
import { EmptyState, ErrorState, Panel, Segmented, Skeleton, SkeletonRows } from "../components/ui/Display";
import { Input } from "../components/ui/Field";
import { ActionMenu } from "../components/ui/Menu";
import { useAcoes } from "../contexts/AcoesContext";
import { useConfirm } from "../contexts/ConfirmContext";
import { useExcluirLancamento, useLancamentos, usePagamento, useResumoFinanceiro } from "../hooks/useModulos";
import { mensagemErro } from "../services/http";
import type { Lancamento, ResumoFinanceiro, Situacao } from "../types/modulos";
import { baixarCsv } from "../utils/arquivo";
import { addMonths, formatData, formatDataCurta, formatMesAno, formatMesCurto, hojeISO, parseISODate, toISODate } from "../utils/date";
import { cx, formatPct, formatReais, formatReaisCurto } from "../utils/format";

type Filtro = "todos" | Situacao;
const FILTROS: { value: Filtro; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "pendente", label: "Pendentes" },
  { value: "vencido", label: "Vencidos" },
  { value: "pago", label: "Pagos" },
];

export default function Financeiro() {
  const mesAtual = hojeISO().slice(0, 7);
  const [mes, setMes] = useState(mesAtual);
  const [janela, setJanela] = useState<"3" | "6" | "12">("6");
  const { data: r, error, refetch } = useResumoFinanceiro(mes, Number(janela));
  const { lancar } = useAcoes();
  const mudarMes = (n: number) => setMes(toISODate(addMonths(parseISODate(`${mes}-01`), n)).slice(0, 7));
  const semDados = r && r.serie.every((s) => !s.receitas && !s.despesas) && !r.pendente;

  return (
    <div>
      <PageHeader
        title="Financeiro"
        description="Só entra na receita o que já foi recebido."
        actions={
          <>
            <div className="flex items-center gap-1">
              <IconButton label="Mês anterior" size="sm" onClick={() => mudarMes(-1)}>
                <ChevronLeft className="size-4" />
              </IconButton>
              <span className="min-w-32 text-center text-[13.5px] font-medium text-ink">{formatMesAno(parseISODate(`${mes}-01`))}</span>
              <IconButton label="Próximo mês" size="sm" disabled={mes >= mesAtual} onClick={() => mudarMes(1)} className="disabled:opacity-30">
                <ChevronRight className="size-4" />
              </IconButton>
            </div>
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => lancar()}>
              Novo lançamento
            </Button>
          </>
        }
      />
      <div className="space-y-5">
        {error ? (
          <Panel>
            <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
          </Panel>
        ) : semDados ? (
          <Panel>
            <EmptyState
              icon={<CircleDollarSign className="size-5" />}
              title="Nenhum valor registrado"
              description="Lance receitas e despesas para ver faturamento, pendências e projeção."
              action={
                <Button variant="primary" onClick={() => lancar()}>
                  Novo lançamento
                </Button>
              }
            />
          </Panel>
        ) : (
          <Resumo r={r} janela={janela} setJanela={setJanela} />
        )}
        <Lancamentos />
      </div>
    </div>
  );
}

function Resumo({ r, janela, setJanela }: { r?: ResumoFinanceiro; janela: "3" | "6" | "12"; setJanela: (v: "3" | "6" | "12") => void }) {
  const periodoAnterior = r && `${formatDataCurta(r.comparado_com.inicio)} a ${formatDataCurta(r.comparado_com.fim)}`;
  return (
    <>
      <FaixaNumeros
        loading={!r}
        itens={[
          {
            rotulo: "Recebido no mês",
            valor: formatReaisCurto(r?.recebido ?? 0),
            nota:
              r?.variacao_pct != null ? (
                <span title={`Comparado com ${periodoAnterior}`}>
                  <span className={cx("tnum font-medium", r.variacao_pct >= 0 ? "text-emerald-700" : "text-rose")}>
                    {r.variacao_pct > 0 ? "+" : ""}
                    {r.variacao_pct.toLocaleString("pt-BR")}%
                  </span>{" "}
                  {r.em_curso ? "sobre os mesmos dias do mês anterior" : "sobre o mês anterior"}
                </span>
              ) : (
                "sem mês anterior para comparar"
              ),
          },
          { rotulo: "Despesas pagas", valor: formatReaisCurto(r?.despesas ?? 0), nota: `${formatReaisCurto(r?.despesas_anterior ?? 0)} antes` },
          { rotulo: "Resultado", valor: formatReaisCurto(r?.resultado ?? 0), nota: r?.margem_pct != null ? `margem de ${formatPct(Math.round(r.margem_pct))}` : undefined },
          { rotulo: "A receber", valor: formatReaisCurto(r?.pendente ?? 0), nota: "de todos os meses" },
          {
            rotulo: "Em atraso",
            valor: formatReaisCurto(r?.vencido ?? 0),
            nota: r?.inadimplencia_pct != null ? `inadimplência de ${formatPct(Math.round(r.inadimplencia_pct))}` : undefined,
          },
        ]}
      />
      <Panel title="O que os números mostram">
        {r ? <ListaInsights itens={r.insights} vazio="Nada fora do comum neste mês." /> : <SkeletonRows rows={2} />}
      </Panel>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel title="Receitas e despesas" description="Valores pagos nos últimos 12 meses">
          {r ? (
            <>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={r.serie} barGap={2} margin={{ top: 8, right: 0, left: -4, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEF2F6" />
                    <XAxis dataKey="mes" {...EIXO} tickFormatter={formatMesCurto} minTickGap={8} />
                    <YAxis {...EIXO} tickFormatter={(v: number) => v.toLocaleString("pt-BR", { notation: "compact" })} />
                    <Tooltip cursor={{ fill: "#F1F5F9" }} content={<ChartTooltip formatLabel={formatMesCurto} formatValor={formatReais} />} />
                    <Bar dataKey="receitas" name="Receitas" fill="#0F2747" radius={[3, 3, 0, 0]} maxBarSize={18} />
                    <Bar dataKey="despesas" name="Despesas" fill="#CBD5E1" radius={[3, 3, 0, 0]} maxBarSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <Legenda
                itens={[
                  { cor: "#0F2747", label: "Receitas" },
                  { cor: "#CBD5E1", label: "Despesas" },
                ]}
              />
            </>
          ) : (
            <Skeleton className="h-64 w-full" />
          )}
        </Panel>
        <Panel title="Projeção de receita" description="Estimativa, não garantia">
          {r ? <Projecao p={r.projecao} /> : <SkeletonRows rows={3} />}
        </Panel>
      </div>
      <div className="flex items-center justify-between gap-3 pt-1">
        <h2 className="text-[15px] font-semibold text-ink">De onde vem a receita</h2>
        <Segmented
          label="Meses considerados"
          value={janela}
          onChange={setJanela}
          options={[
            { value: "3", label: "3 meses" },
            { value: "6", label: "6 meses" },
            { value: "12", label: "12 meses" },
          ]}
        />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel title="Por cliente">
          {!r ? (
            <SkeletonRows rows={3} />
          ) : r.por_cliente.length === 0 ? (
            <p className="text-[13px] text-muted">Nenhum recebimento no período.</p>
          ) : (
            <ul className="space-y-3">
              {r.por_cliente.slice(0, 8).map((c) => (
                <li key={c.aluno_id ?? "sem"} className="text-[13px]">
                  <div className="flex justify-between gap-3">
                    {c.aluno_id ? (
                      <Link to={`/alunos/${c.aluno_id}`} className="truncate font-medium text-ink hover:underline">
                        {c.aluno_nome}
                      </Link>
                    ) : (
                      <span className="truncate text-muted">{c.aluno_nome}</span>
                    )}
                    <span className="tnum font-medium text-ink">{formatReais(c.total)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sunken" title={formatPct(c.participacao)}>
                    <div className="h-full rounded-full bg-navy" style={{ width: `${c.participacao}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Por serviço">
          {!r ? (
            <SkeletonRows rows={3} />
          ) : r.por_servico.length === 0 ? (
            <p className="text-[13px] text-muted">Nenhum recebimento no período.</p>
          ) : (
            <ul className="-my-2.5 divide-y divide-line">
              {r.por_servico.slice(0, 8).map((s) => (
                <li key={s.servico} className="flex justify-between gap-3 py-2.5 text-[13px]">
                  <span>
                    <span className="block font-medium text-ink">{s.servico}</span>
                    <span className="text-[12.5px] text-muted">
                      {s.quantidade} {s.quantidade === 1 ? "recebimento" : "recebimentos"}, média {formatReais(s.media)}
                    </span>
                  </span>
                  <span className="tnum shrink-0 text-right">
                    <span className="block font-medium text-ink">{formatReais(s.total)}</span>
                    {s.por_hora != null && <span className="text-[12.5px] text-muted">{formatReais(s.por_hora)} por hora</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Pagamentos em atraso">{r ? <Devedores r={r} /> : <SkeletonRows rows={3} />}</Panel>
      </div>
    </>
  );
}

function Devedores({ r }: { r: ResumoFinanceiro }) {
  const { escreverMensagem } = useAcoes();
  if (r.devedores.length === 0) return <p className="text-[13px] text-muted">Nenhum pagamento em atraso.</p>;
  return (
    <ul className="-my-2.5 divide-y divide-line">
      {r.devedores.map((d) => (
        <li key={d.aluno_id ?? "sem"} className="flex items-center gap-3 py-2.5 text-[13px]">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-ink">{d.aluno_nome}</span>
            <span className="tnum text-[12.5px] text-muted">
              {formatReais(d.total)}, desde {formatDataCurta(d.desde)}
            </span>
          </span>
          {d.aluno_id && (
            <Button size="sm" variant="ghost" onClick={() => escreverMensagem({ tipo: "cobranca", aluno_id: d.aluno_id! })}>
              Escrever
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Projecao({ p }: { p: ResumoFinanceiro["projecao"] }) {
  if (!p.disponivel)
    return (
      <p className="text-[13.5px] leading-relaxed text-muted">
        Dados insuficientes. A projeção precisa de pelo menos {p.minimo} meses completos com recebimentos; você tem {p.meses_fechados}.
      </p>
    );
  return (
    <>
      <ul className="-mt-2 divide-y divide-line">
        {p.meses.map((m) => (
          <li key={m.mes} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="text-[13.5px] text-ink-2">{formatMesCurto(m.mes)}</span>
            <span className="tnum text-right">
              <span className="block text-[15px] font-semibold text-ink">{formatReaisCurto(m.estimado)}</span>
              <span className="block text-[12.5px] text-muted">
                entre {formatReaisCurto(m.minimo)} e {formatReaisCurto(m.maximo)}
                {m.ja_lancado > 0 && `, ${formatReaisCurto(m.ja_lancado)} já lançados`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-3 border-t border-line pt-3">
        <p className="text-[12.5px] font-medium text-ink-2">Premissas</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12.5px] text-muted">
          {p.premissas.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </div>
    </>
  );
}

const SITUACAO: Record<Situacao, string> = { pago: "text-emerald-700", pendente: "text-ink-2", vencido: "text-rose" };

function Lancamentos() {
  const [params, setParams] = useSearchParams();
  const inicial = params.get("situacao") as Filtro | null;
  const filtro: Filtro = FILTROS.some((f) => f.value === inicial) ? inicial! : "todos";
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(20);
  const { data, error, refetch } = useLancamentos();
  const { lancar } = useAcoes();
  const confirm = useConfirm();
  const pagar = usePagamento();
  const excluir = useExcluirLancamento();

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (data ?? []).filter(
      (l) =>
        (filtro === "todos" || l.situacao === filtro) &&
        (!termo || `${l.descricao} ${l.categoria} ${l.aluno_nome ?? ""}`.toLowerCase().includes(termo)),
    );
  }, [data, filtro, busca]);

  const exportar = () =>
    baixarCsv(
      [
        ["vencimento", "pago_em", "tipo", "descricao", "categoria", "aluno", "valor", "situacao"],
        ...lista.map((l) => [l.vencimento, l.pago_em, l.tipo, l.descricao, l.categoria, l.aluno_nome, l.valor, l.situacao]),
      ],
      `vitalis-financeiro-${hojeISO()}.csv`,
    );

  const acoes = (l: Lancamento) => [
    { label: l.tipo === "receita" ? "Marcar como recebido" : "Marcar como pago", icon: <Check />, hidden: !!l.pago_em, onSelect: () => pagar.mutate({ id: l.id, pago_em: hojeISO() }) },
    { label: "Voltar para pendente", icon: <RotateCcw />, hidden: !l.pago_em, onSelect: () => pagar.mutate({ id: l.id, pago_em: null }) },
    { label: "Editar", icon: <Pencil />, onSelect: () => lancar(undefined, l) },
    {
      label: "Excluir",
      icon: <Trash2 />,
      danger: true,
      onSelect: async () => {
        const ok = await confirm({ title: "Excluir lançamento?", description: `"${l.descricao}", de ${formatReais(l.valor)}, será apagado. Isso não pode ser desfeito.`, confirmLabel: "Excluir lançamento", danger: true });
        if (ok) excluir.mutate(l.id);
      },
    },
  ];

  return (
    <Panel
      title="Lançamentos"
      actions={
        <Button size="sm" variant="ghost" icon={<Download className="size-3.5" />} onClick={exportar} disabled={lista.length === 0}>
          Exportar CSV
        </Button>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented label="Situação" value={filtro} onChange={(v) => setParams(v === "todos" ? {} : { situacao: v }, { replace: true })} options={FILTROS} />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por aluno, descrição ou serviço" aria-label="Buscar lançamentos" className="h-8 w-full sm:w-72" />
      </div>
      {error ? (
        <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
      ) : !data ? (
        <SkeletonRows rows={5} />
      ) : lista.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted">{data.length === 0 ? "Nenhum lançamento ainda." : "Nenhum lançamento com este filtro."}</p>
      ) : (
        <>
          <ul className="divide-y divide-line border-t border-line">
            {lista.slice(0, limite).map((l) => (
              <li key={l.id} className="flex items-center gap-3 py-2.5 text-[13px]">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{l.descricao}</p>
                  <p className="truncate text-[12.5px] text-muted">{[l.aluno_nome, l.categoria].filter(Boolean).join(", ")}</p>
                </div>
                <div className="tnum shrink-0 text-right">
                  <p className={cx("font-semibold", l.tipo === "despesa" ? "text-ink-2" : "text-ink")}>
                    {l.tipo === "despesa" && "− "}
                    {formatReais(l.valor)}
                  </p>
                  <p className={cx("text-[12.5px]", SITUACAO[l.situacao])}>
                    {l.pago_em ? `${l.tipo === "receita" ? "recebido" : "pago"} em ${formatData(l.pago_em)}` : `${l.situacao === "vencido" ? "venceu" : "vence"} em ${formatData(l.vencimento)}`}
                  </p>
                </div>
                {!l.pago_em && (
                  <IconButton label={l.tipo === "receita" ? "Marcar como recebido" : "Marcar como pago"} size="sm" onClick={() => pagar.mutate({ id: l.id, pago_em: hojeISO() })} className="hidden hover:bg-emerald-50 hover:text-emerald-700 sm:flex">
                    <Check className="size-4" />
                  </IconButton>
                )}
                <ActionMenu items={acoes(l)} />
              </li>
            ))}
          </ul>
          {lista.length > limite && (
            <Button size="sm" variant="ghost" className="mt-3" onClick={() => setLimite((n) => n + 50)}>
              Mostrar mais ({lista.length - limite})
            </Button>
          )}
        </>
      )}
    </Panel>
  );
}
