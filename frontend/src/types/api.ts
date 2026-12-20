// Tipos que espelham os modelos do back-end (app/schemas.py).

export type StatusSessao = "agendada" | "realizada" | "cancelada" | "falta";

export interface Aluno {
  id: number;
  nome: string;
  email: string | null;
  telefone: string | null;
  data_nascimento: string | null; // YYYY-MM-DD
  objetivo: string | null;
  observacoes: string | null;
  ativo: boolean;
  aceita_mensagens: boolean;
  criado_em: string; // "YYYY-MM-DD HH:MM:SS"
}

export interface AlunoPayload {
  nome: string;
  email?: string | null;
  telefone?: string | null;
  data_nascimento?: string | null;
  objetivo?: string | null;
  observacoes?: string | null;
  aceita_mensagens?: boolean;
}

export interface AlunoUpdate extends Partial<AlunoPayload> {
  ativo?: boolean;
}

export interface Sessao {
  id: number;
  aluno_id: number;
  aluno_nome: string | null;
  data: string; // YYYY-MM-DD
  hora_inicio: string; // HH:MM
  hora_fim: string; // HH:MM
  tipo: string;
  status: StatusSessao;
  observacoes: string | null;
  reagendamentos: number;
}

export interface SessaoPayload {
  aluno_id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  tipo: string;
  observacoes?: string | null;
}

export interface Evolucao {
  id: number;
  aluno_id: number;
  sessao_id: number | null;
  data: string;
  descricao: string;
  peso_kg: number | null;
  gordura_pct: number | null;
  observacoes: string | null;
}

export interface EvolucaoPayload {
  data: string;
  descricao: string;
  sessao_id?: number | null;
  peso_kg?: number | null;
  gordura_pct?: number | null;
  observacoes?: string | null;
}

export interface Medicao {
  data: string;
  peso_kg: number | null;
  gordura_pct: number | null;
}

export interface ResumoEvolucao {
  aluno_id: number;
  primeira_medicao: Medicao | null;
  ultima_medicao: Medicao | null;
  variacao: { peso_kg: number; gordura_pct: number | null } | null;
  sessoes: { realizadas: number; faltas: number; agendadas: number };
}

export interface Expediente {
  dia_semana: number; // 0 = segunda ... 6 = domingo
  inicio: string; // HH:MM:SS ou HH:MM
  fim: string;
}

export interface Intervalo {
  inicio: string;
  fim: string;
}

export interface AgendaDia {
  data: string;
  expediente: Intervalo | null;
  duracao_minutos: number;
  horarios_livres: Intervalo[];
}

export interface ItemFaq {
  id: string;
  categoria: string;
  pergunta: string;
  resposta: string;
  rota: string | null;
  rota_rotulo: string | null;
}
