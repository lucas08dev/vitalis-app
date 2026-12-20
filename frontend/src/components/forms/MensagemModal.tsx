import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Mail, MessageCircle } from "lucide-react";
import { useProfissional } from "../../contexts/ProfissionalContext";
import { useToast } from "../../contexts/ToastContext";
import { useEnviarMensagem } from "../../hooks/useModulos";
import { mensagemErro } from "../../services/http";
import { mensagensApi } from "../../services/modulos";
import type { RascunhoMensagem, TipoMensagem } from "../../types/modulos";
import { Button } from "../ui/Button";
import { ErrorState, SkeletonRows } from "../ui/Display";
import { Field, Textarea } from "../ui/Field";
import { Modal } from "../ui/Modal";

/** Um rascunho pronto (lembretes) ou o pedido de um novo (retenção e cobrança). */
export type MensagemInicial = RascunhoMensagem | { tipo: "retencao" | "cobranca"; aluno_id: number };

const TITULOS: Record<TipoMensagem, string> = {
  lembrete: "Lembrete de sessão",
  cancelamento: "Aviso de cancelamento",
  retencao: "Mensagem de acompanhamento",
  cobranca: "Lembrete de pagamento",
};

/** Número no formato do WhatsApp; telefones sem código de país são tratados como do Brasil. */
function numeroWhatsapp(telefone: string | null) {
  const n = (telefone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  return n.length === 10 || n.length === 11 ? `55${n}` : n.length >= 12 ? n : null;
}

export function MensagemModal({ open, onClose, inicial }: { open: boolean; onClose: () => void; inicial?: MensagemInicial }) {
  const { profissional } = useProfissional();
  const toast = useToast();
  const enviar = useEnviarMensagem();
  const pronto = inicial && "texto" in inicial ? inicial : null;
  const rascunhoQ = useQuery({
    queryKey: ["analise", "rascunho", inicial?.tipo, inicial?.aluno_id],
    queryFn: () => mensagensApi.rascunho(inicial!.tipo as "retencao" | "cobranca", inicial!.aluno_id),
    enabled: open && !!inicial && !pronto,
    staleTime: 0,
    refetchOnWindowFocus: false, // não sobrescreve o texto em edição
  });
  const r = pronto ?? rascunhoQ.data;
  const [texto, setTexto] = useState("");

  useEffect(() => {
    if (open && r) setTexto(r.texto);
  }, [open, r]);

  const numero = numeroWhatsapp(r?.telefone ?? null);
  const curto = texto.trim().length < 5;
  const bloqueado = !r || !r.aceita_mensagens || curto;
  const corpo = () => ({ aluno_id: r!.aluno_id, sessao_id: r!.sessao_id ?? null, tipo: r!.tipo, texto: texto.trim() });

  function porEmail() {
    enviar.mutate(
      { ...corpo(), canal: "email" },
      {
        onSuccess: (m) => {
          if (m.status === "falhou") return toast.error("O e-mail não foi enviado", m.erro ?? undefined);
          toast.success("E-mail enviado");
          onClose();
        },
      },
    );
  }

  function porWhatsapp() {
    // A janela precisa abrir no próprio clique, senão o navegador bloqueia
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto.trim())}`, "_blank", "noopener,noreferrer");
    enviar.mutate({ ...corpo(), canal: "whatsapp" }, { onSuccess: onClose });
  }

  const avisos = r
    ? [
        !r.aceita_mensagens && `${r.aluno_nome} optou por não receber mensagens.`,
        r.aceita_mensagens && !r.email && !numero && "Cadastre um e-mail ou telefone com DDD para enviar.",
        r.aceita_mensagens && !!r.email && !profissional?.email_configurado && "O envio por e-mail ainda não foi configurado no servidor.",
      ].filter(Boolean)
    : [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={inicial ? TITULOS[inicial.tipo] : "Mensagem"}
      description={r ? `Para ${r.aluno_nome}` : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button
            icon={<Mail className="size-4" />}
            disabled={bloqueado || !r?.email || !profissional?.email_configurado}
            loading={enviar.isPending && enviar.variables?.canal === "email"}
            onClick={porEmail}
          >
            Enviar por e-mail
          </Button>
          <Button variant="primary" icon={<MessageCircle className="size-4" />} disabled={bloqueado || !numero || enviar.isPending} onClick={porWhatsapp}>
            Abrir no WhatsApp
          </Button>
        </>
      }
    >
      {rascunhoQ.isError && !pronto ? (
        <ErrorState message={mensagemErro(rascunhoQ.error)} onRetry={() => rascunhoQ.refetch()} />
      ) : !r ? (
        <SkeletonRows rows={2} />
      ) : (
        <div className="space-y-3">
          <Field label="Mensagem" htmlFor="ms-texto" hint="Evite citar informações de saúde.">
            <Textarea id="ms-texto" rows={6} maxLength={1000} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </Field>
          {avisos.map((a) => (
            <p key={String(a)} className="text-[13px] text-amber">
              {a}
            </p>
          ))}
          {numero && r.aceita_mensagens && (
            <p className="text-[12.5px] text-muted">No WhatsApp, a conversa abre com o texto pronto e você toca em enviar.</p>
          )}
        </div>
      )}
    </Modal>
  );
}
