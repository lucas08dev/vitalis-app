// Camada de serviços: um método por endpoint existente no back-end.
import { http } from "./http";
import type {
  AgendaDia,
  Aluno,
  AlunoPayload,
  AlunoUpdate,
  Evolucao,
  EvolucaoPayload,
  Expediente,
  ItemFaq,
  ResumoEvolucao,
  Sessao,
  SessaoPayload,
  StatusSessao,
} from "../types/api";

export const alunosApi = {
  listar: (params: { busca?: string; apenas_ativos?: boolean } = {}) =>
    http.get<Aluno[]>("/alunos", { params }).then((r) => r.data),
  obter: (id: number) => http.get<Aluno>(`/alunos/${id}`).then((r) => r.data),
  criar: (dados: AlunoPayload) => http.post<Aluno>("/alunos", dados).then((r) => r.data),
  atualizar: (id: number, dados: AlunoUpdate) =>
    http.put<Aluno>(`/alunos/${id}`, dados).then((r) => r.data),
  excluir: (id: number) => http.delete(`/alunos/${id}`).then(() => undefined),
  sessoes: (id: number) => http.get<Sessao[]>(`/alunos/${id}/sessoes`).then((r) => r.data),
};

export const evolucoesApi = {
  listar: (alunoId: number, params: { data_inicio?: string; data_fim?: string } = {}) =>
    http.get<Evolucao[]>(`/alunos/${alunoId}/evolucoes`, { params }).then((r) => r.data),
  registrar: (alunoId: number, dados: EvolucaoPayload) =>
    http.post<Evolucao>(`/alunos/${alunoId}/evolucoes`, dados).then((r) => r.data),
  resumo: (alunoId: number) =>
    http.get<ResumoEvolucao>(`/alunos/${alunoId}/evolucoes/resumo`).then((r) => r.data),
};

export const sessoesApi = {
  listar: (params: { data?: string; status?: StatusSessao } = {}) =>
    http.get<Sessao[]>("/sessoes", { params }).then((r) => r.data),
  obter: (id: number) => http.get<Sessao>(`/sessoes/${id}`).then((r) => r.data),
  agendar: (dados: SessaoPayload) => http.post<Sessao>("/sessoes", dados).then((r) => r.data),
  reagendar: (id: number, { aluno_id: _, ...dados }: SessaoPayload) =>
    http.put<Sessao>(`/sessoes/${id}/horario`, dados).then((r) => r.data),
  alterarStatus: (id: number, status: StatusSessao) =>
    http.patch<Sessao>(`/sessoes/${id}/status`, { status }).then((r) => r.data),
  excluir: (id: number) => http.delete(`/sessoes/${id}`).then(() => undefined),
};

export const agendaApi = {
  expediente: () => http.get<Expediente[]>("/expediente").then((r) => r.data),
  definirExpediente: (dados: Expediente) =>
    http.put<Expediente>("/expediente", dados).then((r) => r.data),
  removerExpediente: (diaSemana: number) =>
    http.delete(`/expediente/${diaSemana}`).then(() => undefined),
  horariosLivres: (params: { data: string; duracao?: number; intervalo?: number }) =>
    http.get<AgendaDia>("/agenda/horarios-livres", { params }).then((r) => r.data),
};

export const faqApi = {
  listar: () => http.get<ItemFaq[]>("/faq").then((r) => r.data),
};
