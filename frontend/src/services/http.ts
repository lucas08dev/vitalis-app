import axios, { AxiosError } from "axios";

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "/api",
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

/** Disparado quando a API recusa a sessão de login (expirada ou encerrada). */
export const EVENTO_SEM_ACESSO = "vitalis:sem-acesso";

/** Erro normalizado a partir das respostas do FastAPI. */
export class ApiError extends Error {
  status: number | null;
  constructor(message: string, status: number | null) {
    super(message);
    this.status = status;
  }
}

const NOMES_CAMPOS: Record<string, string> = {
  nome: "Nome",
  email: "E-mail",
  telefone: "Telefone",
  data_nascimento: "Data de nascimento",
  data: "Data",
  hora_inicio: "Início",
  hora_fim: "Fim",
  descricao: "Descrição",
  peso_kg: "Peso",
  gordura_pct: "Gordura",
  inicio: "Início",
  fim: "Fim",
  senha: "Senha",
  senha_nova: "Nova senha",
  valor: "Valor",
  vencimento: "Vencimento",
  categoria: "Categoria",
};

interface ValidationItem {
  loc?: (string | number)[];
  msg?: string;
}

function mensagemDeValidacao(itens: ValidationItem[]): string {
  return itens
    .map((item) => {
      const campo = String(item.loc?.[item.loc.length - 1] ?? "");
      const nome = NOMES_CAMPOS[campo];
      const msg = (item.msg ?? "valor inválido").replace(/^Value error, /, "");
      return nome ? `${nome}: ${msg}` : msg;
    })
    .join("; ");
}

http.interceptors.response.use(
  (res) => res,
  (error: AxiosError<{ detail?: string | ValidationItem[] }>) => {
    const { status, data } = error.response ?? { status: 0, data: undefined };
    // Sem resposta, ou o proxy do Vite respondeu com corpo vazio / 502-504: a API está fora do ar
    const semApi = !error.response || [502, 503, 504].includes(status) || (status >= 500 && !data);
    if (semApi) {
      return Promise.reject(
        new ApiError(
          "Não foi possível falar com a API. Verifique se o back-end está rodando (uvicorn app.main:app) na porta configurada.",
          null,
        ),
      );
    }
    let message = "A API retornou um erro inesperado.";
    if (typeof data?.detail === "string") message = data.detail;
    else if (Array.isArray(data?.detail)) message = mensagemDeValidacao(data.detail);
    else if (status === 404) message = "Registro não encontrado.";
    else if (status >= 500) message = "Erro interno na API. Tente novamente em instantes.";
    if (status === 401 && !error.config?.url?.startsWith("/conta/entrar")) window.dispatchEvent(new Event(EVENTO_SEM_ACESSO));
    return Promise.reject(new ApiError(message, status));
  },
);

export function mensagemErro(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Algo deu errado.";
}
