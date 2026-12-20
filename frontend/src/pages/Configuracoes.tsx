import { useEffect, useState } from "react";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Field";
import { Toggle } from "../components/ui/Toggle";
import { Atendimento, Indicadores, Perfil, Seguranca } from "../components/configuracoes/Conta";
import { ErrorState, Panel, SkeletonRows } from "../components/ui/Display";
import { useToast } from "../contexts/ToastContext";
import { useExpediente, useRemoverExpediente, useSalvarExpediente } from "../hooks/useApi";
import { mensagemErro } from "../services/http";
import { NOMES_DIAS, hhmm } from "../utils/date";
import { cx } from "../utils/format";

interface LinhaDia {
  aberto: boolean;
  inicio: string;
  fim: string;
}

export default function Configuracoes() {
  return (
    <div className="max-w-4xl">
      <PageHeader title="Configurações" description="Seu expediente, sua conta e o que você acompanha." />
      <div className="space-y-5">
        <Expediente />
        <Atendimento />
        <Indicadores />
        <Perfil />
        <Seguranca />
      </div>
    </div>
  );
}

/** Horário de atendimento por dia da semana (GET/PUT/DELETE /expediente). */
function Expediente() {
  const { data, isLoading, error, refetch } = useExpediente();
  const salvar = useSalvarExpediente();
  const remover = useRemoverExpediente();
  const toast = useToast();
  const [linhas, setLinhas] = useState<LinhaDia[]>([]);
  const [salvando, setSalvando] = useState(false);

  const original = (dados = data ?? []): LinhaDia[] =>
    NOMES_DIAS.map((_, i) => {
      const e = dados.find((x) => x.dia_semana === i);
      return e ? { aberto: true, inicio: hhmm(e.inicio), fim: hhmm(e.fim) } : { aberto: false, inicio: "08:00", fim: "18:00" };
    });

  useEffect(() => {
    if (data) setLinhas(original(data));
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const base = original();
  const alterados = linhas
    .map((l, i) => ({ l, i, o: base[i] }))
    .filter(({ l, o }) => l.aberto !== o.aberto || (l.aberto && (l.inicio !== o.inicio || l.fim !== o.fim)));
  const invalidos = linhas.some((l) => l.aberto && (!l.inicio || !l.fim || l.inicio >= l.fim));

  async function salvarTudo() {
    setSalvando(true);
    try {
      for (const { l, i } of alterados) {
        if (l.aberto) await salvar.mutateAsync({ dia_semana: i, inicio: l.inicio, fim: l.fim });
        else await remover.mutateAsync(i);
      }
      toast.success("Expediente salvo", "Os horários livres já consideram o novo horário.");
    } catch {
      // o hook já mostra o erro
    } finally {
      setSalvando(false);
    }
  }

  const set = (i: number, patch: Partial<LinhaDia>) => setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  return (
    <Panel
      title="Horário de atendimento"
      description="Usado para calcular os horários livres e validar novos agendamentos."
      actions={
        alterados.length > 0 && (
          <>
            <Button size="sm" onClick={() => setLinhas(base)}>
              Descartar
            </Button>
            <Button size="sm" variant="primary" onClick={salvarTudo} loading={salvando} disabled={invalidos}>
              Salvar expediente
            </Button>
          </>
        )
      }
    >
      {error ? (
        <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
      ) : isLoading || linhas.length === 0 ? (
        <SkeletonRows rows={4} />
      ) : (
        <ul className="divide-y divide-line">
          {linhas.map((l, i) => {
            const erro = l.aberto && l.inicio >= l.fim;
            return (
              <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <label className="flex w-36 cursor-pointer items-center gap-3">
                  <Toggle checked={l.aberto} onChange={(v) => set(i, { aberto: v })} label={`Atendimento na ${NOMES_DIAS[i]}`} />
                  <span className={cx("text-sm font-medium", l.aberto ? "text-ink" : "text-muted")}>{NOMES_DIAS[i]}</span>
                </label>
                {l.aberto ? (
                  <div className="flex items-center gap-2">
                    <Input type="time" value={l.inicio} onChange={(e) => set(i, { inicio: e.target.value })} className="tnum h-8 w-28" aria-label={`Início ${NOMES_DIAS[i]}`} />
                    <span className="text-xs text-muted">até</span>
                    <Input type="time" value={l.fim} onChange={(e) => set(i, { fim: e.target.value })} className="tnum h-8 w-28" aria-label={`Fim ${NOMES_DIAS[i]}`} />
                    {erro && <span className="text-xs text-rose">O fim precisa ser depois do início</span>}
                  </div>
                ) : (
                  <span className="text-[13px] text-faint">Sem atendimento</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
