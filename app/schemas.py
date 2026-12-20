"""Modelos de entrada e saída da API (validação com Pydantic)."""
from datetime import date, time
from decimal import Decimal
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, model_validator

StatusSessao = Literal["agendada", "realizada", "cancelada", "falta"]


# ---------- Alunos ----------
class AlunoBase(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    email: Optional[EmailStr] = None
    telefone: Optional[str] = None
    data_nascimento: Optional[date] = None
    objetivo: Optional[str] = None
    observacoes: Optional[str] = None
    aceita_mensagens: bool = True


class AlunoCriar(AlunoBase):
    pass


class AlunoAtualizar(BaseModel):
    nome: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None
    telefone: Optional[str] = None
    data_nascimento: Optional[date] = None
    objetivo: Optional[str] = None
    observacoes: Optional[str] = None
    ativo: Optional[bool] = None
    aceita_mensagens: Optional[bool] = None


class Aluno(AlunoBase):
    id: int
    ativo: bool
    criado_em: str


# ---------- Sessões ----------
class SessaoCriar(BaseModel):
    aluno_id: int
    data: date
    hora_inicio: time
    hora_fim: time
    tipo: str = "treino"
    observacoes: Optional[str] = None

    @model_validator(mode="after")
    def validar_horario(self):
        if self.hora_inicio >= self.hora_fim:
            raise ValueError("hora_inicio deve ser anterior a hora_fim")
        return self


class SessaoHorario(BaseModel):
    data: date
    hora_inicio: time
    hora_fim: time
    tipo: Optional[str] = None
    observacoes: Optional[str] = None

    @model_validator(mode="after")
    def validar_horario(self):
        if self.hora_inicio >= self.hora_fim:
            raise ValueError("hora_inicio deve ser anterior a hora_fim")
        return self


class SessaoStatus(BaseModel):
    status: StatusSessao


class Sessao(BaseModel):
    id: int
    aluno_id: int
    aluno_nome: Optional[str] = None
    data: str
    hora_inicio: str
    hora_fim: str
    tipo: str
    status: StatusSessao
    observacoes: Optional[str] = None
    reagendamentos: int = 0


# ---------- Evolução ----------
class EvolucaoCriar(BaseModel):
    data: date
    descricao: str = Field(min_length=1)
    sessao_id: Optional[int] = None
    peso_kg: Optional[float] = Field(default=None, gt=0)
    gordura_pct: Optional[float] = Field(default=None, ge=0, le=100)
    observacoes: Optional[str] = None


class Evolucao(BaseModel):
    id: int
    aluno_id: int
    sessao_id: Optional[int] = None
    data: str
    descricao: str
    peso_kg: Optional[float] = None
    gordura_pct: Optional[float] = None
    observacoes: Optional[str] = None


# ---------- Agenda ----------
class Expediente(BaseModel):
    dia_semana: int = Field(ge=0, le=6, description="0 = segunda ... 6 = domingo")
    inicio: time
    fim: time

    @model_validator(mode="after")
    def validar_horario(self):
        if self.inicio >= self.fim:
            raise ValueError("inicio deve ser anterior a fim")
        return self


class HorarioLivre(BaseModel):
    inicio: str
    fim: str


class AgendaDia(BaseModel):
    data: str
    expediente: Optional[HorarioLivre] = None
    duracao_minutos: int
    horarios_livres: list[HorarioLivre]


# ---------- Conta ----------
Categoria = Literal["personal", "fisioterapeuta", "nutricionista", "outro"]


class ContaCriar(BaseModel):
    nome: str = Field(min_length=2, max_length=120)
    email: EmailStr
    senha: str = Field(min_length=8, max_length=200)
    categoria: Categoria = "outro"
    registro: Optional[str] = Field(default=None, max_length=60)


class Entrar(BaseModel):
    email: EmailStr
    senha: str = Field(min_length=1, max_length=200)


class ContaAtualizar(BaseModel):
    nome: Optional[str] = Field(default=None, min_length=2, max_length=120)
    categoria: Optional[Categoria] = None
    registro: Optional[str] = Field(default=None, max_length=60)
    duracao_padrao: Optional[int] = Field(default=None, ge=15, le=240)
    lembrete_auto: Optional[bool] = None
    lembrete_horas: Optional[int] = Field(default=None, ge=1, le=72)


class SenhaTrocar(BaseModel):
    senha_atual: str = Field(max_length=200)
    senha_nova: str = Field(min_length=8, max_length=200)


class SenhaConfirmar(BaseModel):
    senha: str = Field(max_length=200)


class Conta(BaseModel):
    id: int
    nome: str
    email: str
    categoria: Categoria
    registro: Optional[str] = None
    duracao_padrao: int
    lembrete_auto: bool
    lembrete_horas: int
    email_configurado: bool = False


# ---------- Avaliações e metas ----------
Melhor = Literal["maior", "menor", "neutro"]


class IndicadorCriar(BaseModel):
    nome: str = Field(min_length=2, max_length=80)
    unidade: str = Field(default="", max_length=20)
    melhor: Melhor = "neutro"


class Indicador(IndicadorCriar):
    id: int
    ativo: bool


class ValorIndicador(BaseModel):
    indicador_id: int
    valor: float = Field(ge=-10_000, le=100_000, allow_inf_nan=False)


class AvaliacaoCriar(BaseModel):
    data: date
    observacoes: Optional[str] = Field(default=None, max_length=4000)
    valores: list[ValorIndicador] = Field(min_length=1, max_length=60)


class Avaliacao(BaseModel):
    id: int
    data: str
    observacoes: Optional[str] = None
    valores: list[ValorIndicador]


class MetaCriar(BaseModel):
    descricao: str = Field(min_length=2, max_length=200)
    indicador: Optional[str] = None
    valor_alvo: Optional[float] = Field(default=None, allow_inf_nan=False)
    prazo: Optional[date] = None

    @model_validator(mode="after")
    def validar(self):
        if self.indicador and self.valor_alvo is None:
            raise ValueError("informe o valor que deseja alcançar")
        return self


class MetaStatus(BaseModel):
    status: Literal["ativa", "concluida", "cancelada"]


# ---------- Financeiro ----------
class LancamentoCriar(BaseModel):
    tipo: Literal["receita", "despesa"]
    descricao: str = Field(min_length=2, max_length=160)
    categoria: str = Field(min_length=2, max_length=60)
    valor: Decimal = Field(gt=0, le=10_000_000, max_digits=12, decimal_places=2)
    vencimento: date
    pago_em: Optional[date] = None
    aluno_id: Optional[int] = None
    sessao_id: Optional[int] = None
    repetir_meses: int = Field(default=1, ge=1, le=24, description="Cria uma cobrança por mês")


class LancamentoAtualizar(BaseModel):
    descricao: str = Field(min_length=2, max_length=160)
    categoria: str = Field(min_length=2, max_length=60)
    valor: Decimal = Field(gt=0, le=10_000_000, max_digits=12, decimal_places=2)
    vencimento: date
    pago_em: Optional[date] = None
    aluno_id: Optional[int] = None


class Pagamento(BaseModel):
    pago_em: Optional[date] = Field(default=None, description="Vazio volta para pendente")


class Lancamento(BaseModel):
    id: int
    tipo: Literal["receita", "despesa"]
    descricao: str
    categoria: str
    valor: float
    vencimento: str
    pago_em: Optional[str] = None
    situacao: Literal["pago", "pendente", "vencido"]
    aluno_id: Optional[int] = None
    aluno_nome: Optional[str] = None
    sessao_id: Optional[int] = None


# ---------- Mensagens e assistente ----------
class MensagemCriar(BaseModel):
    aluno_id: int
    sessao_id: Optional[int] = None
    tipo: Literal["lembrete", "cancelamento", "retencao", "cobranca"]
    canal: Literal["email", "whatsapp"]
    texto: str = Field(min_length=5, max_length=2000)


class PerguntaAssistente(BaseModel):
    mensagem: str = Field(min_length=2, max_length=300)
