// Endpoints dos módulos: conta, evolução, financeiro, inteligência, assistente e mensagens.
import { http } from "./http";
import type * as T from "../types/modulos";

const dados = <X>(p: Promise<{ data: X }>) => p.then((r) => r.data);
const nada = (p: Promise<unknown>) => p.then(() => undefined);

export const contaApi = {
  minha: () => dados(http.get<T.Conta>("/conta")),
  criar: (c: T.ContaCriar) => dados(http.post<T.Conta>("/conta", c)),
  entrar: (c: { email: string; senha: string }) => dados(http.post<T.Conta>("/conta/entrar", c)),
  sair: () => nada(http.post("/conta/sair")),
  atualizar: (c: T.ContaAtualizar) => dados(http.put<T.Conta>("/conta", c)),
  trocarSenha: (c: { senha_atual: string; senha_nova: string }) => nada(http.put("/conta/senha", c)),
  exportar: () => dados(http.get<Blob>("/conta/dados", { responseType: "blob" })),
  exportarAluno: (id: number) => dados(http.get<Blob>(`/alunos/${id}/dados`, { responseType: "blob" })),
  excluir: (senha: string) => nada(http.post("/conta/excluir", { senha })),
};

export const progressoApi = {
  indicadores: () => dados(http.get<T.Indicador[]>("/indicadores")),
  criarIndicador: (i: T.IndicadorPayload) => dados(http.post<T.Indicador>("/indicadores", i)),
  atualizarIndicador: ({ id, ativo, nome, unidade, melhor }: T.Indicador) =>
    dados(http.put<T.Indicador>(`/indicadores/${id}`, { nome, unidade, melhor }, { params: { ativo } })),
  avaliacoes: (alunoId: number) => dados(http.get<T.Avaliacao[]>(`/alunos/${alunoId}/avaliacoes`)),
  registrarAvaliacao: (alunoId: number, a: Omit<T.Avaliacao, "id">) =>
    dados(http.post<T.Avaliacao>(`/alunos/${alunoId}/avaliacoes`, a)),
  excluirAvaliacao: (id: number) => nada(http.delete(`/avaliacoes/${id}`)),
  progresso: (alunoId: number, params: { inicio?: string; fim?: string }) =>
    dados(http.get<T.Progresso>(`/alunos/${alunoId}/progresso`, { params })),
  criarMeta: (alunoId: number, m: T.MetaPayload) => dados(http.post<T.Meta>(`/alunos/${alunoId}/metas`, m)),
  alterarMeta: (id: number, status: T.Meta["status"]) => nada(http.patch(`/metas/${id}`, { status })),
  excluirMeta: (id: number) => nada(http.delete(`/metas/${id}`)),
};

export const financeiroApi = {
  resumo: (params: { mes: string; janela: number }) => dados(http.get<T.ResumoFinanceiro>("/financeiro/resumo", { params })),
  lancamentos: () => dados(http.get<T.Lancamento[]>("/financeiro/lancamentos")),
  criar: (l: T.LancamentoPayload) => dados(http.post<T.Lancamento[]>("/financeiro/lancamentos", l)),
  atualizar: (id: number, l: T.LancamentoPayload) => dados(http.put<T.Lancamento>(`/financeiro/lancamentos/${id}`, l)),
  pagamento: (id: number, pago_em: string | null) =>
    dados(http.patch<T.Lancamento>(`/financeiro/lancamentos/${id}/pagamento`, { pago_em })),
  excluir: (id: number) => nada(http.delete(`/financeiro/lancamentos/${id}`)),
};

export const inteligenciaApi = {
  negocio: (dias: number) => dados(http.get<T.Negocio>("/inteligencia/negocio", { params: { dias } })),
  previsoes: () => dados(http.get<T.Previsoes>("/inteligencia/previsoes")),
  alertas: () => dados(http.get<T.Alerta[]>("/alertas")),
  perguntar: (mensagem: string) => dados(http.post<T.RespostaAssistente>("/assistente", { mensagem })),
};

export const mensagensApi = {
  historico: () => dados(http.get<T.Mensagem[]>("/mensagens")),
  pendentes: () => dados(http.get<T.RascunhoMensagem[]>("/mensagens/pendentes")),
  rascunho: (tipo: "retencao" | "cobranca", aluno_id: number) =>
    dados(http.get<T.RascunhoMensagem>("/mensagens/rascunho", { params: { tipo, aluno_id } })),
  // O servidor de e-mail pode demorar mais que uma consulta comum
  enviar: (m: T.MensagemPayload) =>
    dados(http.post<Pick<T.Mensagem, "id" | "status" | "erro">>("/mensagens", m, { timeout: 45000 })),
};
