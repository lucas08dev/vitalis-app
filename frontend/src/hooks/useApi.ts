// Hooks de dados com React Query: cache compartilhado, deduplicação de requisições
// e invalidação automática após cadastros, edições e exclusões.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agendaApi, alunosApi, evolucoesApi, faqApi, sessoesApi } from "../services/api";
import { mensagemErro } from "../services/http";
import { useToast } from "../contexts/ToastContext";
import type {
  AlunoPayload,
  AlunoUpdate,
  EvolucaoPayload,
  Expediente,
  Sessao,
  SessaoPayload,
  StatusSessao,
} from "../types/api";

export const qk = {
  alunos: ["alunos"] as const,
  aluno: (id: number) => ["alunos", id] as const,
  sessoes: ["sessoes"] as const,
  sessoesAluno: (id: number) => ["sessoes", "aluno", id] as const,
  evolucoes: (id: number, filtro?: object) => ["evolucoes", id, filtro ?? {}] as const,
  resumo: (id: number) => ["evolucoes", id, "resumo"] as const,
  expediente: ["agenda", "expediente"] as const,
  livres: (data: string, duracao: number, intervalo: number) =>
    ["agenda", "livres", data, duracao, intervalo] as const,
};

// ---------- Consultas ----------

/** Perguntas frequentes do dashboard (só mudam quando a API é reiniciada). */
export const useFaq = (aberto: boolean) =>
  useQuery({ queryKey: ["faq"], queryFn: faqApi.listar, enabled: aberto, staleTime: Infinity });

/** Todos os alunos (ativos e inativos) — uma única requisição compartilhada pelas telas. */
export const useAlunos = () =>
  useQuery({ queryKey: qk.alunos, queryFn: () => alunosApi.listar({ apenas_ativos: false }) });

export const useAluno = (id: number) =>
  useQuery({ queryKey: qk.aluno(id), queryFn: () => alunosApi.obter(id), enabled: Number.isFinite(id) });

/** Todas as sessões — base da agenda, do dashboard e dos relatórios. */
export const useSessoes = () => useQuery({ queryKey: qk.sessoes, queryFn: () => sessoesApi.listar() });

export const useSessoesAluno = (id: number) =>
  useQuery({ queryKey: qk.sessoesAluno(id), queryFn: () => alunosApi.sessoes(id), enabled: Number.isFinite(id) });

export const useEvolucoes = (id: number | null, filtro: { data_inicio?: string; data_fim?: string } = {}) =>
  useQuery({
    queryKey: qk.evolucoes(id ?? -1, filtro),
    queryFn: () => evolucoesApi.listar(id!, filtro),
    enabled: id != null,
  });

export const useResumoEvolucao = (id: number | null) =>
  useQuery({ queryKey: qk.resumo(id ?? -1), queryFn: () => evolucoesApi.resumo(id!), enabled: id != null });

export const useExpediente = () => useQuery({ queryKey: qk.expediente, queryFn: agendaApi.expediente });

export const useHorariosLivres = (data: string, duracao: number, intervalo: number, enabled = true) =>
  useQuery({
    queryKey: qk.livres(data, duracao, intervalo),
    queryFn: () => agendaApi.horariosLivres({ data, duracao, intervalo }),
    enabled: enabled && !!data,
  });

// ---------- Mutações ----------

function useInvalidar() {
  const qc = useQueryClient();
  return (...chaves: (readonly unknown[])[]) =>
    Promise.all([...chaves, ["analise"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export function useSalvarAluno() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, dados }: { id?: number; dados: AlunoPayload | AlunoUpdate }) =>
      id ? alunosApi.atualizar(id, dados) : alunosApi.criar(dados as AlunoPayload),
    onSuccess: (aluno, { id }) => {
      invalidar(qk.alunos, qk.sessoes);
      toast.success(id ? "Cadastro atualizado" : "Aluno cadastrado", aluno.nome);
    },
    onError: (e) => toast.error("Não foi possível salvar o cadastro", mensagemErro(e)),
  });
}

export function useAlternarAtivo() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, ativo }: { id: number; ativo: boolean }) => alunosApi.atualizar(id, { ativo }),
    onSuccess: (aluno) => {
      invalidar(qk.alunos);
      toast.success(aluno.ativo ? "Aluno reativado" : "Aluno desativado", aluno.nome);
    },
    onError: (e) => toast.error("Não foi possível alterar o status", mensagemErro(e)),
  });
}

export function useExcluirAluno() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: number) => alunosApi.excluir(id),
    onSuccess: () => {
      invalidar(qk.alunos, qk.sessoes, ["evolucoes"], ["agenda"]);
      toast.success("Aluno excluído", "As sessões e evoluções dele também foram removidas.");
    },
    onError: (e) => toast.error("Não foi possível excluir", mensagemErro(e)),
  });
}

export function useAgendarSessao() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: (dados: SessaoPayload) => sessoesApi.agendar(dados),
    onSuccess: (s) => {
      invalidar(qk.sessoes, ["agenda"], ["evolucoes", s.aluno_id]);
      toast.success("Sessão agendada", `${s.aluno_nome} às ${s.hora_inicio}`);
    },
    onError: (e) => toast.error("Não foi possível agendar", mensagemErro(e)),
  });
}

/** Muda data e horário da mesma sessão. Se o novo horário for recusado, nada é alterado. */
export function useReagendarSessao() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ original, dados }: { original: Sessao; dados: SessaoPayload }) =>
      sessoesApi.reagendar(original.id, dados),
    onSuccess: (s) => {
      invalidar(qk.sessoes, ["agenda"], ["evolucoes", s.aluno_id]);
      toast.success("Sessão reagendada", `${s.aluno_nome} agora às ${s.hora_inicio}`);
    },
    onError: (e) => toast.error("Não foi possível reagendar", mensagemErro(e)),
  });
}

const MSG_STATUS: Record<StatusSessao, string> = {
  realizada: "Presença registrada",
  falta: "Falta registrada",
  cancelada: "Sessão cancelada",
  agendada: "Sessão reaberta",
};

export function useAlterarStatus() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: StatusSessao }) => sessoesApi.alterarStatus(id, status),
    onSuccess: (s) => {
      invalidar(qk.sessoes, ["agenda"], ["evolucoes", s.aluno_id]);
      toast.success(MSG_STATUS[s.status], `${s.aluno_nome}, ${s.hora_inicio}–${s.hora_fim}`);
    },
    onError: (e) => toast.error("Não foi possível alterar a sessão", mensagemErro(e)),
  });
}

export function useExcluirSessao() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: (id: number) => sessoesApi.excluir(id),
    onSuccess: () => {
      invalidar(qk.sessoes, ["agenda"], ["evolucoes"]);
      toast.success("Sessão excluída");
    },
    onError: (e) => toast.error("Não foi possível excluir a sessão", mensagemErro(e)),
  });
}

export function useRegistrarEvolucao() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ alunoId, dados }: { alunoId: number; dados: EvolucaoPayload }) =>
      evolucoesApi.registrar(alunoId, dados),
    onSuccess: (_, { alunoId }) => {
      invalidar(["evolucoes", alunoId]);
      toast.success("Evolução registrada");
    },
    onError: (e) => toast.error("Não foi possível registrar a evolução", mensagemErro(e)),
  });
}

export function useSalvarExpediente() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: (dados: Expediente) => agendaApi.definirExpediente(dados),
    onSuccess: () => invalidar(["agenda"]),
    onError: (e) => toast.error("Não foi possível salvar o expediente", mensagemErro(e)),
  });
}

export function useRemoverExpediente() {
  const invalidar = useInvalidar();
  const toast = useToast();
  return useMutation({
    mutationFn: (dia: number) => agendaApi.removerExpediente(dia),
    onSuccess: () => invalidar(["agenda"]),
    onError: (e) => toast.error("Não foi possível fechar o dia", mensagemErro(e)),
  });
}
