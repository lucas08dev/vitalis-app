import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarX2, Clock } from "lucide-react";
import { Button } from "../ui/Button";
import { Field, Input, Select, Textarea } from "../ui/Field";
import { Modal } from "../ui/Modal";
import { Skeleton } from "../ui/Display";
import { useAgendarSessao, useAlunos, useHorariosLivres, useReagendarSessao } from "../../hooks/useApi";
import { useProfissional } from "../../contexts/ProfissionalContext";
import type { Sessao } from "../../types/api";
import { duracaoMin, formatDataLonga, fromMin, hojeISO, toMin } from "../../utils/date";
import { TIPOS_SESSAO, capitalizar, cx } from "../../utils/format";

export interface SessaoPrefill {
  aluno_id?: number;
  data?: string;
  hora_inicio?: string;
}

const DURACOES = [30, 45, 60, 75, 90, 120];

export function SessaoFormModal({
  open,
  onClose,
  prefill,
  original,
}: {
  open: boolean;
  onClose: () => void;
  prefill?: SessaoPrefill;
  original?: Sessao | null; // quando presente, o formulário reagenda esta sessão
}) {
  const { preferencias } = useProfissional();
  const { data: alunos = [], isLoading: carregandoAlunos } = useAlunos();
  const agendar = useAgendarSessao();
  const reagendar = useReagendarSessao();

  const [alunoId, setAlunoId] = useState("");
  const [data, setData] = useState(hojeISO());
  const [inicio, setInicio] = useState("");
  const [duracao, setDuracao] = useState(preferencias.duracaoPadrao);
  const [tipo, setTipo] = useState("treino");
  const [obs, setObs] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErro(null);
    if (original) {
      setAlunoId(String(original.aluno_id));
      setData(original.data);
      setInicio(original.hora_inicio);
      setDuracao(duracaoMin(original.hora_inicio, original.hora_fim));
      setTipo(original.tipo);
      setObs(original.observacoes ?? "");
    } else {
      setAlunoId(prefill?.aluno_id ? String(prefill.aluno_id) : "");
      setData(prefill?.data ?? hojeISO());
      setInicio(prefill?.hora_inicio ?? "");
      setDuracao(preferencias.duracaoPadrao);
      setTipo("treino");
      setObs("");
    }
  }, [open, original, prefill, preferencias.duracaoPadrao]);

  const ativos = useMemo(
    () => alunos.filter((a) => a.ativo).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    [alunos],
  );

  const livres = useHorariosLivres(data, duracao, 30, open && !!data);
  const fim = inicio ? fromMin(toMin(inicio) + duracao) : "";
  const passouDoDia = inicio && toMin(inicio) + duracao > 24 * 60;

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (!alunoId) return setErro("Escolha o aluno ou paciente.");
    if (!data) return setErro("Escolha a data.");
    if (!inicio) return setErro("Escolha um horário livre ou digite o horário de início.");
    if (passouDoDia) return setErro("A sessão precisa terminar no mesmo dia.");
    setErro(null);
    const dados = {
      aluno_id: Number(alunoId),
      data,
      hora_inicio: inicio,
      hora_fim: fim,
      tipo: tipo.trim() || "treino",
      observacoes: obs.trim() || null,
    };
    const opcoes = { onSuccess: onClose, onError: () => undefined };
    if (original) reagendar.mutate({ original, dados }, opcoes);
    else agendar.mutate(dados, opcoes);
  }

  const pendente = agendar.isPending || reagendar.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={original ? "Reagendar sessão" : "Novo agendamento"}
      description={
        original
          ? `${original.aluno_nome}: atualmente marcada para ${formatDataLonga(original.data)}, ${original.hora_inicio}`
          : "Os horários sugeridos já consideram o expediente e as sessões marcadas."
      }
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="form-sessao" loading={pendente}>
            {original ? "Reagendar" : "Agendar sessão"}
          </Button>
        </>
      }
    >
      <form id="form-sessao" onSubmit={enviar} className="grid grid-cols-1 gap-4 sm:grid-cols-6" noValidate>
        <Field label="Aluno ou paciente" className="sm:col-span-6" htmlFor="se-aluno">
          <Select
            id="se-aluno"
            value={alunoId}
            onChange={(e) => setAlunoId(e.target.value)}
            disabled={!!original || carregandoAlunos}
          >
            <option value="">{carregandoAlunos ? "Carregando…" : "Selecione"}</option>
            {ativos.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
                {a.objetivo ? `  (${a.objetivo})` : ""}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Data" className="sm:col-span-2" htmlFor="se-data">
          <Input id="se-data" type="date" value={data} onChange={(e) => { setData(e.target.value); setInicio(""); }} />
        </Field>
        <Field label="Duração" className="sm:col-span-2" htmlFor="se-dur">
          <Select id="se-dur" value={duracao} onChange={(e) => { setDuracao(Number(e.target.value)); }}>
            {DURACOES.map((d) => (
              <option key={d} value={d}>
                {d} minutos
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tipo" className="sm:col-span-2" htmlFor="se-tipo">
          <Input id="se-tipo" list="tipos-sessao" value={tipo} onChange={(e) => setTipo(e.target.value)} />
          <datalist id="tipos-sessao">
            {TIPOS_SESSAO.map((t) => (
              <option key={t} value={t}>
                {capitalizar(t)}
              </option>
            ))}
          </datalist>
        </Field>

        <div className="sm:col-span-6">
          <div className="mb-2 flex items-end justify-between gap-3">
            <span className="text-[13px] font-medium text-ink-2">Horário</span>
            <span className="text-xs text-muted">
              {livres.data?.expediente
                ? `Expediente ${livres.data.expediente.inicio}–${livres.data.expediente.fim}`
                : ""}
            </span>
          </div>
          <div className="rounded-[10px] border border-line bg-canvas p-3">
            {livres.isLoading ? (
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 10 }, (_, i) => (
                  <Skeleton key={i} className="h-8 w-16" />
                ))}
              </div>
            ) : livres.isError ? (
              <p className="text-[13px] text-rose">Não foi possível buscar os horários livres.</p>
            ) : !livres.data?.expediente ? (
              <p className="flex items-center gap-2 text-[13px] text-muted">
                <CalendarX2 className="size-4" /> Não há atendimento neste dia. Ajuste o expediente em Configurações.
              </p>
            ) : livres.data.horarios_livres.length === 0 ? (
              <p className="flex items-center gap-2 text-[13px] text-muted">
                <CalendarX2 className="size-4" /> Nenhum horário livre para {duracao} minutos neste dia.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {livres.data.horarios_livres.map((h) => (
                  <button
                    type="button"
                    key={h.inicio}
                    onClick={() => setInicio(h.inicio)}
                    aria-pressed={inicio === h.inicio}
                    className={cx(
                      "tnum h-8 rounded-md border px-2.5 text-[13px] font-medium transition-colors",
                      inicio === h.inicio
                        ? "border-navy bg-navy text-white"
                        : "border-line bg-surface text-ink-2 hover:border-emerald hover:text-emerald-700",
                    )}
                  >
                    {h.inicio}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
              <label htmlFor="se-ini" className="whitespace-nowrap text-[13px] text-muted">
                Ou digite
              </label>
              <Input
                id="se-ini"
                type="time"
                step={300}
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                className="tnum w-32"
              />
              {inicio && !passouDoDia && (
                <span className="tnum flex items-center gap-1.5 whitespace-nowrap text-[13px] text-ink-2">
                  <Clock className="size-3.5 text-faint" />
                  {inicio} até {fim}
                </span>
              )}
            </div>
          </div>
          {original && (
            <p className="mt-2 text-xs text-muted">
              O horário atual da sessão aparece como ocupado. Para manter o horário e mudar só a duração, digite o
              mesmo início.
            </p>
          )}
        </div>

        <Field label="Observações" className="sm:col-span-6" htmlFor="se-obs">
          <Textarea id="se-obs" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" />
        </Field>

        {erro && <p className="text-[13px] text-rose sm:col-span-6">{erro}</p>}
      </form>
    </Modal>
  );
}
