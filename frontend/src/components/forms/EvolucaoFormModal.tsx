import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "../ui/Button";
import { Field, Input, Select, Textarea } from "../ui/Field";
import { Modal } from "../ui/Modal";
import { useAlunos, useRegistrarEvolucao, useSessoesAluno } from "../../hooks/useApi";
import { formatDataCurta, hojeISO } from "../../utils/date";
import { capitalizar } from "../../utils/format";

export interface EvolucaoPrefill {
  aluno_id?: number;
  sessao_id?: number;
  data?: string;
}

export function EvolucaoFormModal({
  open,
  onClose,
  prefill,
}: {
  open: boolean;
  onClose: () => void;
  prefill?: EvolucaoPrefill;
}) {
  const { data: alunos = [] } = useAlunos();
  const registrar = useRegistrarEvolucao();

  const [alunoId, setAlunoId] = useState("");
  const [sessaoId, setSessaoId] = useState("");
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState("");
  const [peso, setPeso] = useState("");
  const [gordura, setGordura] = useState("");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setAlunoId(prefill?.aluno_id ? String(prefill.aluno_id) : "");
    setSessaoId(prefill?.sessao_id ? String(prefill.sessao_id) : "");
    setData(prefill?.data ?? hojeISO());
    setDescricao("");
    setPeso("");
    setGordura("");
    setObs("");
    setErro(null);
  }, [open, prefill]);

  const sessoes = useSessoesAluno(alunoId ? Number(alunoId) : NaN);
  const sessoesVinculaveis = useMemo(
    () => (sessoes.data ?? []).filter((s) => s.status !== "cancelada").slice(0, 30),
    [sessoes.data],
  );

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (!alunoId) return setErro("Escolha o aluno ou paciente.");
    if (!descricao.trim()) return setErro("Descreva o treino ou atendimento realizado.");
    const p = peso ? Number(peso.replace(",", ".")) : null;
    const g = gordura ? Number(gordura.replace(",", ".")) : null;
    if (p !== null && (!Number.isFinite(p) || p <= 0)) return setErro("Peso inválido.");
    if (g !== null && (!Number.isFinite(g) || g < 0 || g > 100)) return setErro("Gordura deve ficar entre 0 e 100%.");
    setErro(null);
    registrar.mutate(
      {
        alunoId: Number(alunoId),
        dados: {
          data,
          descricao: descricao.trim(),
          sessao_id: sessaoId ? Number(sessaoId) : null,
          peso_kg: p,
          gordura_pct: g,
          observacoes: obs.trim() || null,
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Registrar evolução"
      description="Treino ou atendimento realizado e, se houver, novas medidas."
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="form-evolucao" loading={registrar.isPending}>
            Registrar evolução
          </Button>
        </>
      }
    >
      <form id="form-evolucao" onSubmit={enviar} className="grid grid-cols-1 gap-4 sm:grid-cols-6" noValidate>
        <Field label="Aluno ou paciente" className="sm:col-span-4" htmlFor="ev-aluno">
          <Select
            id="ev-aluno"
            value={alunoId}
            onChange={(e) => {
              setAlunoId(e.target.value);
              setSessaoId("");
            }}
            disabled={!!prefill?.aluno_id}
          >
            <option value="">Selecione</option>
            {alunos
              .filter((a) => a.ativo || String(a.id) === alunoId)
              .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Data" className="sm:col-span-2" htmlFor="ev-data">
          <Input id="ev-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </Field>

        <Field
          label="Atividade realizada"
          className="sm:col-span-6"
          htmlFor="ev-desc"
          hint="Exercícios, séries e cargas, ou o procedimento do atendimento."
        >
          <Textarea
            id="ev-desc"
            rows={4}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder={"Agachamento livre 4×10 · 60 kg\nSupino reto 4×8 · 40 kg"}
          />
        </Field>

        <Field label="Peso (kg)" className="sm:col-span-2" htmlFor="ev-peso">
          <Input id="ev-peso" inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} placeholder="Opcional" className="tnum" />
        </Field>
        <Field label="Gordura corporal (%)" className="sm:col-span-2" htmlFor="ev-gord">
          <Input id="ev-gord" inputMode="decimal" value={gordura} onChange={(e) => setGordura(e.target.value)} placeholder="Opcional" className="tnum" />
        </Field>
        <Field label="Sessão vinculada" className="sm:col-span-2" htmlFor="ev-sessao">
          <Select id="ev-sessao" value={sessaoId} onChange={(e) => setSessaoId(e.target.value)} disabled={!alunoId}>
            <option value="">Nenhuma</option>
            {sessoesVinculaveis.map((s) => (
              <option key={s.id} value={s.id}>
                {formatDataCurta(s.data)}, {s.hora_inicio} ({capitalizar(s.tipo)})
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Observações" className="sm:col-span-6" htmlFor="ev-obs">
          <Textarea id="ev-obs" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Como o aluno respondeu, dores, ajustes para a próxima sessão" />
        </Field>

        {erro && <p className="text-[13px] text-rose sm:col-span-6">{erro}</p>}
      </form>
    </Modal>
  );
}
