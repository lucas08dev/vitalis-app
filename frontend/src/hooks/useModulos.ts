// Consultas e mutações dos módulos. Tudo fica sob a chave "analise", que é invalidada
// por qualquer gravação: uma presença registrada muda ocupação, previsões e alertas.
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useToast } from "../contexts/ToastContext";
import { mensagemErro } from "../services/http";
import { financeiroApi, inteligenciaApi, mensagensApi, progressoApi } from "../services/modulos";
import type {
  Avaliacao,
  Indicador,
  IndicadorPayload,
  LancamentoPayload,
  MensagemPayload,
  Meta,
  MetaPayload,
} from "../types/modulos";

const K = "analise";

export const useNegocio = (dias: number) =>
  useQuery({ queryKey: [K, "negocio", dias], queryFn: () => inteligenciaApi.negocio(dias), placeholderData: (a) => a });
export const usePrevisoes = (enabled = true) =>
  useQuery({ queryKey: [K, "previsoes"], queryFn: inteligenciaApi.previsoes, enabled });
export const useAlertas = () =>
  useQuery({ queryKey: [K, "alertas"], queryFn: inteligenciaApi.alertas, refetchInterval: 5 * 60_000 });
export const useResumoFinanceiro = (mes: string, janela: number) =>
  useQuery({
    queryKey: [K, "financeiro", mes, janela],
    queryFn: () => financeiroApi.resumo({ mes, janela }),
    placeholderData: (a) => a,
  });
export const useLancamentos = () => useQuery({ queryKey: [K, "lancamentos"], queryFn: financeiroApi.lancamentos });
export const useIndicadores = () => useQuery({ queryKey: [K, "indicadores"], queryFn: progressoApi.indicadores });
export const useProgresso = (alunoId: number | null, filtro: { inicio?: string; fim?: string } = {}) =>
  useQuery({
    queryKey: [K, "progresso", alunoId, filtro],
    queryFn: () => progressoApi.progresso(alunoId!, filtro),
    enabled: alunoId != null && Number.isFinite(alunoId),
  });
export const useAvaliacoes = (alunoId: number | null) =>
  useQuery({
    queryKey: [K, "avaliacoes", alunoId],
    queryFn: () => progressoApi.avaliacoes(alunoId!),
    enabled: alunoId != null && Number.isFinite(alunoId),
  });
export const useMensagens = () => useQuery({ queryKey: [K, "mensagens"], queryFn: mensagensApi.historico });
export const useMensagensPendentes = () =>
  useQuery({ queryKey: [K, "mensagens-pendentes"], queryFn: mensagensApi.pendentes });

/** Mutação que atualiza as análises e avisa o resultado. */
function useGravar<V, R>(
  fn: (v: V) => Promise<R>,
  sucesso: (r: R, v: V) => string | null,
  falha: string,
  extras: QueryKey[] = [],
) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, v) => {
      for (const queryKey of [[K], ...extras]) qc.invalidateQueries({ queryKey });
      const msg = sucesso(r, v);
      if (msg) toast.success(msg);
    },
    onError: (e) => toast.error(falha, mensagemErro(e)),
  });
}

export const useSalvarLancamento = () =>
  useGravar(
    ({ id, dados }: { id?: number; dados: LancamentoPayload }): Promise<unknown> =>
      id ? financeiroApi.atualizar(id, dados) : financeiroApi.criar(dados),
    (_, v) => (v.id ? "Lançamento atualizado" : "Lançamento salvo"),
    "Não foi possível salvar o lançamento",
  );
export const usePagamento = () =>
  useGravar(
    ({ id, pago_em }: { id: number; pago_em: string | null }) => financeiroApi.pagamento(id, pago_em),
    (l) => (l.pago_em ? "Pagamento registrado" : "Lançamento voltou para pendente"),
    "Não foi possível alterar o pagamento",
  );
export const useExcluirLancamento = () =>
  useGravar((id: number) => financeiroApi.excluir(id), () => "Lançamento excluído", "Não foi possível excluir o lançamento");

export const useSalvarIndicador = () =>
  useGravar(
    (i: Indicador | IndicadorPayload) =>
      "id" in i ? progressoApi.atualizarIndicador(i) : progressoApi.criarIndicador(i),
    () => "Indicador salvo",
    "Não foi possível salvar o indicador",
  );
export const useRegistrarAvaliacao = () =>
  useGravar(
    ({ alunoId, dados }: { alunoId: number; dados: Omit<Avaliacao, "id"> }) => progressoApi.registrarAvaliacao(alunoId, dados),
    () => "Avaliação registrada",
    "Não foi possível registrar a avaliação",
  );
export const useExcluirAvaliacao = () =>
  useGravar((id: number) => progressoApi.excluirAvaliacao(id), () => "Avaliação excluída", "Não foi possível excluir a avaliação");
export const useCriarMeta = () =>
  useGravar(
    ({ alunoId, dados }: { alunoId: number; dados: MetaPayload }) => progressoApi.criarMeta(alunoId, dados),
    () => "Meta criada",
    "Não foi possível criar a meta",
  );
export const useAlterarMeta = () =>
  useGravar(
    ({ id, status }: { id: number; status: Meta["status"] }) => progressoApi.alterarMeta(id, status),
    (_, v) => (v.status === "concluida" ? "Meta concluída" : v.status === "ativa" ? "Meta reaberta" : "Meta encerrada"),
    "Não foi possível alterar a meta",
  );
export const useExcluirMeta = () =>
  useGravar((id: number) => progressoApi.excluirMeta(id), () => "Meta excluída", "Não foi possível excluir a meta");

export const useEnviarMensagem = () =>
  useGravar((m: MensagemPayload) => mensagensApi.enviar(m), () => null, "Não foi possível enviar a mensagem");
