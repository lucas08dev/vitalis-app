import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, EVENTO_SEM_ACESSO } from "../services/http";
import { contaApi } from "../services/modulos";
import type { Categoria, Conta, ContaAtualizar, ContaCriar } from "../types/modulos";

export const CATEGORIAS: Record<Categoria, string> = {
  personal: "Personal trainer",
  fisioterapeuta: "Fisioterapeuta",
  nutricionista: "Nutricionista",
  outro: "Outro profissional",
};

interface Ctx {
  /** undefined: ainda verificando; null: sem login */
  profissional: Conta | null | undefined;
  erro: Error | null;
  tentarDeNovo: () => void;
  preferencias: { duracaoPadrao: number };
  entrar: (c: { email: string; senha: string }) => Promise<void>;
  criarConta: (c: ContaCriar) => Promise<void>;
  atualizar: (c: ContaAtualizar) => Promise<void>;
  sair: () => Promise<void>;
  /** Limpa os dados deste navegador depois que a conta foi encerrada na API. */
  esquecer: () => void;
}

const CHAVE = ["conta"];
const ProfissionalContext = createContext<Ctx | null>(null);

export function ProfissionalProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const contaQ = useQuery<Conta | null, Error>({
    queryKey: CHAVE,
    queryFn: () =>
      contaApi.minha().catch((e) => {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }),
    staleTime: Infinity,
  });

  // Nada de uma conta pode aparecer para a próxima pessoa que entrar neste navegador
  const trocar = useCallback(
    (conta: Conta | null) => {
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== CHAVE[0] });
      qc.setQueryData(CHAVE, conta);
    },
    [qc],
  );
  // A próxima conta começa no dashboard, não na página de um aluno da anterior
  const esquecer = useCallback(() => {
    trocar(null);
    navigate("/");
  }, [trocar, navigate]);

  useEffect(() => {
    // Versões anteriores guardavam o perfil no navegador
    localStorage.removeItem("vitalis.profissional");
    localStorage.removeItem("vitalis.preferencias");
    // Acesso expirado: mantém a página para a pessoa continuar depois de entrar
    const expirou = () => trocar(null);
    window.addEventListener(EVENTO_SEM_ACESSO, expirou);
    return () => window.removeEventListener(EVENTO_SEM_ACESSO, expirou);
  }, [trocar]);

  const conta = contaQ.data;
  const { refetch, error } = contaQ;
  const value = useMemo<Ctx>(
    () => ({
      profissional: conta,
      erro: conta === undefined ? error : null,
      tentarDeNovo: () => void refetch(),
      preferencias: { duracaoPadrao: conta?.duracao_padrao ?? 60 },
      entrar: async (c) => trocar(await contaApi.entrar(c)),
      criarConta: async (c) => trocar(await contaApi.criar(c)),
      atualizar: async (c) => void qc.setQueryData(CHAVE, await contaApi.atualizar(c)),
      sair: async () => {
        await contaApi.sair();
        esquecer();
      },
      esquecer,
    }),
    [conta, error, refetch, trocar, esquecer, qc],
  );

  return <ProfissionalContext.Provider value={value}>{children}</ProfissionalContext.Provider>;
}

export function useProfissional() {
  const ctx = useContext(ProfissionalContext);
  if (!ctx) throw new Error("useProfissional precisa estar dentro de ProfissionalProvider");
  return ctx;
}
