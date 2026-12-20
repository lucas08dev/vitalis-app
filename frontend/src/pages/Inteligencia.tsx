import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarSearch, MessageCircle, Sparkles } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, EIXO, Legenda } from "../components/charts/ChartTooltip";
import { FaixaNumeros, ListaInsights, NivelBadge } from "../components/inteligencia/Comum";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Avatar, EmptyState, ErrorState, Panel, Segmented, Skeleton, SkeletonRows } from "../components/ui/Display";
import { useAcoes } from "../contexts/AcoesContext";
import { useNegocio, usePrevisoes } from "../hooks/useModulos";
import { mensagemErro } from "../services/http";
import type { Negocio, Previsoes, Risco } from "../types/modulos";
import { NOMES_DIAS, NOMES_DIAS_CURTOS, dataRelativa, formatData, formatMesCurto } from "../utils/date";
import { capitalizar, cx, formatNumero, formatPct } from "../utils/format";

type Aba = "negocio" | "previsoes";
const PERIODOS = [
  { value: "30", label: "30 dias" },
  { value: "90", label: "90 dias" },
  { value: "180", label: "6 meses" },
] as const;

export default function Inteligencia() {
  const [params, setParams] = useSearchParams();
  const aba: Aba = params.get("aba") === "previsoes" ? "previsoes" : "negocio";
  const [dias, setDias] = useState<(typeof PERIODOS)[number]["value"]>("90");

  return (
    <div>
      <PageHeader
        title="Inteligência"
        description={aba === "negocio" ? "Demanda, ocupação e desempenho do seu negócio." : "Sinais que merecem atenção antes que virem problema."}
        actions={
          <>
            {aba === "negocio" && <Segmented label="Período" value={dias} onChange={setDias} options={[...PERIODOS]} />}
            <Segmented
              label="Análise"
              value={aba}
              onChange={(v) => setParams(v === "previsoes" ? { aba: v } : {}, { replace: true })}
              options={[
                { value: "negocio", label: "Negócio" },
                { value: "previsoes", label: "Previsões" },
              ]}
            />
          </>
        }
      />
      {aba === "negocio" ? <AbaNegocio dias={Number(dias)} /> : <AbaPrevisoes />}
    </div>
  );
}

// ---------- Negócio ----------
const pct = (v: number | null) => (v == null ? "—" : formatPct(Math.round(v)));

function AbaNegocio({ dias }: { dias: number }) {
  const { data, error, refetch } = useNegocio(dias);
  if (error)
    return (
      <Panel>
        <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
      </Panel>
    );
  if (data && data.totais.sessoes === 0)
    return (
      <Panel>
        <EmptyState
          icon={<CalendarSearch className="size-5" />}
          title="Ainda não há sessões para analisar"
          description="Agende e registre suas sessões. As análises aparecem conforme os dados se acumulam."
          action={
            <Link to="/agenda">
              <Button variant="primary">Abrir agenda</Button>
            </Link>
          }
        />
      </Panel>
    );

  const t = data?.totais;
  return (
    <div className="space-y-5">
      <Panel title="O que os dados mostram" description={data && `De ${formatData(data.periodo.inicio)} até hoje`}>
        {data ? (
          <ListaInsights itens={data.insights} vazio="Nenhum padrão forte o bastante neste período. Com mais sessões registradas, as conclusões aparecem aqui." />
        ) : (
          <SkeletonRows rows={2} />
        )}
      </Panel>

      <FaixaNumeros
        loading={!t}
        itens={[
          { rotulo: "Ocupação da agenda", valor: pct(t?.ocupacao ?? null), nota: "do seu expediente atual" },
          { rotulo: "Sessões realizadas", valor: t?.realizadas, nota: `de ${t?.sessoes} no período` },
          { rotulo: "Taxa de falta", valor: pct(t?.taxa_falta ?? null), nota: `${t?.faltas} ${t?.faltas === 1 ? "falta" : "faltas"}` },
          { rotulo: "Cancelamentos", valor: pct(t?.taxa_cancelamento ?? null), nota: `${t?.canceladas} no período` },
          { rotulo: "Alunos ativos", valor: data?.alunos.ativos, nota: `${data?.alunos.inativos} inativos` },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel title="Horários mais procurados" description="Sessões por dia e hora de início, sem as canceladas">
          {data ? <MapaHorarios n={data} /> : <Skeleton className="h-64 w-full" />}
        </Panel>
        <Panel title="Ocupação por dia" description="Tempo com sessões sobre o tempo de atendimento">
          {data ? <OcupacaoDias n={data} /> : <Skeleton className="h-64 w-full" />}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel title="Desempenho mensal" description="Sessões encerradas em cada mês">
          {data ? (
            <>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.meses} barSize={28} margin={{ top: 8, right: 0, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#EEF2F6" />
                    <XAxis dataKey="mes" {...EIXO} tickFormatter={formatMesCurto} />
                    <YAxis {...EIXO} allowDecimals={false} />
                    <Tooltip cursor={{ fill: "#F1F5F9" }} content={<ChartTooltip formatLabel={formatMesCurto} />} />
                    <Bar dataKey="realizadas" name="Realizadas" stackId="a" fill="#059669" />
                    <Bar dataKey="faltas" name="Faltas" stackId="a" fill="#F59E0B" />
                    <Bar dataKey="canceladas" name="Canceladas" stackId="a" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <Legenda
                itens={[
                  { cor: "#059669", label: "Realizadas" },
                  { cor: "#F59E0B", label: "Faltas" },
                  { cor: "#CBD5E1", label: "Canceladas" },
                ]}
              />
            </>
          ) : (
            <Skeleton className="h-64 w-full" />
          )}
        </Panel>
        <Panel title="Alunos sem atendimento" description="Ativos, sem sessão há 30 dias e sem nada agendado">
          {data ? <SemAtendimento n={data} /> : <SkeletonRows rows={4} />}
        </Panel>
      </div>
    </div>
  );
}

function MapaHorarios({ n }: { n: Negocio }) {
  const horas = n.mapa_horarios.map((m) => m.hora);
  const dias = n.por_dia.filter((d) => d.atende || d.sessoes > 0);
  const colunas = Array.from({ length: Math.max(...horas) - Math.min(...horas) + 1 }, (_, i) => Math.min(...horas) + i);
  const maximo = Math.max(...n.mapa_horarios.map((m) => m.sessoes));
  const valor = new Map(n.mapa_horarios.map((m) => [`${m.dia_semana}-${m.hora}`, m.sessoes]));
  return (
    <div className="overflow-x-auto">
      <div
        className="grid min-w-[420px] gap-1"
        style={{ gridTemplateColumns: `36px repeat(${colunas.length}, minmax(26px, 1fr))` }}
        role="table"
        aria-label="Sessões por dia e hora"
      >
        <span />
        {colunas.map((h) => (
          <span key={h} className="tnum text-center text-[11.5px] text-muted">
            {h}h
          </span>
        ))}
        {dias.map((d) => (
          <Fragment key={d.dia_semana}>
            <span className="self-center text-[12.5px] font-medium text-ink-2">{NOMES_DIAS_CURTOS[d.dia_semana]}</span>
            {colunas.map((h) => {
              const v = valor.get(`${d.dia_semana}-${h}`) ?? 0;
              const forca = v / maximo;
              return (
                <span
                  key={h}
                  title={`${NOMES_DIAS[d.dia_semana]}, ${h}h: ${v} ${v === 1 ? "sessão" : "sessões"}`}
                  className={cx(
                    "tnum flex h-8 items-center justify-center rounded-md text-[11.5px] font-medium",
                    v === 0 ? "bg-canvas" : forca > 0.5 ? "text-white" : "text-navy",
                  )}
                  style={v ? { background: `color-mix(in srgb, var(--color-navy) ${Math.round(12 + forca * 80)}%, white)` } : undefined}
                >
                  {v || ""}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function OcupacaoDias({ n }: { n: Negocio }) {
  return (
    <ul className="space-y-3.5">
      {n.por_dia
        .filter((d) => d.atende)
        .map((d) => (
          <li key={d.dia_semana}>
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="font-medium text-ink-2">{NOMES_DIAS[d.dia_semana]}</span>
              <span className="text-muted">
                {d.taxa_falta != null && d.faltas > 0 && `${formatPct(Math.round(d.taxa_falta))} de faltas, `}
                <span className="tnum font-semibold text-ink">{pct(d.ocupacao)}</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunken">
              <div className="h-full rounded-full bg-navy" style={{ width: `${d.ocupacao ?? 0}%` }} />
            </div>
          </li>
        ))}
    </ul>
  );
}

function SemAtendimento({ n }: { n: Negocio }) {
  const { escreverMensagem } = useAcoes();
  const lista = n.alunos.sem_atendimento;
  if (lista.length === 0) return <p className="py-2 text-[13.5px] text-muted">Todos os alunos ativos foram atendidos ou têm sessão marcada.</p>;
  return (
    <ul className="-my-2 max-h-72 divide-y divide-line overflow-y-auto">
      {lista.map((a) => (
        <li key={a.id} className="flex items-center gap-3 py-2">
          <Avatar nome={a.nome} id={a.id} size="sm" />
          <Link to={`/alunos/${a.id}`} className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink hover:underline">
            {a.nome}
          </Link>
          <Button size="sm" variant="ghost" onClick={() => escreverMensagem({ tipo: "retencao", aluno_id: a.id })}>
            Escrever
          </Button>
        </li>
      ))}
    </ul>
  );
}

// ---------- Previsões ----------
function AbaPrevisoes() {
  const { data, error, refetch } = usePrevisoes();
  if (error)
    return (
      <Panel>
        <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
      </Panel>
    );
  if (!data)
    return (
      <Panel>
        <SkeletonRows rows={6} />
      </Panel>
    );
  const atencao = data.riscos.filter((r) => r.nivel === "alto" || r.nivel === "médio");
  const estaveis = data.riscos.filter((r) => r.nivel === "baixo").length;
  const semDados = data.riscos.filter((r) => r.nivel === null);
  return (
    <div className="space-y-5">
      <Panel
        title="Risco de abandono"
        description="Últimas 3 semanas comparadas com as 8 anteriores. São sinais para conversar, não certezas."
      >
        {atencao.length === 0 ? (
          <p className="py-2 text-[13.5px] text-muted">
            {estaveis > 0 ? "Nenhum aluno com sinais de afastamento agora." : "Dados insuficientes para avaliar o risco."}
          </p>
        ) : (
          <ul className="-my-4 divide-y divide-line">
            {atencao.map((r) => (
              <LinhaRisco key={r.aluno_id} r={r} />
            ))}
          </ul>
        )}
        {data.riscos.length > 0 && (
        <p className="mt-5 border-t border-line pt-3 text-[12.5px] text-muted">
          {estaveis} {estaveis === 1 ? "aluno estável" : "alunos estáveis"}.{" "}
          {semDados.length > 0 &&
            `${semDados.length} ${semDados.length === 1 ? "aluno ainda não tem" : "alunos ainda não têm"} histórico suficiente: são precisas 4 sessões realizadas em ao menos 3 semanas, antes das 3 últimas.`}
        </p>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ChanceFalta p={data} />
        <Panel title="Padrões de cancelamento" description="Quem cancela bem acima da média, nos últimos 6 meses">
          {data.cancelamentos.length === 0 ? (
            <p className="py-2 text-[13.5px] text-muted">Nenhum aluno ou dia se destaca. São precisos pelo menos 3 cancelamentos para apontar um padrão.</p>
          ) : (
            <ul className="-my-2.5 divide-y divide-line">
              {data.cancelamentos.map((c) => (
                <li key={`${c.tipo}${c.nome}`} className="flex items-center justify-between gap-3 py-2.5 text-[13.5px]">
                  <span>
                    {c.aluno_id ? (
                      <Link to={`/alunos/${c.aluno_id}`} className="font-medium text-ink hover:underline">
                        {c.nome}
                      </Link>
                    ) : (
                      <span className="font-medium text-ink">{capitalizar(c.nome)}</span>
                    )}
                    <span className="block text-[12.5px] text-muted">
                      {c.canceladas} de {c.total} sessões
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="tnum font-semibold text-ink">{c.taxa}%</span>
                    <span className="block text-[12.5px] text-muted">média {c.media}%</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function LinhaRisco({ r }: { r: Risco }) {
  const { escreverMensagem } = useAcoes();
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
      <Avatar nome={r.aluno_nome} id={r.aluno_id} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link to={`/alunos/${r.aluno_id}`} className="text-sm font-semibold text-ink hover:underline">
            {r.aluno_nome}
          </Link>
          <NivelBadge nivel={r.nivel!}>Risco {r.nivel}</NivelBadge>
          <span className="text-xs text-muted">confiança {r.confianca}</span>
        </div>
        <ul className="mt-1.5 space-y-0.5 text-[13.5px] text-ink-2">
          {r.sinais.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <p className="mt-1.5 text-[13px] text-muted">
          <span className="font-medium text-ink-2">Sugestão:</span> {r.acoes.join(". ")}.
        </p>
      </div>
      <Button
        size="sm"
        icon={<MessageCircle className="size-3.5" />}
        onClick={() => escreverMensagem({ tipo: "retencao", aluno_id: r.aluno_id })}
      >
        Escrever
      </Button>
    </li>
  );
}

function ChanceFalta({ p }: { p: Previsoes }) {
  const f = p.faltas;
  const [todas, setTodas] = useState(false);
  const q = f.qualidade;
  return (
    <Panel title="Chance de falta" description="Sessões agendadas para os próximos 14 dias">
      {!f.disponivel ? (
        <EmptyState
          compact
          icon={<Sparkles className="size-5" />}
          title="Dados insuficientes"
          description={`A estimativa começa com ${f.minimo} sessões com presença ou falta registrada. Você tem ${f.sessoes_registradas}.`}
        />
      ) : f.sessoes.length === 0 ? (
        <p className="py-2 text-[13.5px] text-muted">Nenhuma sessão futura de alunos com histórico suficiente.</p>
      ) : (
        <>
          <ul className="-my-2.5 divide-y divide-line">
            {(todas ? f.sessoes : f.sessoes.slice(0, 6)).map((s) => (
              <li key={s.sessao_id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] text-ink">
                    <Link to={`/alunos/${s.aluno_id}`} className="font-medium hover:underline">
                      {s.aluno_nome}
                    </Link>
                    <span className="text-muted">
                      , {dataRelativa(s.data).toLowerCase()} às {s.hora_inicio}
                    </span>
                  </p>
                  <p className="text-[12.5px] text-muted">
                    {s.motivos.join(". ")}. Confiança {s.confianca}.
                  </p>
                </div>
                <NivelBadge nivel={s.nivel}>{s.probabilidade}%</NivelBadge>
              </li>
            ))}
          </ul>
          {f.sessoes.length > 6 && (
            <Button size="sm" variant="ghost" className="mt-4" onClick={() => setTodas((t) => !t)}>
              {todas ? "Mostrar menos" : `Ver todas (${f.sessoes.length})`}
            </Button>
          )}
        </>
      )}
      {f.disponivel && (
        <div className="mt-5 space-y-1 border-t border-line pt-3 text-[12.5px] text-muted">
          <p>
            A média geral de faltas é {formatPct(f.media_geral ?? 0)}.
            {f.sem_dados > 0 && ` ${f.sem_dados} ${f.sem_dados === 1 ? "sessão ficou" : "sessões ficaram"} de fora por falta de histórico do aluno.`}
          </p>
          <p>
            {!q
              ? "Ainda não há sessões suficientes para medir o acerto desta estimativa."
              : q.melhor_que_media
                ? `Testada em ${q.testadas} sessões passadas, errou ${formatNumero(q.ganho_pct)}% menos que usar só a média.`
                : `Testada em ${q.testadas} sessões passadas, não foi melhor que usar só a média. Considere com cautela.`}
          </p>
        </div>
      )}
    </Panel>
  );
}
