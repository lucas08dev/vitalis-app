// Tipos dos módulos de conta, evolução, financeiro, inteligência, assistente e mensagens.

export type Categoria = "personal" | "fisioterapeuta" | "nutricionista" | "outro";

export interface Conta {
  id: number;
  nome: string;
  email: string;
  categoria: Categoria;
  registro: string | null;
  duracao_padrao: number;
  lembrete_auto: boolean;
  lembrete_horas: number;
  email_configurado: boolean;
}

export interface ContaCriar {
  nome: string;
  email: string;
  senha: string;
  categoria: Categoria;
  registro: string | null;
}

export type ContaAtualizar = Partial<
  Pick<Conta, "nome" | "categoria" | "registro" | "duracao_padrao" | "lembrete_auto" | "lembrete_horas">
>;

// ---------- Evolução ----------
export type Melhor = "maior" | "menor" | "neutro";

export interface IndicadorPayload {
  nome: string;
  unidade: string;
  melhor: Melhor;
}

export interface Indicador extends IndicadorPayload {
  id: number;
  ativo: boolean;
}

export interface ValorIndicador {
  indicador_id: number;
  valor: number;
}

export interface Avaliacao {
  id: number;
  data: string;
  observacoes: string | null;
  valores: ValorIndicador[];
}

export interface Ponto {
  data: string;
  valor: number;
}

export interface IndicadorProgresso {
  chave: string;
  nome: string;
  unidade: string;
  melhor: Melhor;
  pontos: Ponto[];
  primeiro: Ponto;
  ultimo: Ponto;
  penultimo: Ponto | null;
  variacao: number | null;
  variacao_pct: number | null;
  situacao: "melhorou" | "piorou" | "estável" | "mudou" | null;
  media_periodo: number | null;
  media_anterior: number | null;
}

export interface Frequencia {
  realizadas: number;
  faltas: number;
  canceladas: number;
  taxa: number | null;
}

export interface Meta {
  id: number;
  descricao: string;
  indicador: string | null;
  indicador_nome: string | null;
  unidade: string;
  valor_inicial: number | null;
  valor_alvo: number | null;
  valor_atual: number | null;
  progresso: number | null;
  atingida: boolean;
  prazo: string | null;
  status: "ativa" | "concluida" | "cancelada";
}

export interface MetaPayload {
  descricao: string;
  indicador: string | null;
  valor_alvo: number | null;
  prazo: string | null;
}

export interface Progresso {
  periodo: { inicio: string | null; fim: string };
  periodo_anterior: { inicio: string; fim: string } | null;
  indicadores: IndicadorProgresso[];
  frequencia: Frequencia;
  frequencia_anterior: Frequencia | null;
  por_mes: { mes: string; realizadas: number; faltas: number }[];
  metas: Meta[];
}

// ---------- Inteligência ----------
export interface Insight {
  tipo: "oportunidade" | "atencao" | "positivo";
  titulo: string;
  texto: string;
  base: string;
  rota: string | null;
}

export interface DiaNegocio {
  dia_semana: number;
  nome: string;
  atende: boolean;
  vezes: number;
  sessoes: number;
  faltas: number;
  canceladas: number;
  taxa_falta: number | null;
  ocupacao: number | null;
}

export interface Negocio {
  periodo: { inicio: string; fim: string };
  totais: {
    sessoes: number;
    realizadas: number;
    faltas: number;
    canceladas: number;
    sem_registro: number;
    ocupacao: number | null;
    taxa_falta: number | null;
    taxa_cancelamento: number | null;
  };
  alunos: { ativos: number; inativos: number; sem_atendimento: { id: number; nome: string }[] };
  por_dia: DiaNegocio[];
  mapa_horarios: { dia_semana: number; hora: number; sessoes: number }[];
  por_hora: { hora: number; sessoes: number }[];
  meses: { mes: string; realizadas: number; faltas: number; canceladas: number; recebido: number }[];
  insights: Insight[];
}

export type Nivel = "alto" | "médio" | "baixo";
export type Confianca = "alta" | "média" | "baixa";

export interface Risco {
  aluno_id: number;
  aluno_nome: string;
  nivel: Nivel | null;
  confianca: Confianca | null;
  queda_pct: number | null;
  ultima_sessao: string | null;
  frequencia_recente: number | null;
  frequencia_anterior: number | null;
  sinais: string[];
  acoes: string[];
}

export interface FaltaPrevista {
  sessao_id: number;
  aluno_id: number;
  aluno_nome: string;
  data: string;
  hora_inicio: string;
  probabilidade: number;
  nivel: Nivel;
  confianca: Confianca;
  motivos: string[];
}

export interface Previsoes {
  riscos: Risco[];
  faltas: {
    disponivel: boolean;
    sessoes_registradas: number;
    minimo: number;
    media_geral: number | null;
    sessoes: FaltaPrevista[];
    sem_dados: number;
    qualidade: { testadas: number; ganho_pct: number; melhor_que_media: boolean } | null;
  };
  cancelamentos: {
    tipo: "aluno" | "dia";
    aluno_id: number | null;
    nome: string;
    canceladas: number;
    total: number;
    taxa: number;
    media: number;
  }[];
}

export interface Alerta {
  id: string;
  tipo: "conflito" | "risco" | "falta" | "financeiro" | "registro" | "cancelamento";
  gravidade: "alta" | "media" | "baixa";
  titulo: string;
  texto: string;
  rota: string;
  aluno_id: number | null;
}

// ---------- Financeiro ----------
export type TipoLancamento = "receita" | "despesa";
export type Situacao = "pago" | "pendente" | "vencido";

export interface Lancamento {
  id: number;
  tipo: TipoLancamento;
  descricao: string;
  categoria: string;
  valor: number;
  vencimento: string;
  pago_em: string | null;
  situacao: Situacao;
  aluno_id: number | null;
  aluno_nome: string | null;
  sessao_id: number | null;
}

export interface LancamentoPayload {
  tipo: TipoLancamento;
  descricao: string;
  categoria: string;
  valor: string;
  vencimento: string;
  pago_em: string | null;
  aluno_id: number | null;
  sessao_id?: number | null;
  repetir_meses?: number;
}

export interface ResumoFinanceiro {
  mes: string;
  em_curso: boolean;
  comparado_com: { inicio: string; fim: string };
  recebido: number;
  recebido_anterior: number;
  variacao_pct: number | null;
  despesas: number;
  despesas_anterior: number;
  resultado: number;
  margem_pct: number | null;
  pendente: number;
  vencido: number;
  inadimplencia_pct: number | null;
  devedores: { aluno_id: number | null; aluno_nome: string; total: number; quantidade: number; desde: string }[];
  serie: { mes: string; receitas: number; despesas: number }[];
  janela_meses: number;
  por_cliente: { aluno_id: number | null; aluno_nome: string; total: number; participacao: number }[];
  por_servico: { servico: string; total: number; quantidade: number; media: number; por_hora: number | null }[];
  projecao: {
    disponivel: boolean;
    meses_fechados: number;
    minimo: number;
    meses: { mes: string; estimado: number; minimo: number; maximo: number; ja_lancado: number }[];
    premissas: string[];
  };
  insights: Insight[];
}

// ---------- Assistente e mensagens ----------
export interface AcaoAssistente {
  tipo: "agendar";
  rotulo: string;
  aluno_id: number | null;
  data: string;
  hora_inicio: string;
}

export interface ItemAssistente {
  titulo: string;
  detalhe: string;
  rota: string | null;
  pergunta: string | null;
  acao: AcaoAssistente | null;
}

export interface RespostaAssistente {
  texto: string;
  itens: ItemAssistente[];
  acao: AcaoAssistente | null;
  rota: string | null;
  rota_rotulo: string | null;
  sugestoes: string[];
  fonte: "dados" | "ajuda";
}

export type TipoMensagem = "lembrete" | "cancelamento" | "retencao" | "cobranca";

export interface RascunhoMensagem {
  tipo: TipoMensagem;
  aluno_id: number;
  aluno_nome: string;
  sessao_id?: number | null;
  data?: string;
  hora_inicio?: string;
  email: string | null;
  telefone: string | null;
  aceita_mensagens: boolean;
  texto: string;
}

export interface MensagemPayload {
  aluno_id: number;
  sessao_id?: number | null;
  tipo: TipoMensagem;
  canal: "email" | "whatsapp";
  texto: string;
}

export interface Mensagem {
  id: number;
  aluno_id: number;
  aluno_nome: string;
  sessao_id: number | null;
  tipo: TipoMensagem;
  canal: "email" | "whatsapp";
  texto: string;
  status: "enviando" | "enviada" | "falhou" | "aberta";
  erro: string | null;
  criado_em: string;
}
