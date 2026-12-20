import { useEffect, useState, type FormEvent } from "react";
import { useCriarMeta, useIndicadores } from "../../hooks/useModulos";
import { lerNumero } from "../../utils/format";
import { Button } from "../ui/Button";
import { Field, Input, Select } from "../ui/Field";
import { Modal } from "../ui/Modal";

const VAZIO = { descricao: "", indicador: "", alvo: "", prazo: "" };

export function MetaFormModal({ open, onClose, alunoId }: { open: boolean; onClose: () => void; alunoId?: number }) {
  const { data: indicadores = [] } = useIndicadores();
  const criar = useCriarMeta();
  const [f, setF] = useState(VAZIO);
  const [erro, setErro] = useState<string | null>(null);
  const opcoes = [
    { chave: "peso", nome: "Peso", unidade: "kg" },
    { chave: "gordura", nome: "Gordura corporal", unidade: "%" },
    ...indicadores.filter((i) => i.ativo).map((i) => ({ chave: String(i.id), nome: i.nome, unidade: i.unidade })),
  ];
  const escolhido = opcoes.find((o) => o.chave === f.indicador);
  const mudar = (campo: keyof typeof VAZIO) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [campo]: e.target.value }));

  useEffect(() => {
    if (!open) return;
    setF(VAZIO);
    setErro(null);
  }, [open]);

  function enviar(e: FormEvent) {
    e.preventDefault();
    const alvo = lerNumero(f.alvo);
    if (f.descricao.trim().length < 3) return setErro("Descreva a meta.");
    if (f.indicador && alvo == null) return setErro("Informe o valor que se quer atingir.");
    setErro(null);
    criar.mutate(
      {
        alunoId: alunoId!,
        dados: {
          descricao: f.descricao.trim(),
          indicador: f.indicador || null,
          valor_alvo: f.indicador ? alvo : null,
          prazo: f.prazo || null,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nova meta"
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="form-meta" loading={criar.isPending}>
            Criar meta
          </Button>
        </>
      }
    >
      <form id="form-meta" onSubmit={enviar} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Meta" htmlFor="mt-desc" className="sm:col-span-2">
          <Input id="mt-desc" value={f.descricao} onChange={mudar("descricao")} maxLength={200} placeholder="Subir escadas sem dor" />
        </Field>
        <Field
          label="Indicador"
          htmlFor="mt-ind"
          className="sm:col-span-2"
          hint={f.indicador ? "O progresso é calculado a partir da última medição registrada." : "Sem indicador, você conclui a meta manualmente."}
        >
          <Select id="mt-ind" value={f.indicador} onChange={mudar("indicador")}>
            <option value="">Sem indicador</option>
            {opcoes.map((o) => (
              <option key={o.chave} value={o.chave}>
                {o.nome}
              </option>
            ))}
          </Select>
        </Field>
        {escolhido && (
          <Field label={escolhido.unidade ? `Valor desejado (${escolhido.unidade})` : "Valor desejado"} htmlFor="mt-alvo">
            <Input id="mt-alvo" inputMode="decimal" value={f.alvo} onChange={mudar("alvo")} className="tnum" />
          </Field>
        )}
        <Field label="Prazo" htmlFor="mt-prazo" hint="Opcional">
          <Input id="mt-prazo" type="date" value={f.prazo} onChange={mudar("prazo")} />
        </Field>
        {erro && (
          <p role="alert" className="text-[13px] text-rose sm:col-span-2">
            {erro}
          </p>
        )}
      </form>
    </Modal>
  );
}
