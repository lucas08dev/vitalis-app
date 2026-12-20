import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Clock, NotebookText, Tag } from "lucide-react";
import type { Sessao } from "../../types/api";
import { duracaoMin, formatDataLonga, formatDuracao } from "../../utils/date";
import { capitalizar, cx } from "../../utils/format";
import { useAcoesSessao } from "../../contexts/AcoesContext";
import { useSessoes } from "../../hooks/useApi";
import { Avatar, StatusBadge } from "../ui/Display";
import { Modal } from "../ui/Modal";

/** Detalhe de uma sessão com todas as ações disponíveis para o status atual. */
export function SessaoDetalheModal({ sessaoId, onClose }: { sessaoId: number | null; onClose: () => void }) {
  const { data: sessoes = [] } = useSessoes();
  const sessao = sessoes.find((s) => s.id === sessaoId) ?? null;
  const acoes = useAcoesSessao();

  return (
    <Modal open={sessaoId != null} onClose={onClose} title="Sessão" size="sm">
      {sessao ? <Conteudo sessao={sessao} acoes={acoes(sessao)} onClose={onClose} /> : <p className="text-sm text-muted">Esta sessão não existe mais.</p>}
    </Modal>
  );
}

function Conteudo({
  sessao,
  acoes,
  onClose,
}: {
  sessao: Sessao;
  acoes: ReturnType<ReturnType<typeof useAcoesSessao>>;
  onClose: () => void;
}) {
  const visiveis = acoes.filter((a) => !a.hidden);
  return (
    <div>
      <div className="flex items-center gap-3">
        <Avatar nome={sessao.aluno_nome ?? "?"} id={sessao.aluno_id} size="lg" />
        <div className="min-w-0 flex-1">
          <Link
            to={`/alunos/${sessao.aluno_id}`}
            onClick={onClose}
            className="block truncate text-[15px] font-semibold text-ink hover:text-navy hover:underline"
          >
            {sessao.aluno_nome}
          </Link>
          <div className="mt-1">
            <StatusBadge status={sessao.status} />
          </div>
        </div>
      </div>

      <dl className="mt-5 space-y-2.5 text-[13.5px]">
        <Linha icone={<CalendarDays />} termo="Data">{formatDataLonga(sessao.data)}</Linha>
        <Linha icone={<Clock />} termo="Horário">
          <span className="tnum">
            {sessao.hora_inicio}–{sessao.hora_fim}
          </span>{" "}
          <span className="text-muted">({formatDuracao(duracaoMin(sessao.hora_inicio, sessao.hora_fim))})</span>
        </Linha>
        <Linha icone={<Tag />} termo="Tipo">{capitalizar(sessao.tipo)}</Linha>
        {sessao.observacoes && <Linha icone={<NotebookText />} termo="Observações">{sessao.observacoes}</Linha>}
      </dl>

      <div className="mt-5 grid grid-cols-2 gap-1.5 border-t border-line pt-4">
        {visiveis.map((a) => (
          <button
            key={a.label}
            onClick={() => {
              onClose();
              a.onSelect();
            }}
            className={cx(
              "flex h-9 items-center gap-2 rounded-lg border px-3 text-left text-[13px] font-medium transition-colors [&>svg]:size-4",
              a.danger
                ? "border-rose-100 text-rose hover:bg-rose-50"
                : "border-line text-ink-2 hover:bg-sunken hover:text-ink",
            )}
          >
            {a.icon}
            <span className="truncate">{a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Linha({ icone, termo, children }: { icone: ReactNode; termo: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="flex w-28 shrink-0 items-center gap-2 text-muted [&>svg]:size-4 [&>svg]:text-faint">
        {icone}
        {termo}
      </dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}
