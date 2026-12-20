import { useState, type FormEvent } from "react";
import { LogoMark } from "../components/layout/Logo";
import { Button } from "../components/ui/Button";
import { Field, Input, Select } from "../components/ui/Field";
import { CATEGORIAS, useProfissional } from "../contexts/ProfissionalContext";
import { mensagemErro } from "../services/http";
import type { Categoria } from "../types/modulos";

const VAZIO = { nome: "", email: "", senha: "", categoria: "" as Categoria | "", registro: "" };

/** Login e criação de conta. */
export function Entrar() {
  const { entrar, criarConta } = useProfissional();
  const [nova, setNova] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const set = (campo: keyof typeof VAZIO) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [campo]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (nova && form.nome.trim().length < 2) return setErro("Informe seu nome.");
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setErro("Informe um e-mail válido.");
    if (nova && form.senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (nova && !form.categoria) return setErro("Escolha sua área de atuação.");
    if (!form.senha) return setErro("Informe sua senha.");
    setErro("");
    setEnviando(true);
    try {
      if (nova)
        await criarConta({
          nome: form.nome.trim(),
          email: form.email.trim(),
          senha: form.senha,
          categoria: form.categoria as Categoria,
          registro: form.registro.trim() || null,
        });
      else await entrar({ email: form.email.trim(), senha: form.senha });
    } catch (err) {
      setErro(mensagemErro(err));
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(0,560px)]">
      <div className="relative hidden overflow-hidden bg-navy lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="flex items-center gap-3">
          <LogoMark className="size-9" />
          <span className="text-lg font-semibold tracking-[-0.02em] text-white">Vitalis</span>
        </div>
        <DiaIlustrado />
        <p className="max-w-md text-[15px] leading-relaxed text-navy-100">
          Agenda, evolução dos alunos e finanças do seu negócio, num só lugar.
        </p>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <form onSubmit={enviar} className="w-full max-w-sm animate-pop-in" noValidate>
          <div className="mb-8 lg:hidden">
            <LogoMark className="size-10" />
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-ink">{nova ? "Criar sua conta" : "Entrar no Vitalis"}</h1>
          <p className="mt-1.5 text-sm text-muted">
            {nova ? "Só você terá acesso aos dados que cadastrar." : "Use o e-mail e a senha da sua conta."}
          </p>
          <div className="mt-8 space-y-4">
            {nova && (
              <Field label="Seu nome" htmlFor="en-nome">
                <Input id="en-nome" value={form.nome} onChange={set("nome")} autoComplete="name" maxLength={120} />
              </Field>
            )}
            <Field label="E-mail" htmlFor="en-email">
              <Input id="en-email" type="email" value={form.email} onChange={set("email")} autoComplete="username" />
            </Field>
            <Field label="Senha" htmlFor="en-senha" hint={nova ? "Pelo menos 8 caracteres." : undefined}>
              <Input
                id="en-senha"
                type="password"
                value={form.senha}
                onChange={set("senha")}
                autoComplete={nova ? "new-password" : "current-password"}
                maxLength={200}
              />
            </Field>
            {nova && (
              <>
                <Field label="Área de atuação" htmlFor="en-cat" hint="Define os indicadores iniciais de avaliação.">
                  <Select id="en-cat" value={form.categoria} onChange={set("categoria")}>
                    <option value="">Selecione</option>
                    {Object.entries(CATEGORIAS).map(([v, nome]) => (
                      <option key={v} value={v}>
                        {nome}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Registro profissional" htmlFor="en-reg" hint="Opcional. Ex.: CREF 012345-G/SP">
                  <Input id="en-reg" value={form.registro} onChange={set("registro")} maxLength={60} />
                </Field>
              </>
            )}
          </div>
          {erro && (
            <p role="alert" className="mt-4 text-[13px] text-rose">
              {erro}
            </p>
          )}
          <Button variant="primary" type="submit" className="mt-6 w-full" loading={enviando}>
            {nova ? "Criar conta" : "Entrar"}
          </Button>
          <p className="mt-5 text-center text-[13px] text-muted">
            {nova ? "Já tem conta?" : "Primeira vez aqui?"}{" "}
            <button
              type="button"
              className="font-medium text-navy hover:underline"
              onClick={() => {
                setNova((n) => !n);
                setErro("");
              }}
            >
              {nova ? "Entrar" : "Criar conta"}
            </button>
          </p>
        </form>
      </div>
    </div>
  );
}

/** Ilustração abstrata de um dia de agenda, coerente com a faixa "Seu dia" do dashboard. */
function DiaIlustrado() {
  const blocos = [
    { l: 0, w: 12, t: "s" },
    { l: 14, w: 10, t: "f" },
    { l: 26, w: 12, t: "s" },
    { l: 40, w: 12, t: "s" },
    { l: 54, w: 18, t: "f" },
    { l: 74, w: 12, t: "s" },
    { l: 88, w: 12, t: "f" },
  ];
  return (
    <div className="space-y-5" aria-hidden>
      {[0, 1, 2].map((linha) => (
        <div key={linha} className="relative h-10" style={{ opacity: 1 - linha * 0.28 }}>
          {blocos.map((b, i) => {
            const desloc = (linha * 23 + i * 7) % 9;
            return (
              <div
                key={i}
                className={
                  b.t === "s"
                    ? "absolute inset-y-0 rounded-md bg-white/90"
                    : "absolute inset-y-0 rounded-md border border-dashed border-emerald/60"
                }
                style={{ left: `${(b.l + desloc) % 92}%`, width: `${b.w - (desloc % 3)}%` }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
