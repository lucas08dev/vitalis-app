import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../ui/Button";
import { Field, Input, Textarea } from "../ui/Field";
import { Modal } from "../ui/Modal";
import { useSalvarAluno } from "../../hooks/useApi";
import type { Aluno } from "../../types/api";

const OBJETIVOS = [
  "Hipertrofia",
  "Emagrecimento",
  "Condicionamento físico",
  "Reabilitação",
  "Mobilidade",
  "Saúde e qualidade de vida",
  "Performance esportiva",
];

const VAZIO = { nome: "", email: "", telefone: "", data_nascimento: "", objetivo: "", observacoes: "" };

export function AlunoFormModal({
  open,
  onClose,
  aluno,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  aluno?: Aluno | null;
  onSaved?: (a: Aluno) => void;
}) {
  const [form, setForm] = useState(VAZIO);
  const [erros, setErros] = useState<Partial<Record<keyof typeof VAZIO, string>>>({});
  const [aceita, setAceita] = useState(true);
  const salvar = useSalvarAluno();

  useEffect(() => {
    if (!open) return;
    setErros({});
    setAceita(aluno?.aceita_mensagens ?? true);
    setForm(
      aluno
        ? {
            nome: aluno.nome,
            email: aluno.email ?? "",
            telefone: aluno.telefone ?? "",
            data_nascimento: aluno.data_nascimento ?? "",
            objetivo: aluno.objetivo ?? "",
            observacoes: aluno.observacoes ?? "",
          }
        : VAZIO,
    );
  }, [open, aluno]);

  const set = (campo: keyof typeof VAZIO) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [campo]: e.target.value }));

  function validar() {
    const e: typeof erros = {};
    if (form.nome.trim().length < 2) e.nome = "Informe o nome completo.";
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = "E-mail em formato inválido.";
    if (form.data_nascimento && form.data_nascimento > new Date().toISOString().slice(0, 10))
      e.data_nascimento = "A data não pode estar no futuro.";
    setErros(e);
    return Object.keys(e).length === 0;
  }

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (!validar()) return;
    const nulo = (v: string) => (v.trim() ? v.trim() : null);
    salvar.mutate(
      {
        id: aluno?.id,
        dados: {
          nome: form.nome.trim(),
          email: nulo(form.email),
          telefone: nulo(form.telefone),
          data_nascimento: nulo(form.data_nascimento),
          objetivo: nulo(form.objetivo),
          observacoes: nulo(form.observacoes),
          aceita_mensagens: aceita,
        },
      },
      {
        onSuccess: (a) => {
          onSaved?.(a);
          onClose();
        },
      },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={aluno ? "Editar cadastro" : "Novo aluno ou paciente"}
      description={aluno ? aluno.nome : "Só o nome é obrigatório. O resto pode ser completado depois."}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="form-aluno" loading={salvar.isPending}>
            {aluno ? "Salvar alterações" : "Cadastrar"}
          </Button>
        </>
      }
    >
      <form id="form-aluno" onSubmit={enviar} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        <Field label="Nome completo" error={erros.nome} className="sm:col-span-2" htmlFor="al-nome">
          <Input id="al-nome" value={form.nome} onChange={set("nome")} autoComplete="off" maxLength={120} />
        </Field>
        <Field label="E-mail" error={erros.email} htmlFor="al-email">
          <Input id="al-email" type="email" value={form.email} onChange={set("email")} placeholder="nome@email.com" />
        </Field>
        <Field label="Telefone" htmlFor="al-tel">
          <Input id="al-tel" type="tel" value={form.telefone} onChange={set("telefone")} placeholder="(11) 99999-0000" />
        </Field>
        <Field label="Data de nascimento" error={erros.data_nascimento} htmlFor="al-nasc">
          <Input id="al-nasc" type="date" value={form.data_nascimento} onChange={set("data_nascimento")} />
        </Field>
        <Field label="Objetivo" htmlFor="al-obj">
          <Input id="al-obj" list="objetivos" value={form.objetivo} onChange={set("objetivo")} placeholder="Escolha ou escreva" />
          <datalist id="objetivos">
            {OBJETIVOS.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </Field>
        <Field label="Observações do profissional" className="sm:col-span-2" htmlFor="al-obs" hint="Restrições, lesões, preferências, medicações.">
          <Textarea id="al-obs" value={form.observacoes} onChange={set("observacoes")} rows={3} />
        </Field>
        <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink-2 sm:col-span-2">
          <input
            type="checkbox"
            checked={aceita}
            onChange={(e) => setAceita(e.target.checked)}
            className="mt-0.5 size-4 accent-navy"
          />
          Aceita receber lembretes e avisos por e-mail ou WhatsApp
        </label>
      </form>
    </Modal>
  );
}
