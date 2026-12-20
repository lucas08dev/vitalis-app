import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Download, Pencil, Plus } from "lucide-react";
import { CATEGORIAS, useProfissional } from "../../contexts/ProfissionalContext";
import { useToast } from "../../contexts/ToastContext";
import { useIndicadores, useSalvarIndicador } from "../../hooks/useModulos";
import { mensagemErro } from "../../services/http";
import { contaApi } from "../../services/modulos";
import type { Categoria, Conta, ContaAtualizar, Indicador, IndicadorPayload, Melhor } from "../../types/modulos";
import { baixar } from "../../utils/arquivo";
import { hojeISO } from "../../utils/date";
import { cx } from "../../utils/format";
import { Button } from "../ui/Button";
import { ErrorState, Panel, SkeletonRows } from "../ui/Display";
import { Field, Input, Select } from "../ui/Field";
import { Modal } from "../ui/Modal";
import { Toggle } from "../ui/Toggle";

/** Executa uma ação da conta com aviso de sucesso ou erro. */
function useAcaoConta() {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  async function executar(fn: () => Promise<unknown>, sucesso?: string) {
    setOcupado(true);
    try {
      await fn();
      if (sucesso) toast.success(sucesso);
      return true;
    } catch (e) {
      toast.error("Não foi possível concluir", mensagemErro(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { executar, ocupado };
}

export function Perfil() {
  const { profissional, atualizar } = useProfissional();
  const conta = profissional as Conta;
  const { executar, ocupado } = useAcaoConta();
  const [form, setForm] = useState({ nome: conta.nome, categoria: conta.categoria, registro: conta.registro ?? "" });
  const mudou = form.nome !== conta.nome || form.categoria !== conta.categoria || form.registro !== (conta.registro ?? "");
  return (
    <Panel
      title="Seu perfil"
      description={conta.email}
      actions={
        mudou && (
          <Button
            size="sm"
            variant="primary"
            loading={ocupado}
            disabled={form.nome.trim().length < 2}
            onClick={() => executar(() => atualizar({ nome: form.nome.trim(), categoria: form.categoria, registro: form.registro.trim() || null }), "Perfil atualizado")}
          >
            Salvar perfil
          </Button>
        )
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="Nome" htmlFor="pf-nome">
          <Input id="pf-nome" value={form.nome} maxLength={120} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
        </Field>
        <Field label="Área de atuação" htmlFor="pf-cat">
          <Select id="pf-cat" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as Categoria })}>
            {Object.entries(CATEGORIAS).map(([v, nome]) => (
              <option key={v} value={v}>
                {nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Registro profissional" htmlFor="pf-reg">
          <Input id="pf-reg" value={form.registro} maxLength={60} onChange={(e) => setForm({ ...form, registro: e.target.value })} />
        </Field>
      </div>
    </Panel>
  );
}

export function Atendimento() {
  const { profissional, atualizar } = useProfissional();
  const conta = profissional as Conta;
  const { executar, ocupado } = useAcaoConta();
  const salvar = (c: ContaAtualizar) => executar(() => atualizar(c), "Preferência salva");
  return (
    <Panel title="Atendimento e lembretes">
      <div className="space-y-5">
        <Field label="Duração padrão das sessões" hint="Usada no agendamento, no assistente e na contagem de horários livres." className="max-w-xs" htmlFor="pr-dur">
          <Select id="pr-dur" value={conta.duracao_padrao} disabled={ocupado} onChange={(e) => salvar({ duracao_padrao: Number(e.target.value) })}>
            {[...new Set([30, 45, 60, 75, 90, conta.duracao_padrao])].sort((a, b) => a - b).map((d) => (
              <option key={d} value={d}>
                {d} minutos
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex items-start gap-3 border-t border-line pt-5">
          <span className={cx("mt-0.5 flex", !conta.email_configurado && "pointer-events-none opacity-40")}>
            <Toggle checked={conta.lembrete_auto && conta.email_configurado} onChange={(v) => salvar({ lembrete_auto: v })} label="Lembretes automáticos por e-mail" disabled={ocupado || !conta.email_configurado} />
          </span>
          <div className="text-[13px]">
            <p className="font-medium text-ink">Lembretes automáticos por e-mail</p>
            <p className="mt-0.5 max-w-xl text-muted">
              {conta.email_configurado
                ? "Envia lembretes de sessão e avisos de cancelamento para quem tem e-mail e aceita mensagens. A API precisa estar no ar."
                : "Para ligar, configure o servidor de e-mail no arquivo .env da API. O passo a passo está no README."}{" "}
              <Link to="/mensagens" className="font-medium text-navy hover:underline">
                Ver mensagens
              </Link>
            </p>
          </div>
        </div>
        <Field label="Antecedência do lembrete" className="max-w-xs" htmlFor="pr-ant">
          <Select id="pr-ant" value={conta.lembrete_horas} disabled={ocupado} onChange={(e) => salvar({ lembrete_horas: Number(e.target.value) })}>
            {[...new Set([2, 6, 12, 24, 48, conta.lembrete_horas])].sort((a, b) => a - b).map((h) => (
              <option key={h} value={h}>
                {h} horas antes
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Panel>
  );
}

const MELHOR: Record<Melhor, string> = { maior: "Melhor quando sobe", menor: "Melhor quando desce", neutro: "Só acompanhar" };
const NOVO: IndicadorPayload = { nome: "", unidade: "", melhor: "maior" };

export function Indicadores() {
  const { data, error, refetch } = useIndicadores();
  const salvar = useSalvarIndicador();
  const [editando, setEditando] = useState<Indicador | IndicadorPayload | null>(null);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!editando || editando.nome.trim().length < 2) return;
    salvar.mutate({ ...editando, nome: editando.nome.trim(), unidade: editando.unidade.trim() }, { onSuccess: () => setEditando(null) });
  }

  return (
    <Panel
      title="Indicadores de avaliação"
      description="O que você mede em cada avaliação. Peso e gordura já ficam nos registros de evolução."
      actions={
        <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setEditando(NOVO)}>
          Novo indicador
        </Button>
      }
    >
      {error ? (
        <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
      ) : !data ? (
        <SkeletonRows rows={3} />
      ) : data.length === 0 ? (
        <p className="text-[13px] text-muted">Nenhum indicador. Crie o primeiro para registrar avaliações.</p>
      ) : (
        <ul className="-my-2.5 divide-y divide-line">
          {data.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-2.5">
              <Toggle checked={i.ativo} disabled={salvar.isPending} onChange={(ativo) => salvar.mutate({ ...i, ativo })} label={`${i.nome} nas avaliações`} />
              <span className={cx("min-w-0 flex-1 text-[13.5px]", i.ativo ? "text-ink" : "text-muted")}>
                <span className="font-medium">{i.nome}</span>
                {i.unidade && <span className="text-muted"> ({i.unidade})</span>}
                <span className="block text-[12.5px] text-muted">{MELHOR[i.melhor]}</span>
              </span>
              <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditando(i)}>
                Editar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={!!editando}
        onClose={() => setEditando(null)}
        size="sm"
        title={editando && "id" in editando ? "Editar indicador" : "Novo indicador"}
        footer={
          <>
            <Button onClick={() => setEditando(null)}>Cancelar</Button>
            <Button variant="primary" type="submit" form="form-indicador" loading={salvar.isPending} disabled={(editando?.nome.trim().length ?? 0) < 2}>
              Salvar indicador
            </Button>
          </>
        }
      >
        {editando && (
          <form id="form-indicador" onSubmit={enviar} className="space-y-4">
            <Field label="Nome" htmlFor="in-nome">
              <Input id="in-nome" value={editando.nome} maxLength={60} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} placeholder="Flexão do joelho" />
            </Field>
            <Field label="Unidade" htmlFor="in-un" hint="Opcional. Ex.: kg, cm, °, 0 a 10">
              <Input id="in-un" value={editando.unidade} maxLength={15} onChange={(e) => setEditando({ ...editando, unidade: e.target.value })} />
            </Field>
            <Field label="Como interpretar" htmlFor="in-mel">
              <Select id="in-mel" value={editando.melhor} onChange={(e) => setEditando({ ...editando, melhor: e.target.value as Melhor })}>
                {Object.entries(MELHOR).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </Select>
            </Field>
          </form>
        )}
      </Modal>
    </Panel>
  );
}

export function Seguranca() {
  const { esquecer } = useProfissional();
  const { executar, ocupado } = useAcaoConta();
  const toast = useToast();
  const [senhas, setSenhas] = useState({ atual: "", nova: "" });
  const [excluindo, setExcluindo] = useState(false);
  const [senha, setSenha] = useState("");

  async function trocar(e: FormEvent) {
    e.preventDefault();
    if (await executar(() => contaApi.trocarSenha({ senha_atual: senhas.atual, senha_nova: senhas.nova }), "Senha alterada. Outros acessos foram encerrados."))
      setSenhas({ atual: "", nova: "" });
  }

  async function excluir(e: FormEvent) {
    e.preventDefault();
    if (await executar(() => contaApi.excluir(senha))) {
      toast.success("Conta excluída", "Todos os seus dados foram apagados.");
      esquecer();
    }
  }

  return (
    <>
      <Panel title="Senha">
        <form onSubmit={trocar} className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <Field label="Senha atual" htmlFor="se-atual">
            <Input id="se-atual" type="password" autoComplete="current-password" value={senhas.atual} onChange={(e) => setSenhas({ ...senhas, atual: e.target.value })} />
          </Field>
          <Field label="Nova senha, com 8 caracteres ou mais" htmlFor="se-nova">
            <Input id="se-nova" type="password" autoComplete="new-password" value={senhas.nova} onChange={(e) => setSenhas({ ...senhas, nova: e.target.value })} />
          </Field>
          <Button type="submit" loading={ocupado && !excluindo} disabled={!senhas.atual || senhas.nova.length < 8}>
            Trocar senha
          </Button>
        </form>
      </Panel>

      <Panel title="Seus dados e a LGPD">
        <div className="space-y-3 text-[13px] leading-relaxed text-ink-2">
          <p>
            Tudo fica no banco da API, no computador onde ela roda. As análises, as previsões e o assistente funcionam ali mesmo: nada é enviado a serviços de terceiros. As exceções são as mensagens que você manda por e-mail ou abre no WhatsApp.
          </p>
          <p>
            Registros de saúde são dados sensíveis. Peça a autorização de cada pessoa e, se alguém pedir, baixe ou apague os dados dela pelo menu do perfil.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              size="sm"
              icon={<Download className="size-3.5" />}
              loading={ocupado && !excluindo && !senhas.atual}
              onClick={() => executar(async () => baixar(await contaApi.exportar(), `vitalis-meus-dados-${hojeISO()}.json`), "Cópia dos dados baixada")}
            >
              Baixar todos os dados
            </Button>
            <Button size="sm" variant="ghost" className="text-rose hover:text-rose" onClick={() => setExcluindo(true)}>
              Excluir conta
            </Button>
          </div>
        </div>
      </Panel>

      <Modal
        open={excluindo}
        onClose={() => setExcluindo(false)}
        size="sm"
        title="Excluir conta?"
        description="Alunos, sessões, evoluções, finanças e mensagens serão apagados. Isso não pode ser desfeito."
        footer={
          <>
            <Button onClick={() => setExcluindo(false)}>Cancelar</Button>
            <Button variant="danger" type="submit" form="form-excluir" loading={ocupado} disabled={!senha}>
              Excluir definitivamente
            </Button>
          </>
        }
      >
        <form id="form-excluir" onSubmit={excluir}>
          <Field label="Sua senha" htmlFor="ex-senha">
            <Input id="ex-senha" type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
          </Field>
        </form>
      </Modal>
    </>
  );
}
