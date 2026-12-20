import { Link } from "react-router-dom";
import { BellRing, MessageSquareText } from "lucide-react";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Avatar, Badge, EmptyState, ErrorState, Panel, SkeletonRows } from "../components/ui/Display";
import { useAcoes } from "../contexts/AcoesContext";
import { useProfissional } from "../contexts/ProfissionalContext";
import { useMensagens, useMensagensPendentes } from "../hooks/useModulos";
import { mensagemErro } from "../services/http";
import type { Mensagem, TipoMensagem } from "../types/modulos";
import { dataRelativa, formatData } from "../utils/date";

const TIPOS: Record<TipoMensagem, string> = {
  lembrete: "Lembrete",
  cancelamento: "Aviso de cancelamento",
  retencao: "Acompanhamento",
  cobranca: "Pagamento",
};

// No WhatsApp o envio é feito fora do sistema, por isso não dizemos "enviada"
const STATUS: Record<Mensagem["status"], string> = {
  enviada: "Enviada",
  enviando: "Enviando",
  falhou: "Falhou",
  aberta: "Aberta no WhatsApp",
};

export default function Mensagens() {
  const { profissional } = useProfissional();
  const { escreverMensagem } = useAcoes();
  const pendentesQ = useMensagensPendentes();
  const historicoQ = useMensagens();
  const automatico = profissional?.email_configurado && profissional.lembrete_auto;

  return (
    <div className="max-w-5xl">
      <PageHeader title="Mensagens" description="Lembretes de sessão, avisos de cancelamento e contato com os alunos." />
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
          <BellRing className="size-4 text-navy-500" />
          <span>
            {automatico
              ? `Lembretes automáticos por e-mail ligados: saem ${profissional.lembrete_horas} horas antes da sessão, enquanto a API estiver no ar.`
              : profissional?.email_configurado
                ? "Lembretes automáticos por e-mail desligados."
                : "Envio automático indisponível: o servidor de e-mail ainda não foi configurado."}
          </span>
          <Link to="/configuracoes" className="font-medium text-navy hover:underline">
            Configurar
          </Link>
        </div>

        <Panel title="Para enviar" description={`Sessões nas próximas ${profissional?.lembrete_horas ?? 24} horas e cancelamentos recentes sem aviso`}>
          {pendentesQ.error ? (
            <ErrorState message={mensagemErro(pendentesQ.error)} onRetry={() => pendentesQ.refetch()} />
          ) : !pendentesQ.data ? (
            <SkeletonRows rows={3} />
          ) : pendentesQ.data.length === 0 ? (
            <p className="text-[13.5px] text-muted">Tudo avisado. Os próximos lembretes aparecem aqui.</p>
          ) : (
            <ul className="-my-3 divide-y divide-line">
              {pendentesQ.data.map((p) => (
                <li key={`${p.tipo}${p.sessao_id}`} className="flex items-center gap-3 py-3">
                  <Avatar nome={p.aluno_nome} id={p.aluno_id} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/alunos/${p.aluno_id}`} className="block truncate text-sm font-medium text-ink hover:underline">
                      {p.aluno_nome}
                    </Link>
                    <p className="text-[12.5px] text-muted">
                      {TIPOS[p.tipo]}
                      {p.data && `, ${dataRelativa(p.data).toLowerCase()} às ${p.hora_inicio}`}
                      {!p.aceita_mensagens ? ". Não aceita mensagens" : !p.email && !p.telefone && ". Sem contato cadastrado"}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => escreverMensagem(p)} disabled={!p.aceita_mensagens}>
                    Revisar e enviar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Histórico">
          {historicoQ.error ? (
            <ErrorState message={mensagemErro(historicoQ.error)} onRetry={() => historicoQ.refetch()} />
          ) : !historicoQ.data ? (
            <SkeletonRows rows={4} />
          ) : historicoQ.data.length === 0 ? (
            <EmptyState compact icon={<MessageSquareText className="size-5" />} title="Nenhuma mensagem ainda" description="O que você enviar por e-mail ou abrir no WhatsApp fica registrado aqui." />
          ) : (
            <ul className="-my-3 divide-y divide-line">
              {historicoQ.data.map((m) => (
                <li key={m.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                    <Link to={`/alunos/${m.aluno_id}`} className="font-medium text-ink hover:underline">
                      {m.aluno_nome}
                    </Link>
                    <span className="text-muted">
                      {TIPOS[m.tipo]}, {formatData(m.criado_em.slice(0, 10))} às {m.criado_em.slice(11, 16)}
                    </span>
                    <Badge tone={m.status === "enviada" ? "positive" : "neutral"}>{STATUS[m.status]}</Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[13px] text-ink-2">{m.texto}</p>
                  {m.erro && <p className="mt-1 text-[12.5px] text-rose">{m.erro}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
