import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarPlus, ChevronDown, SendHorizontal } from "lucide-react";
import { useAcoes } from "../../contexts/AcoesContext";
import { useFaq } from "../../hooks/useApi";
import { mensagemErro } from "../../services/http";
import { inteligenciaApi } from "../../services/modulos";
import type { ItemFaq } from "../../types/api";
import type { AcaoAssistente, RespostaAssistente } from "../../types/modulos";
import { cx } from "../../utils/format";
import { PainelLateral } from "../layout/PainelLateral";
import { Button, IconButton } from "../ui/Button";
import { ErrorState, SkeletonRows } from "../ui/Display";

interface Troca {
  id: number;
  pergunta: string;
  resposta?: RespostaAssistente;
  erro?: string;
}

const EXEMPLOS = [
  "Quais são meus horários livres amanhã?",
  "Quais sessões estão sem registro?",
  "Quantos atendimentos realizei nesta semana?",
  "Encontre um horário para um novo aluno",
  "Quem está com pagamento atrasado?",
];

/** Assistente: consulta os dados do profissional e responde dúvidas de uso. */
export function AssistentePainel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [texto, setTexto] = useState("");
  const [trocas, setTrocas] = useState<Troca[]>([]);
  const [esperando, setEsperando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const ultimaRef = useRef<HTMLLIElement>(null);
  const proximoId = useRef(0);
  const { agendar } = useAcoes();

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    ultimaRef.current?.scrollIntoView({ block: "start" });
  }, [trocas]);

  async function perguntar(pergunta: string) {
    if (pergunta.length < 2 || esperando) return;
    const id = proximoId.current++;
    const completar = (d: Partial<Troca>) => setTrocas((t) => t.map((x) => (x.id === id ? { ...x, ...d } : x)));
    setTrocas((t) => [...t, { id, pergunta }]);
    setEsperando(true);
    try {
      completar({ resposta: await inteligenciaApi.perguntar(pergunta) });
    } catch (e) {
      completar({ erro: mensagemErro(e) });
    } finally {
      setEsperando(false);
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const pergunta = texto.trim();
    if (pergunta.length < 2 || esperando) return;
    setTexto("");
    void perguntar(pergunta);
  }

  const executar = (a: AcaoAssistente) =>
    agendar({ aluno_id: a.aluno_id ?? undefined, data: a.data, hora_inicio: a.hora_inicio });

  return (
    <PainelLateral
      open={open}
      onClose={onClose}
      title="Assistente"
      acao={
        trocas.length > 0 && (
          <IconButton label="Voltar ao início" size="sm" className="-ml-1.5" onClick={() => setTrocas([])}>
            <ArrowLeft className="size-4" />
          </IconButton>
        )
      }
      rodape={
        <form onSubmit={enviar} className="flex gap-2 border-t border-line px-5 py-4">
          <input
            ref={inputRef}
            value={texto}
            maxLength={300}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Sua pergunta"
            placeholder="Pergunte sobre agenda, alunos ou valores"
            className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink placeholder:text-faint"
          />
          <Button
            type="submit"
            variant="primary"
            aria-label="Enviar pergunta"
            disabled={texto.trim().length < 2}
            loading={esperando}
            icon={<SendHorizontal className="size-4" />}
          />
        </form>
      }
    >
      {trocas.length > 0 ? (
        <ul className="space-y-7" aria-live="polite">
          {trocas.map((t, i) => (
            <li key={t.id} ref={i === trocas.length - 1 ? ultimaRef : undefined} className="scroll-mt-5">
              <p className="break-words text-sm font-semibold text-ink">{t.pergunta}</p>
              <div className="mt-1.5">
                {t.erro ? (
                  <p className="text-sm text-rose">{t.erro}</p>
                ) : t.resposta ? (
                  <Resposta r={t.resposta} onPerguntar={perguntar} onAcao={executar} />
                ) : (
                  <p className="text-sm text-muted">Consultando…</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Inicio aberto={open} onPerguntar={perguntar} />
      )}
    </PainelLateral>
  );
}

function Resposta({
  r,
  onPerguntar,
  onAcao,
}: {
  r: RespostaAssistente;
  onPerguntar: (p: string) => void;
  onAcao: (a: AcaoAssistente) => void;
}) {
  return (
    <>
      <p className="text-sm leading-relaxed text-ink-2">{r.texto}</p>
      {r.itens.length > 0 && (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {r.itens.map((i, k) => {
            const corpo = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-ink">{i.titulo}</span>
                  {i.detalhe && <span className="block text-[12.5px] text-muted">{i.detalhe}</span>}
                </span>
                {i.acao && <span className="text-[13px] font-medium text-navy">{i.acao.rotulo}</span>}
                {!i.acao && (i.rota || i.pergunta) && <ArrowRight className="size-3.5 shrink-0 text-faint" />}
              </>
            );
            const classe = "flex w-full items-center gap-3 py-2 text-left hover:bg-canvas";
            return (
              <li key={k}>
                {i.acao ? (
                  <button className={classe} onClick={() => onAcao(i.acao!)}>
                    {corpo}
                  </button>
                ) : i.pergunta ? (
                  <button className={classe} onClick={() => onPerguntar(i.pergunta!)}>
                    {corpo}
                  </button>
                ) : i.rota ? (
                  <Link className={classe} to={i.rota}>
                    {corpo}
                  </Link>
                ) : (
                  <div className="py-2">{corpo}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {r.acao && (
        <Button size="sm" variant="primary" className="mt-3" icon={<CalendarPlus className="size-3.5" />} onClick={() => onAcao(r.acao!)}>
          {r.acao.rotulo}
        </Button>
      )}
      {r.rota && (
        <Link to={r.rota} className="mt-2.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-navy hover:underline">
          {r.rota_rotulo}
          <ArrowRight className="size-3.5" />
        </Link>
      )}
      {r.sugestoes.length > 0 && <Sugestoes itens={r.sugestoes} onPerguntar={onPerguntar} className="mt-3" />}
    </>
  );
}

function Sugestoes({ itens, onPerguntar, className }: { itens: string[]; onPerguntar: (p: string) => void; className?: string }) {
  return (
    <ul className={cx("space-y-1.5", className)}>
      {itens.map((s) => (
        <li key={s}>
          <button onClick={() => onPerguntar(s)} className="text-left text-[13px] font-medium text-navy hover:underline">
            {s}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Inicio({ aberto, onPerguntar }: { aberto: boolean; onPerguntar: (p: string) => void }) {
  const faq = useFaq(aberto);
  const [expandida, setExpandida] = useState<string | null>(null);
  const itens = faq.data ?? [];
  const categorias = [...new Set(itens.map((i) => i.categoria))];

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm leading-relaxed text-ink-2">
          Consulto sua agenda, seus alunos e o financeiro. Posso preparar um agendamento, e você confirma.
        </p>
        <Sugestoes itens={EXEMPLOS} onPerguntar={onPerguntar} className="mt-3" />
      </section>
      {faq.isLoading ? (
        <SkeletonRows rows={5} />
      ) : faq.isError ? (
        <ErrorState message={mensagemErro(faq.error)} onRetry={() => faq.refetch()} />
      ) : (
        categorias.map((c) => (
          <section key={c}>
            <h3 className="text-[13px] font-medium text-muted">{c}</h3>
            <ul className="mt-1 divide-y divide-line">
              {itens
                .filter((i) => i.categoria === c)
                .map((i) => (
                  <li key={i.id}>
                    <button
                      aria-expanded={expandida === i.id}
                      onClick={() => setExpandida(expandida === i.id ? null : i.id)}
                      className="flex w-full items-center gap-3 py-2.5 text-left text-sm font-medium text-ink-2 transition-colors hover:text-ink"
                    >
                      <span className="flex-1">{i.pergunta}</span>
                      <ChevronDown className={cx("size-4 shrink-0 text-faint transition-transform", expandida === i.id && "rotate-180")} />
                    </button>
                    {expandida === i.id && <RespostaPronta item={i} />}
                  </li>
                ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

function RespostaPronta({ item }: { item: ItemFaq }) {
  return (
    <div className="pb-3.5">
      <p className="text-sm leading-relaxed text-ink-2">{item.resposta}</p>
      {item.rota && (
        <Link to={item.rota} className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-navy hover:underline">
          {item.rota_rotulo}
          <ArrowRight className="size-3.5" />
        </Link>
      )}
    </div>
  );
}
