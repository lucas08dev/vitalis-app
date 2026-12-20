import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, Check, ClipboardList, Search, UserX } from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { Button, IconButton } from "../components/ui/Button";
import { Input, Select } from "../components/ui/Field";
import { Avatar, EmptyState, ErrorState, Panel, SkeletonRows, StatusBadge } from "../components/ui/Display";
import { ActionMenu } from "../components/ui/Menu";
import { SessaoDetalheModal } from "../components/sessoes/SessaoDetalheModal";
import { useAcoes, useAcoesSessao } from "../contexts/AcoesContext";
import { useAlterarStatus, useSessoes } from "../hooks/useApi";
import { mensagemErro } from "../services/http";
import type { StatusSessao } from "../types/api";
import {
  addDays,
  dataRelativa,
  duracaoMin,
  formatDuracao,
  hojeISO,
  jaPassou,
  parseISODate,
  startOfWeek,
  toISODate,
} from "../utils/date";
import { STATUS_META, STATUS_ORDEM, capitalizar, cx } from "../utils/format";

type Periodo = "pendentes" | "hoje" | "semana" | "proximas" | "passadas" | "todas";

const PERIODOS: { value: Periodo; label: string }[] = [
  { value: "pendentes", label: "Aguardando registro" },
  { value: "hoje", label: "Hoje" },
  { value: "semana", label: "Esta semana" },
  { value: "proximas", label: "Próximas" },
  { value: "passadas", label: "Passadas" },
  { value: "todas", label: "Todas" },
];

export default function Sessoes() {
  const { data: sessoes = [], isLoading, error, refetch } = useSessoes();
  const { agendar } = useAcoes();
  const acoes = useAcoesSessao();
  const status = useAlterarStatus();

  const [periodo, setPeriodo] = useState<Periodo>("semana");
  const [filtroStatus, setFiltroStatus] = useState<StatusSessao | "">("");
  const [tipo, setTipo] = useState("");
  const [busca, setBusca] = useState("");
  const [detalhe, setDetalhe] = useState<number | null>(null);

  const hoje = hojeISO();
  const seg = toISODate(startOfWeek(new Date()));
  const dom = toISODate(addDays(startOfWeek(new Date()), 6));
  const tipos = useMemo(() => [...new Set(sessoes.map((s) => s.tipo))].sort(), [sessoes]);
  const pendentes = useMemo(() => sessoes.filter((s) => s.status === "agendada" && jaPassou(s.data, s.hora_fim)), [sessoes]);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const base = periodo === "pendentes" ? pendentes : sessoes;
    const filtrada = base.filter((s) => {
      if (periodo === "hoje" && s.data !== hoje) return false;
      if (periodo === "semana" && (s.data < seg || s.data > dom)) return false;
      if (periodo === "proximas" && s.data < hoje) return false;
      if (periodo === "passadas" && s.data >= hoje) return false;
      if (filtroStatus && s.status !== filtroStatus) return false;
      if (tipo && s.tipo !== tipo) return false;
      if (termo && !(s.aluno_nome ?? "").toLowerCase().includes(termo)) return false;
      return true;
    });
    const desc = periodo === "passadas" || periodo === "todas";
    return filtrada.sort((a, b) => {
      const c = (a.data + a.hora_inicio).localeCompare(b.data + b.hora_inicio);
      return desc ? -c : c;
    });
  }, [sessoes, pendentes, periodo, filtroStatus, tipo, busca, hoje, seg, dom]);

  // Agrupa por dia para leitura mais rápida
  const grupos = useMemo(() => {
    const g: { data: string; itens: typeof lista }[] = [];
    for (const s of lista) {
      const ult = g[g.length - 1];
      if (ult?.data === s.data) ult.itens.push(s);
      else g.push({ data: s.data, itens: [s] });
    }
    return g;
  }, [lista]);

  const contagem = (st: StatusSessao) => lista.filter((s) => s.status === st).length;

  return (
    <div>
      <PageHeader
        title="Sessões"
        description="Registre presença, faltas e finalize atendimentos."
        actions={
          <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => agendar()}>
            Registrar sessão
          </Button>
        }
      />

      {pendentes.length > 0 && periodo !== "pendentes" && (
        <button
          onClick={() => setPeriodo("pendentes")}
          className="mb-4 flex w-full items-center gap-3 rounded-[var(--radius-panel)] border border-amber-100 bg-amber-50 px-4 py-3 text-left text-[13.5px] transition-colors hover:border-amber/30"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-surface text-amber">
            <ClipboardList className="size-4" />
          </span>
          <span className="flex-1 text-ink-2">
            <span className="font-medium text-ink">
              {pendentes.length} {pendentes.length === 1 ? "sessão já terminou" : "sessões já terminaram"}
            </span>{" "}
            e {pendentes.length === 1 ? "aguarda" : "aguardam"} registro de presença ou falta.
          </span>
          <span className="font-medium text-amber">Revisar</span>
        </button>
      )}

      <Panel bodyClassName="p-0">
        <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line px-3 pt-2">
          {PERIODOS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriodo(p.value)}
              className={cx(
                "relative flex h-9 shrink-0 items-center gap-1.5 px-2.5 text-[13px] font-medium transition-colors",
                periodo === p.value ? "text-ink" : "text-muted hover:text-ink",
              )}
            >
              {p.label}
              {p.value === "pendentes" && pendentes.length > 0 && (
                <span className="tnum rounded-full bg-amber-100 px-1.5 text-[11px] text-amber">{pendentes.length}</span>
              )}
              {periodo === p.value && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-navy" />}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 border-b border-line p-4 md:flex-row md:items-center">
          <div className="md:w-72">
            <Input icon={<Search className="size-4" />} placeholder="Buscar aluno ou paciente" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <div className="flex gap-2 md:ml-auto">
            <div className="w-40">
              <Select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value as StatusSessao | "")} aria-label="Status">
                <option value="">Todos os status</option>
                {STATUS_ORDEM.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="w-40">
              <Select value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo">
                <option value="">Todos os tipos</option>
                {tipos.map((t) => (
                  <option key={t} value={t}>
                    {capitalizar(t)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        {!isLoading && !error && lista.length > 0 && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 border-b border-line px-5 py-2.5 text-xs text-muted">
            <span>
              <span className="tnum font-medium text-ink">{lista.length}</span> {lista.length === 1 ? "sessão" : "sessões"}
            </span>
            {STATUS_ORDEM.map((st) =>
              contagem(st) ? (
                <span key={st} className="flex items-center gap-1.5">
                  <span className={cx("size-1.5 rounded-full", STATUS_META[st].dot)} />
                  <span className="tnum">{contagem(st)}</span> {STATUS_META[st].label.toLowerCase()}
                  {contagem(st) > 1 ? "s" : ""}
                </span>
              ) : null,
            )}
          </div>
        )}

        {error ? (
          <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
        ) : isLoading ? (
          <div className="p-5">
            <SkeletonRows rows={6} />
          </div>
        ) : lista.length === 0 ? (
          <EmptyState
            icon={periodo === "pendentes" ? <Check className="size-5" /> : <ClipboardList className="size-5" />}
            title={periodo === "pendentes" ? "Tudo registrado" : "Nenhuma sessão encontrada"}
            description={
              periodo === "pendentes"
                ? "Todas as sessões encerradas já têm presença ou falta registrada."
                : "Não há sessões para este período e filtros."
            }
            action={
              periodo !== "pendentes" && (
                <Button size="sm" variant="primary" onClick={() => agendar()}>
                  Registrar sessão
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2.5 pl-5 pr-3 font-medium">Horário</th>
                  <th className="px-3 py-2.5 font-medium">Aluno ou paciente</th>
                  <th className="px-3 py-2.5 font-medium">Tipo</th>
                  <th className="px-3 py-2.5 font-medium">Duração</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">Observações</th>
                  <th className="w-28 py-2.5 pr-4" />
                </tr>
              </thead>
              {grupos.map((g) => (
                <tbody key={g.data} className="border-b border-line last:border-0">
                  <tr className="bg-canvas">
                    <td colSpan={7} className="py-1.5 pl-5 text-xs font-medium text-ink-2">
                      {dataRelativa(g.data)}
                      <span className="font-normal text-muted">
                        ,{" "}
                        {parseISODate(g.data).toLocaleDateString(
                          "pt-BR",
                          ["Hoje", "Amanhã", "Ontem"].includes(dataRelativa(g.data))
                            ? { weekday: "long", day: "numeric", month: "long" }
                            : { weekday: "long" },
                        )}
                      </span>
                    </td>
                  </tr>
                  {g.itens.map((s) => {
                    const pendente = s.status === "agendada" && jaPassou(s.data, s.hora_fim);
                    return (
                      <tr key={s.id} onClick={() => setDetalhe(s.id)} className="cursor-pointer border-t border-line transition-colors first:border-0 hover:bg-canvas">
                        <td className={cx("tnum py-3 pl-5 pr-3 font-medium", s.status === "cancelada" ? "text-faint line-through" : "text-ink")}>
                          {s.hora_inicio}
                          <span className="font-normal text-muted">–{s.hora_fim}</span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar nome={s.aluno_nome ?? "?"} id={s.aluno_id} size="sm" />
                            <Link
                              to={`/alunos/${s.aluno_id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="truncate font-medium text-ink hover:text-navy hover:underline"
                            >
                              {s.aluno_nome}
                            </Link>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-ink-2">{capitalizar(s.tipo)}</td>
                        <td className="tnum px-3 py-3 text-ink-2">{formatDuracao(duracaoMin(s.hora_inicio, s.hora_fim))}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={s.status} />
                            {pendente && <span className="text-[11.5px] font-medium text-amber">sem registro</span>}
                          </div>
                        </td>
                        <td className="max-w-[220px] truncate px-3 py-3 text-muted">{s.observacoes ?? "—"}</td>
                        <td className="py-3 pr-4" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end">
                            {s.status === "agendada" && (
                              <>
                                <IconButton
                                  label="Registrar presença"
                                  size="sm"
                                  onClick={() => status.mutate({ id: s.id, status: "realizada" })}
                                  className="hover:bg-emerald-50 hover:text-emerald-700"
                                >
                                  <Check className="size-4" />
                                </IconButton>
                                <IconButton
                                  label="Marcar falta"
                                  size="sm"
                                  onClick={() => status.mutate({ id: s.id, status: "falta" })}
                                  className="hover:bg-amber-50 hover:text-amber"
                                >
                                  <UserX className="size-4" />
                                </IconButton>
                              </>
                            )}
                            <ActionMenu items={acoes(s)} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </Panel>

      <SessaoDetalheModal sessaoId={detalhe} onClose={() => setDetalhe(null)} />
    </div>
  );
}
