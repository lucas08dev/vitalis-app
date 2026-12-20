// Controla os modais globais (agendar, reagendar, cadastrar aluno, registrar evolução)
// e expõe as ações de sessão, reutilizadas em todas as telas.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { CalendarClock, CheckCheck, CircleDollarSign, ClipboardPen, RotateCcw, Trash2, UserX, XCircle } from "lucide-react";
import { AlunoFormModal } from "../components/forms/AlunoFormModal";
import { EvolucaoFormModal, type EvolucaoPrefill } from "../components/forms/EvolucaoFormModal";
import { AvaliacaoFormModal } from "../components/forms/AvaliacaoFormModal";
import { LancamentoFormModal, type LancamentoPrefill } from "../components/forms/LancamentoFormModal";
import { MensagemModal, type MensagemInicial } from "../components/forms/MensagemModal";
import { MetaFormModal } from "../components/forms/MetaFormModal";
import { SessaoFormModal, type SessaoPrefill } from "../components/forms/SessaoFormModal";
import type { MenuItem } from "../components/ui/Menu";
import { useAlterarStatus, useExcluirSessao } from "../hooks/useApi";
import type { Aluno, Sessao } from "../types/api";
import type { Lancamento } from "../types/modulos";
import { formatDataCurta, formatDataLonga } from "../utils/date";
import { capitalizar } from "../utils/format";
import { useConfirm } from "./ConfirmContext";

interface AcoesCtx {
  agendar: (prefill?: SessaoPrefill) => void;
  reagendar: (s: Sessao) => void;
  editarAluno: (a?: Aluno | null, onSaved?: (a: Aluno) => void) => void;
  registrarEvolucao: (prefill?: EvolucaoPrefill) => void;
  avaliar: (alunoId: number) => void;
  novaMeta: (alunoId: number) => void;
  lancar: (prefill?: LancamentoPrefill, original?: Lancamento) => void;
  escreverMensagem: (inicial: MensagemInicial) => void;
}

const Ctx = createContext<AcoesCtx | null>(null);

export function AcoesProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<{ prefill?: SessaoPrefill; original?: Sessao } | null>(null);
  const [aluno, setAluno] = useState<{ aluno?: Aluno | null; onSaved?: (a: Aluno) => void } | null>(null);
  const [evolucao, setEvolucao] = useState<{ prefill?: EvolucaoPrefill } | null>(null);
  const [avaliacao, setAvaliacao] = useState<number | null>(null);
  const [meta, setMeta] = useState<number | null>(null);
  const [lancamento, setLancamento] = useState<{ prefill?: LancamentoPrefill; original?: Lancamento } | null>(null);
  const [mensagem, setMensagem] = useState<MensagemInicial | null>(null);

  const api = useMemo<AcoesCtx>(
    () => ({
      agendar: (prefill) => setSessao({ prefill }),
      reagendar: (original) => setSessao({ original }),
      editarAluno: (a, onSaved) => setAluno({ aluno: a, onSaved }),
      registrarEvolucao: (prefill) => setEvolucao({ prefill }),
      avaliar: setAvaliacao,
      novaMeta: setMeta,
      lancar: (prefill, original) => setLancamento({ prefill, original }),
      escreverMensagem: setMensagem,
    }),
    [],
  );

  const fecharSessao = useCallback(() => setSessao(null), []);
  const fecharAluno = useCallback(() => setAluno(null), []);
  const fecharEvolucao = useCallback(() => setEvolucao(null), []);
  const fecharAvaliacao = useCallback(() => setAvaliacao(null), []);
  const fecharMeta = useCallback(() => setMeta(null), []);
  const fecharLancamento = useCallback(() => setLancamento(null), []);
  const fecharMensagem = useCallback(() => setMensagem(null), []);

  return (
    <Ctx.Provider value={api}>
      {children}
      <SessaoFormModal open={!!sessao} onClose={fecharSessao} prefill={sessao?.prefill} original={sessao?.original} />
      <AlunoFormModal open={!!aluno} onClose={fecharAluno} aluno={aluno?.aluno} onSaved={aluno?.onSaved} />
      <EvolucaoFormModal open={!!evolucao} onClose={fecharEvolucao} prefill={evolucao?.prefill} />
      <AvaliacaoFormModal open={avaliacao != null} onClose={fecharAvaliacao} alunoId={avaliacao ?? undefined} />
      <MetaFormModal open={meta != null} onClose={fecharMeta} alunoId={meta ?? undefined} />
      <LancamentoFormModal open={!!lancamento} onClose={fecharLancamento} prefill={lancamento?.prefill} original={lancamento?.original} />
      <MensagemModal open={!!mensagem} onClose={fecharMensagem} inicial={mensagem ?? undefined} />
    </Ctx.Provider>
  );
}

export function useAcoes() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAcoes precisa estar dentro de AcoesProvider");
  return ctx;
}

/** Ações disponíveis para uma sessão, conforme o status atual. */
export function useAcoesSessao() {
  const { lancar, reagendar, registrarEvolucao } = useAcoes();
  const confirm = useConfirm();
  const status = useAlterarStatus();
  const excluir = useExcluirSessao();

  return useCallback(
    (s: Sessao): MenuItem[] => {
      const quando = `${formatDataLonga(s.data)}, ${s.hora_inicio}–${s.hora_fim}`;
      const agendada = s.status === "agendada";
      return [
        {
          label: "Registrar presença",
          icon: <CheckCheck />,
          hidden: !agendada,
          onSelect: () => status.mutate({ id: s.id, status: "realizada" }),
        },
        {
          label: "Finalizar com registro",
          icon: <ClipboardPen />,
          hidden: !agendada,
          onSelect: () =>
            status.mutate(
              { id: s.id, status: "realizada" },
              { onSuccess: () => registrarEvolucao({ aluno_id: s.aluno_id, sessao_id: s.id, data: s.data }) },
            ),
        },
        {
          label: "Registrar evolução",
          icon: <ClipboardPen />,
          hidden: s.status !== "realizada",
          onSelect: () => registrarEvolucao({ aluno_id: s.aluno_id, sessao_id: s.id, data: s.data }),
        },
        {
          label: "Lançar cobrança",
          icon: <CircleDollarSign />,
          hidden: s.status !== "realizada" && s.status !== "falta",
          onSelect: () =>
            lancar({
              tipo: "receita",
              aluno_id: s.aluno_id,
              sessao_id: s.id,
              categoria: capitalizar(s.tipo),
              descricao: `${capitalizar(s.tipo)} em ${formatDataCurta(s.data)}`,
              vencimento: s.data,
            }),
        },
        {
          label: "Marcar falta",
          icon: <UserX />,
          hidden: !agendada,
          onSelect: () => status.mutate({ id: s.id, status: "falta" }),
        },
        {
          label: "Reagendar",
          icon: <CalendarClock />,
          hidden: !agendada,
          onSelect: () => reagendar(s),
        },
        {
          label: "Voltar para agendada",
          icon: <RotateCcw />,
          hidden: s.status !== "realizada" && s.status !== "falta",
          onSelect: () => status.mutate({ id: s.id, status: "agendada" }),
        },
        {
          label: "Cancelar sessão",
          icon: <XCircle />,
          hidden: !agendada,
          danger: true,
          onSelect: async () => {
            const ok = await confirm({
              title: "Cancelar sessão?",
              description: `A sessão de ${s.aluno_nome} em ${quando} será cancelada e o horário ficará livre para outro agendamento.`,
              confirmLabel: "Cancelar sessão",
              danger: true,
            });
            if (ok) status.mutate({ id: s.id, status: "cancelada" });
          },
        },
        {
          label: "Excluir sessão",
          icon: <Trash2 />,
          danger: true,
          onSelect: async () => {
            const ok = await confirm({
              title: "Excluir sessão?",
              description: `A sessão de ${s.aluno_nome} em ${quando} será apagada do histórico. Isso não pode ser desfeito.`,
              confirmLabel: "Excluir sessão",
              danger: true,
            });
            if (ok) excluir.mutate(s.id);
          },
        },
      ];
    },
    [confirm, excluir, lancar, reagendar, registrarEvolucao, status],
  );
}
