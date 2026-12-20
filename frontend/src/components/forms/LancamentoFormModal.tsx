import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAlunos } from "../../hooks/useApi";
import { useLancamentos, useSalvarLancamento } from "../../hooks/useModulos";
import type { Lancamento, LancamentoPayload, TipoLancamento } from "../../types/modulos";
import { hojeISO } from "../../utils/date";
import { lerNumero } from "../../utils/format";
import { Button } from "../ui/Button";
import { Segmented } from "../ui/Display";
import { Field, Input, Select } from "../ui/Field";
import { Modal } from "../ui/Modal";

export type LancamentoPrefill = Partial<Pick<LancamentoPayload, "tipo" | "descricao" | "categoria" | "vencimento" | "aluno_id" | "sessao_id">>;

const CATEGORIAS: Record<TipoLancamento, string[]> = {
  receita: ["Treino", "Fisioterapia", "Avaliação", "Consulta", "Mensalidade"],
  despesa: ["Aluguel", "Equipamentos", "Transporte", "Impostos", "Cursos", "Divulgação"],
};

const vazio = () => ({ tipo: "receita" as TipoLancamento, descricao: "", categoria: "", valor: "", vencimento: hojeISO(), pago: false, pagoEm: hojeISO(), aluno: "", repetir: "1" });

export function LancamentoFormModal({
  open,
  onClose,
  prefill,
  original,
}: {
  open: boolean;
  onClose: () => void;
  prefill?: LancamentoPrefill;
  original?: Lancamento;
}) {
  const [f, setF] = useState(vazio);
  const [erro, setErro] = useState<string | null>(null);
  const { data: alunos = [] } = useAlunos();
  const { data: lancamentos = [] } = useLancamentos();
  const salvar = useSalvarLancamento();
  const sessaoId = original?.sessao_id ?? prefill?.sessao_id ?? null;

  useEffect(() => {
    if (!open) return;
    setErro(null);
    setF(
      original
        ? {
            tipo: original.tipo,
            descricao: original.descricao,
            categoria: original.categoria,
            valor: original.valor.toFixed(2).replace(".", ","),
            vencimento: original.vencimento,
            pago: !!original.pago_em,
            pagoEm: original.pago_em ?? hojeISO(),
            aluno: original.aluno_id ? String(original.aluno_id) : "",
            repetir: "1",
          }
        : {
            ...vazio(),
            tipo: prefill?.tipo ?? "receita",
            descricao: prefill?.descricao ?? "",
            categoria: prefill?.categoria ?? "",
            vencimento: prefill?.vencimento ?? hojeISO(),
            aluno: prefill?.aluno_id ? String(prefill.aluno_id) : "",
          },
    );
  }, [open, original, prefill]);

  // As categorias já usadas aparecem primeiro, para não fragmentar os relatórios
  const categorias = useMemo(
    () => [...new Set([...lancamentos.filter((l) => l.tipo === f.tipo).map((l) => l.categoria), ...CATEGORIAS[f.tipo]])],
    [lancamentos, f.tipo],
  );
  const mudar = (campo: "descricao" | "categoria" | "valor" | "vencimento" | "pagoEm" | "aluno" | "repetir") => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [campo]: e.target.value }));

  function enviar(e: FormEvent) {
    e.preventDefault();
    const valor = lerNumero(f.valor);
    if (f.descricao.trim().length < 2) return setErro("Descreva o lançamento.");
    if (f.categoria.trim().length < 2) return setErro("Informe a categoria ou o serviço.");
    if (valor == null || valor <= 0) return setErro("Informe um valor maior que zero, como 150,00.");
    if (!f.vencimento) return setErro("Informe o vencimento.");
    if (f.pago && (!f.pagoEm || f.pagoEm > hojeISO())) return setErro("A data do pagamento não pode estar no futuro.");
    setErro(null);
    salvar.mutate(
      {
        id: original?.id,
        dados: {
          tipo: f.tipo,
          descricao: f.descricao.trim(),
          categoria: f.categoria.trim(),
          valor: valor.toFixed(2),
          vencimento: f.vencimento,
          pago_em: f.pago ? f.pagoEm : null,
          aluno_id: f.tipo === "receita" && f.aluno ? Number(f.aluno) : null,
          sessao_id: sessaoId,
          repetir_meses: Number(f.repetir),
        },
      },
      { onSuccess: onClose },
    );
  }

  const receita = f.tipo === "receita";
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={original ? "Editar lançamento" : "Novo lançamento"}
      description={sessaoId ? "Cobrança ligada a uma sessão." : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="form-lancamento" loading={salvar.isPending}>
            Salvar lançamento
          </Button>
        </>
      }
    >
      <form id="form-lancamento" onSubmit={enviar} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {!original && !sessaoId && (
          <div className="sm:col-span-2">
            <Segmented
              label="Tipo"
              value={f.tipo}
              onChange={(tipo) => setF((x) => ({ ...x, tipo, categoria: "" }))}
              options={[
                { value: "receita", label: "Receita" },
                { value: "despesa", label: "Despesa" },
              ]}
            />
          </div>
        )}
        <Field label="Descrição" htmlFor="lc-desc" className="sm:col-span-2">
          <Input id="lc-desc" value={f.descricao} onChange={mudar("descricao")} maxLength={120} placeholder={receita ? "Mensalidade de março" : "Aluguel da sala"} />
        </Field>
        {receita && (
          <Field label="Aluno ou paciente" htmlFor="lc-aluno" hint={sessaoId ? undefined : "Opcional"} className="sm:col-span-2">
            <Select id="lc-aluno" value={f.aluno} onChange={mudar("aluno")} disabled={!!sessaoId}>
              <option value="">Sem vínculo</option>
              {[...alunos]
                .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        <Field label={receita ? "Serviço" : "Categoria"} htmlFor="lc-cat">
          <Input id="lc-cat" list="lc-cats" value={f.categoria} onChange={mudar("categoria")} maxLength={60} placeholder="Escolha ou escreva" />
          <datalist id="lc-cats">
            {categorias.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Valor (R$)" htmlFor="lc-valor">
          <Input id="lc-valor" inputMode="decimal" value={f.valor} onChange={mudar("valor")} placeholder="0,00" className="tnum" />
        </Field>
        <Field label="Vencimento" htmlFor="lc-venc">
          <Input id="lc-venc" type="date" value={f.vencimento} onChange={mudar("vencimento")} />
        </Field>
        {!original && !sessaoId && (
          <Field label="Repetir" htmlFor="lc-rep">
            <Select id="lc-rep" value={f.repetir} onChange={mudar("repetir")}>
              <option value="1">Não repetir</option>
              {[2, 3, 6, 12].map((n) => (
                <option key={n} value={n}>
                  Por {n} meses
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <label className="flex h-9 cursor-pointer items-center gap-2.5 text-[13px] text-ink-2">
            <input type="checkbox" checked={f.pago} onChange={(e) => setF((x) => ({ ...x, pago: e.target.checked }))} className="size-4 accent-navy" />
            {receita ? "Já recebi" : "Já paguei"}
            {Number(f.repetir) > 1 && " a primeira"}
          </label>
          {f.pago && (
            <Input type="date" aria-label="Data do pagamento" max={hojeISO()} value={f.pagoEm} onChange={mudar("pagoEm")} className="w-40" />
          )}
        </div>
        {erro && (
          <p role="alert" className="text-[13px] text-rose sm:col-span-2">
            {erro}
          </p>
        )}
      </form>
    </Modal>
  );
}
