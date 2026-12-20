import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import type { Sessao } from "../../types/api";
import { dataRelativa, duracaoMin, formatDuracao } from "../../utils/date";
import { capitalizar, cx } from "../../utils/format";
import { useAcoesSessao } from "../../contexts/AcoesContext";
import { useAlterarStatus } from "../../hooks/useApi";
import { Avatar, StatusBadge } from "../ui/Display";
import { ActionMenu } from "../ui/Menu";
import { IconButton } from "../ui/Button";

/** Linha compacta de sessão com ações rápidas (usada no dashboard e no perfil). */
export function SessaoLinha({ sessao, mostrarAluno = true, mostrarData = true }: { sessao: Sessao; mostrarAluno?: boolean; mostrarData?: boolean }) {
  const acoes = useAcoesSessao();
  const status = useAlterarStatus();
  const dur = duracaoMin(sessao.hora_inicio, sessao.hora_fim);

  return (
    <li className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <div className="w-14 shrink-0 text-right">
        <p className={cx("tnum text-sm font-semibold text-ink", sessao.status === "cancelada" && "text-faint line-through")}>
          {sessao.hora_inicio}
        </p>
        {mostrarData && <p className="text-[11.5px] text-muted">{dataRelativa(sessao.data)}</p>}
      </div>
      <span className={cx("h-9 w-px shrink-0", sessao.status === "agendada" ? "bg-navy" : "bg-line")} aria-hidden />
      {mostrarAluno && (
        <span className="hidden sm:block">
          <Avatar nome={sessao.aluno_nome ?? "?"} id={sessao.aluno_id} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        {mostrarAluno ? (
          <Link to={`/alunos/${sessao.aluno_id}`} className="block truncate text-sm font-medium text-ink hover:text-navy hover:underline">
            {sessao.aluno_nome}
          </Link>
        ) : (
          <p className="truncate text-sm font-medium text-ink">{capitalizar(sessao.tipo)}</p>
        )}
        <p className="truncate text-[12.5px] text-muted">
          {mostrarAluno ? `${capitalizar(sessao.tipo)}, ` : ""}
          {formatDuracao(dur)}
          {sessao.observacoes ? `, ${sessao.observacoes}` : ""}
        </p>
      </div>
      {/* No celular, "agendada" já é indicada pela barra; o espaço fica para o nome */}
      <span className={cx(sessao.status === "agendada" && "hidden sm:block")}>
        <StatusBadge status={sessao.status} />
      </span>
      <div className="flex items-center">
        {sessao.status === "agendada" && (
          <IconButton
            label="Registrar presença"
            size="sm"
            onClick={() => status.mutate({ id: sessao.id, status: "realizada" })}
            className="hover:bg-emerald-50 hover:text-emerald-700"
          >
            <Check className="size-4" />
          </IconButton>
        )}
        <ActionMenu items={acoes(sessao)} />
      </div>
    </li>
  );
}
