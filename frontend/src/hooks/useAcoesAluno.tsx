import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarPlus, CircleDollarSign, ClipboardPen, Download, MessageCircle, Pencil, Power, Trash2, TrendingUp, UserRound } from "lucide-react";
import type { MenuItem } from "../components/ui/Menu";
import { useAcoes } from "../contexts/AcoesContext";
import { useConfirm } from "../contexts/ConfirmContext";
import { useToast } from "../contexts/ToastContext";
import { mensagemErro } from "../services/http";
import { contaApi } from "../services/modulos";
import { baixar } from "../utils/arquivo";
import type { Aluno } from "../types/api";
import { useAlternarAtivo, useExcluirAluno } from "./useApi";

/** Ações de um aluno, reutilizadas na listagem e no perfil. */
export function useAcoesAluno() {
  const navigate = useNavigate();
  const { agendar, editarAluno, escreverMensagem, lancar, registrarEvolucao } = useAcoes();
  const toast = useToast();
  const confirm = useConfirm();
  const alternar = useAlternarAtivo();
  const excluir = useExcluirAluno();

  return useCallback(
    (a: Aluno, opts: { noPerfil?: boolean } = {}): MenuItem[] => [
      { label: "Ver perfil", icon: <UserRound />, hidden: opts.noPerfil, onSelect: () => navigate(`/alunos/${a.id}`) },
      { label: "Editar cadastro", icon: <Pencil />, onSelect: () => editarAluno(a) },
      { label: "Agendar sessão", icon: <CalendarPlus />, hidden: !a.ativo, onSelect: () => agendar({ aluno_id: a.id }) },
      { label: "Registrar evolução", icon: <ClipboardPen />, onSelect: () => registrarEvolucao({ aluno_id: a.id }) },
      { label: "Ver evolução", icon: <TrendingUp />, onSelect: () => navigate(`/evolucao?aluno=${a.id}`) },
      { label: "Escrever mensagem", icon: <MessageCircle />, onSelect: () => escreverMensagem({ tipo: "retencao", aluno_id: a.id }) },
      { label: "Lançar cobrança", icon: <CircleDollarSign />, onSelect: () => lancar({ tipo: "receita", aluno_id: a.id }) },
      {
        label: "Baixar dados",
        icon: <Download />,
        onSelect: async () => {
          try {
            baixar(await contaApi.exportarAluno(a.id), `vitalis-dados-${a.nome.toLowerCase().replace(/[^\p{L}\d]+/gu, "-")}.json`);
          } catch (e) {
            toast.error("Não foi possível baixar os dados", mensagemErro(e));
          }
        },
      },
      {
        label: a.ativo ? "Desativar" : "Reativar",
        icon: <Power />,
        onSelect: async () => {
          if (a.ativo) {
            const ok = await confirm({
              title: `Desativar ${a.nome}?`,
              description:
                "O cadastro e o histórico continuam salvos, mas não será possível agendar novas sessões até reativar.",
              confirmLabel: "Desativar",
            });
            if (!ok) return;
          }
          alternar.mutate({ id: a.id, ativo: !a.ativo });
        },
      },
      {
        label: "Excluir",
        icon: <Trash2 />,
        danger: true,
        onSelect: async () => {
          const ok = await confirm({
            title: `Excluir ${a.nome}?`,
            description:
              "O cadastro, as sessões, as evoluções, as avaliações e as mensagens serão apagados. Os lançamentos financeiros ficam, sem o nome. Isso não pode ser desfeito. Para apenas pausar o acompanhamento, use Desativar.",
            confirmLabel: "Excluir definitivamente",
            danger: true,
          });
          if (ok) excluir.mutate(a.id, { onSuccess: () => opts.noPerfil && navigate("/alunos") });
        },
      },
    ],
    [agendar, alternar, confirm, editarAluno, escreverMensagem, excluir, lancar, navigate, registrarEvolucao, toast],
  );
}
