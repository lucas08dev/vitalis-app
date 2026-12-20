import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useIndicadores, useRegistrarAvaliacao } from "../../hooks/useModulos";
import { mensagemErro } from "../../services/http";
import { hojeISO } from "../../utils/date";
import { lerNumero } from "../../utils/format";
import { Button } from "../ui/Button";
import { ErrorState, SkeletonRows } from "../ui/Display";
import { Field, Input, Textarea } from "../ui/Field";
import { Modal } from "../ui/Modal";

/** Avaliação periódica com os indicadores ativos do profissional. */
export function AvaliacaoFormModal({ open, onClose, alunoId }: { open: boolean; onClose: () => void; alunoId?: number }) {
  const indicadoresQ = useIndicadores();
  const ativos = (indicadoresQ.data ?? []).filter((i) => i.ativo);
  const registrar = useRegistrarAvaliacao();
  const [data, setData] = useState(hojeISO());
  const [obs, setObs] = useState("");
  const [valores, setValores] = useState<Record<number, string>>({});
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setData(hojeISO());
    setObs("");
    setValores({});
    setErro(null);
  }, [open]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!data || data > hojeISO()) return setErro("A data não pode estar no futuro.");
    const preenchidos = ativos.filter((i) => valores[i.id]?.trim());
    if (preenchidos.length === 0) return setErro("Preencha pelo menos um indicador.");
    const invalido = preenchidos.find((i) => lerNumero(valores[i.id]) == null);
    if (invalido) return setErro(`${invalido.nome}: use só números, como 12,5.`);
    setErro(null);
    registrar.mutate(
      {
        alunoId: alunoId!,
        dados: {
          data,
          observacoes: obs.trim() || null,
          valores: preenchidos.map((i) => ({ indicador_id: i.id, valor: lerNumero(valores[i.id])! })),
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova avaliação"
      description="Preencha só o que foi medido hoje."
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="form-avaliacao" loading={registrar.isPending} disabled={ativos.length === 0}>
            Salvar avaliação
          </Button>
        </>
      }
    >
      {indicadoresQ.isError ? (
        <ErrorState message={mensagemErro(indicadoresQ.error)} onRetry={() => indicadoresQ.refetch()} />
      ) : indicadoresQ.isLoading ? (
        <SkeletonRows rows={4} />
      ) : (
        <form id="form-avaliacao" onSubmit={enviar} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Data" htmlFor="av-data" className="sm:col-span-2 sm:max-w-48">
            <Input id="av-data" type="date" max={hojeISO()} value={data} onChange={(e) => setData(e.target.value)} />
          </Field>
          {ativos.map((i) => (
            <Field key={i.id} label={i.unidade ? `${i.nome} (${i.unidade})` : i.nome} htmlFor={`av-${i.id}`}>
              <Input
                id={`av-${i.id}`}
                inputMode="decimal"
                autoComplete="off"
                value={valores[i.id] ?? ""}
                onChange={(e) => setValores((v) => ({ ...v, [i.id]: e.target.value }))}
                className="tnum"
              />
            </Field>
          ))}
          <Field label="Observações" htmlFor="av-obs" className="sm:col-span-2">
            <Textarea id="av-obs" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />
          </Field>
          {erro && (
            <p role="alert" className="text-[13px] text-rose sm:col-span-2">
              {erro}
            </p>
          )}
          <p className="text-[12.5px] text-muted sm:col-span-2">
            {ativos.length === 0 && "Nenhum indicador ativo. "}Os indicadores são definidos em{" "}
            <Link to="/configuracoes" onClick={onClose} className="font-medium text-navy hover:underline">
              Configurações
            </Link>
            .
          </p>
        </form>
      )}
    </Modal>
  );
}
