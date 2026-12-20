# Vitalis

**Plataforma de gestão para personal trainers, fisioterapeutas e nutricionistas.**
Agenda, alunos, evolução, financeiro e inteligência do negócio, em um só lugar.

![Prévia do Vitalis](docs/preview.gif)

> As capturas usam dados de demonstração; nomes e valores são fictícios.

---

## O problema

O profissional de saúde autônomo cuida bem dos alunos, mas o negócio fica espalhado: agenda no caderno,
cobrança na planilha, lembrete perdido no WhatsApp e nenhuma visão de quem está prestes a desistir.

## A solução

| | Módulo | O que faz |
|---|---|---|
| 📊 | **Dashboard** | O dia inteiro numa faixa: sessões, horários livres e o “agora”. Indicadores com comparação automática. |
| 📅 | **Agenda** | Impede conflito de horário, respeita o expediente de cada dia, sugere horários livres e reagenda sem retrabalho. |
| 👤 | **Alunos** | Ficha completa com observações, medidas com gráfico, metas e linha do tempo de atendimentos. |
| 📈 | **Evolução** | Avaliações com indicadores personalizáveis, comparação entre períodos e relatório para imprimir ou salvar em PDF. |
| 🔎 | **Inteligência** | Risco de abandono com motivo e sugestão, chance de falta por sessão, horários mais procurados e ocupação por dia. |
| 💰 | **Financeiro** | Receitas, despesas, cobranças em atraso, receita por cliente e por serviço e projeção com premissas claras. |
| 🤖 | **Assistente** | Responde perguntas sobre agenda, alunos e valores e prepara agendamentos. Nada é gravado sem confirmação. |
| 💬 | **Mensagens** | Lembretes por e-mail, WhatsApp com o texto pronto e alertas de risco, atrasos e sessões sem registro. |

## Telas

| Dashboard | Agenda |
|---|---|
| ![Dashboard](docs/telas/dashboard.jpg) | ![Agenda](docs/telas/agenda.jpg) |
| **Ficha do aluno** | **Evolução** |
| ![Ficha do aluno](docs/telas/alunos_1.jpg) | ![Evolução](docs/telas/evolucao.jpg) |
| **Inteligência: previsões** | **Financeiro** |
| ![Previsões](docs/telas/inteligencia_previsoes.jpg) | ![Financeiro](docs/telas/financeiro.jpg) |
| **Assistente** | **Mensagens** |
| ![Assistente](docs/telas/assistente_agenda.jpg) | ![Mensagens](docs/telas/mensagens.jpg) |

## Privacidade desde o início

- Cada profissional acessa apenas os próprios alunos, sessões e valores.
- Senhas guardadas somente como hash; o login expira em 14 dias.
- Exportação e exclusão dos dados de cada aluno ou da conta inteira.
- Quem não aceita mensagens não recebe lembretes nem avisos.
- Previsões estatísticas sempre mostram a base de dados usada. Nada de caixa-preta.

## Tecnologias

**Back-end:** Python · FastAPI · SQLite · API REST
**Front-end:** React · TypeScript · Vite · Tailwind CSS
**Qualidade:** testes automatizados com pytest

## Como rodar localmente

Requisitos: Python 3.10+ e Node.js 20+.

```bash
# API (na raiz do projeto)
pip install -r requirements.txt
uvicorn app.main:app --reload            # http://127.0.0.1:8000  ·  docs em /docs

# Interface (em outro terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                              # http://127.0.0.1:5173

# Dados de demonstração (opcional, com a API rodando)
python frontend/scripts/popular_demo.py  # login: demo@exemplo.com / demonstracao

# Testes
pytest
```

Configurações opcionais (e-mail, caminho do banco, cookie seguro) ficam em `.env.example`.
A documentação completa da API, das regras e da segurança está em [`docs/API.md`](docs/API.md),
e a da interface em [`frontend/README.md`](frontend/README.md).

## Próximos passos

- [ ] Publicar a plataforma na nuvem com HTTPS
- [ ] Área do aluno (PWA): cadastro por link do profissional, confirmação de presença e acompanhamento da evolução
- [ ] Agendamento pelo próprio aluno nos horários livres

---

Gostou do projeto? Fale comigo pelo [LinkedIn](https://www.linkedin.com/in/lucas-silva-de-abreu/).

© 2026 · Todos os direitos reservados.
