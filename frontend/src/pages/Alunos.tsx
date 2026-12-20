import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowDownUp, Search, UserPlus, Users } from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Input, Select } from "../components/ui/Field";
import { Avatar, Badge, EmptyState, ErrorState, Panel, Segmented, SkeletonRows } from "../components/ui/Display";
import { ActionMenu } from "../components/ui/Menu";
import { useAcoes } from "../contexts/AcoesContext";
import { useAcoesAluno } from "../hooks/useAcoesAluno";
import { useAlunos, useSessoes } from "../hooks/useApi";
import { mensagemErro } from "../services/http";
import { dataRelativa, formatData, hojeISO, idade } from "../utils/date";
import { cx, formatTelefone } from "../utils/format";

type FiltroStatus = "ativos" | "inativos" | "todos";
type Ordem = "nome" | "recentes" | "sessoes";

const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export default function Alunos() {
  const { data: alunos = [], isLoading, error, refetch } = useAlunos();
  const { data: sessoes = [] } = useSessoes();
  const { editarAluno } = useAcoes();
  const acoesAluno = useAcoesAluno();
  const navigate = useNavigate();

  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState<FiltroStatus>("ativos");
  const [objetivo, setObjetivo] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("nome");

  // Estatísticas por aluno derivadas das sessões reais
  const porAluno = useMemo(() => {
    const hoje = hojeISO();
    const m = new Map<number, { realizadas: number; proxima?: string; ultima?: string }>();
    for (const s of sessoes) {
      const e = m.get(s.aluno_id) ?? { realizadas: 0 };
      if (s.status === "realizada") {
        e.realizadas++;
        if (!e.ultima || s.data > e.ultima) e.ultima = s.data;
      }
      if (s.status === "agendada" && s.data >= hoje && (!e.proxima || s.data < e.proxima)) e.proxima = s.data;
      m.set(s.aluno_id, e);
    }
    return m;
  }, [sessoes]);

  const objetivos = useMemo(
    () => [...new Set(alunos.map((a) => a.objetivo).filter(Boolean) as string[])].sort(),
    [alunos],
  );

  const lista = useMemo(() => {
    const termo = normalizar(busca.trim());
    const filtrados = alunos.filter(
      (a) =>
        (status === "todos" || (status === "ativos" ? a.ativo : !a.ativo)) &&
        (!objetivo || a.objetivo === objetivo) &&
        (!termo || normalizar(`${a.nome} ${a.email ?? ""} ${a.telefone ?? ""}`).includes(termo)),
    );
    return filtrados.sort((a, b) => {
      if (ordem === "recentes") return b.criado_em.localeCompare(a.criado_em);
      if (ordem === "sessoes") return (porAluno.get(b.id)?.realizadas ?? 0) - (porAluno.get(a.id)?.realizadas ?? 0);
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [alunos, busca, status, objetivo, ordem, porAluno]);

  const ativos = alunos.filter((a) => a.ativo).length;

  return (
    <div>
      <PageHeader
        title="Alunos e pacientes"
        description={
          isLoading || error
            ? "Cadastros de quem você acompanha"
            : `${ativos} ${ativos === 1 ? "ativo" : "ativos"} de ${alunos.length} cadastrados`
        }
        actions={
          <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => editarAluno(null, (a) => navigate(`/alunos/${a.id}`))}>
            Cadastrar
          </Button>
        }
      />

      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <div className="lg:w-80">
            <Input
              icon={<Search className="size-4" />}
              placeholder="Buscar por nome, e-mail ou telefone"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <Segmented
              label="Status"
              value={status}
              onChange={setStatus}
              options={[
                { value: "ativos", label: "Ativos" },
                { value: "inativos", label: "Inativos" },
                { value: "todos", label: "Todos" },
              ]}
            />
            <div className="w-48">
              <Select value={objetivo} onChange={(e) => setObjetivo(e.target.value)} aria-label="Objetivo">
                <option value="">Todos os objetivos</option>
                {objetivos.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </Select>
            </div>
            <div className="relative w-44">
              <Select value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)} aria-label="Ordenar" className="pl-8">
                <option value="nome">Nome (A–Z)</option>
                <option value="recentes">Cadastro recente</option>
                <option value="sessoes">Mais sessões</option>
              </Select>
              <ArrowDownUp className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            </div>
          </div>
        </div>

        {error ? (
          <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
        ) : isLoading ? (
          <div className="p-5">
            <SkeletonRows rows={6} />
          </div>
        ) : lista.length === 0 ? (
          alunos.length === 0 ? (
            <EmptyState
              icon={<Users className="size-5" />}
              title="Nenhum aluno cadastrado ainda"
              description="Cadastre seu primeiro aluno ou paciente para começar a montar a agenda."
              action={
                <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => editarAluno()}>
                  Cadastrar
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={<Search className="size-5" />}
              title="Nenhum resultado"
              description="Nenhum cadastro corresponde aos filtros. Tente outro termo ou mude o status."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setBusca("");
                    setObjetivo("");
                    setStatus("todos");
                  }}
                >
                  Limpar filtros
                </Button>
              }
            />
          )
        ) : (
          <>
            {/* Tabela (desktop) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-line text-xs text-muted">
                    <th className="py-2.5 pl-5 pr-3 font-medium">Nome</th>
                    <th className="px-3 py-2.5 font-medium">Contato</th>
                    <th className="px-3 py-2.5 font-medium">Objetivo</th>
                    <th className="px-3 py-2.5 text-right font-medium">Sessões</th>
                    <th className="px-3 py-2.5 font-medium">Próxima</th>
                    <th className="px-3 py-2.5 font-medium">Cadastro</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="w-12 py-2.5 pr-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {lista.map((a) => {
                    const st = porAluno.get(a.id);
                    const anos = idade(a.data_nascimento);
                    return (
                      <tr
                        key={a.id}
                        onClick={() => navigate(`/alunos/${a.id}`)}
                        className={cx("cursor-pointer transition-colors hover:bg-canvas", !a.ativo && "text-muted")}
                      >
                        <td className="py-3 pl-5 pr-3">
                          <div className="flex items-center gap-3">
                            <Avatar nome={a.nome} id={a.id} />
                            <div className="min-w-0">
                              <Link
                                to={`/alunos/${a.id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="block truncate font-medium text-ink hover:text-navy"
                              >
                                {a.nome}
                              </Link>
                              <p className="text-xs text-muted">{anos != null ? `${anos} anos` : "Idade não informada"}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <p className="truncate text-ink-2">{a.email ?? "—"}</p>
                          <p className="tnum text-xs text-muted">{formatTelefone(a.telefone)}</p>
                        </td>
                        <td className="px-3 py-3">
                          {a.objetivo ? <Badge>{a.objetivo}</Badge> : <span className="text-faint">—</span>}
                        </td>
                        <td className="tnum px-3 py-3 text-right font-medium text-ink">{st?.realizadas ?? 0}</td>
                        <td className="px-3 py-3 text-ink-2">{st?.proxima ? dataRelativa(st.proxima) : <span className="text-faint">—</span>}</td>
                        <td className="tnum px-3 py-3 text-muted">{formatData(a.criado_em)}</td>
                        <td className="px-3 py-3">
                          {a.ativo ? <Badge tone="positive">Ativo</Badge> : <Badge>Inativo</Badge>}
                        </td>
                        <td className="py-3 pr-4" onClick={(e) => e.stopPropagation()}>
                          <ActionMenu items={acoesAluno(a)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Cartões (celular) */}
            <ul className="divide-y divide-line md:hidden">
              {lista.map((a) => {
                const st = porAluno.get(a.id);
                return (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar nome={a.nome} id={a.id} />
                    <Link to={`/alunos/${a.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{a.nome}</p>
                      <p className="truncate text-xs text-muted">
                        {[a.objetivo, `${st?.realizadas ?? 0} sessões`].filter(Boolean).join(", ")}
                      </p>
                    </Link>
                    {!a.ativo && <Badge>Inativo</Badge>}
                    <ActionMenu items={acoesAluno(a)} />
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-line px-5 py-2.5 text-xs text-muted">
              {lista.length} {lista.length === 1 ? "cadastro" : "cadastros"} na lista
            </p>
          </>
        )}
      </Panel>
    </div>
  );
}
