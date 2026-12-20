# Vitalis: API REST

API para controle de agenda e sessões de personal trainers, fisioterapeutas,
nutricionistas etc. Feita com **Python (FastAPI)**, **SQL (SQLite)** e **REST**.

> A interface web (Vitalis) fica na pasta [`frontend/`](../frontend/README.md).


## Primeiro acesso

Todos os dados exigem login. Abra a interface (ou use `POST /conta`) e crie sua conta.
**A primeira conta criada fica com os dados que já existiam no banco**, então crie a sua antes de
liberar o acesso a outras pessoas. Ao abrir um banco da versão sem login, a API faz uma cópia
(`agenda.db.backup-AAAAMMDD-HHMMSS`) e só depois atualiza as tabelas.

Esqueceu a senha? No computador da API: `python -m app.redefinir_senha voce@exemplo.com`.

## Funcionalidades

- **Contas**: cada profissional só vê os próprios alunos, sessões, valores e mensagens.
- **Inteligência**: ocupação, horários mais procurados, faltas, cancelamentos e desempenho por mês,
  com conclusões automáticas que sempre informam a base usada.
- **Previsões**: risco de abandono e chance de falta (detalhes abaixo).
- **Evolução**: registros, avaliações com indicadores personalizáveis, metas e comparação de períodos.
- **Financeiro**: receitas, despesas, atrasos, receita por cliente e por serviço, projeção com premissas.
- **Assistente**: `POST /assistente` responde perguntas sobre agenda, alunos e valores, e prepara
  agendamentos para a pessoa confirmar. Funciona por regras, mais o modelo de dúvidas abaixo. Não é
  uma IA generativa e nunca grava nada sozinho.
- **Mensagens**: lembretes, avisos de cancelamento, cobrança e retomada de contato.
- **Dúvidas de uso**: `GET /faq` lista as perguntas frequentes e `POST /faq/perguntar`
  responde dúvidas escritas livremente, com um modelo treinado no próprio projeto.
  Ele roda localmente (scikit-learn) e só escolhe entre as respostas de
  `app/faq/base.json`; não gera texto nem consulta os dados dos alunos.
  Para ensinar algo, edite `base.json` e reinicie a API (o `--reload` não observa
  arquivos `.json`). Para avaliar: `python -m app.faq.modelo`.
- **Alunos/pacientes**: cadastro, busca por nome, edição, inativação e exclusão.
- **Sessões**: agendamento com validação de expediente e de conflito de horário;
  status `agendada`, `realizada`, `cancelada` ou `falta`.
- **Horários livres**: lista os horários disponíveis de um dia para uma sessão
  de duração escolhida.
- **Expediente**: horário de atendimento configurável por dia da semana.

## Estrutura

```
app/
  schema.sql         # tabelas e índices (SQL puro)
  database.py        # conexão, criação e migração do banco
  auth.py            # senhas, sessão de login e limite de tentativas
  schemas.py         # validação de entrada e saída (Pydantic)
  assistente.py      # perguntas em linguagem natural sobre os dados
  mensagens.py       # textos, envio por e-mail e rotina automática
  redefinir_senha.py # troca de senha pelo terminal
  analises/          # cálculos: negocio, previsao, financeiro
  faq/               # modelo de dúvidas e suas respostas
  routers/           # endpoints de cada módulo
tests/               # testes automatizados
```

## Como rodar

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Abra **http://127.0.0.1:8000/docs** para testar todos os endpoints pelo navegador (Swagger).
O banco `agenda.db` é criado automaticamente na primeira execução
na pasta atual, ou no caminho definido em `AGENDA_DB`, no arquivo `.env`.

### Testes

```powershell
python -m pytest -q
```

## Endpoints

Todos exigem login, menos criar conta, entrar e sair. Parâmetros e formatos estão em `/docs`.

| Módulo | Rotas |
|---|---|
| Conta | `POST /conta`, `POST /conta/entrar`, `POST /conta/sair`, `GET/PUT /conta`, `PUT /conta/senha`, `GET /conta/dados`, `POST /conta/excluir` |
| Alunos | `GET/POST /alunos`, `GET/PUT/DELETE /alunos/{id}`, `GET /alunos/{id}/sessoes`, `GET /alunos/{id}/dados` |
| Sessões | `GET/POST /sessoes`, `GET/DELETE /sessoes/{id}`, `PATCH /sessoes/{id}/status`, `PUT /sessoes/{id}/horario` (reagendar) |
| Agenda | `GET/PUT /expediente`, `DELETE /expediente/{dia_semana}`, `GET /agenda/horarios-livres` |
| Evolução | `GET/POST /alunos/{id}/evolucoes`, `GET /alunos/{id}/evolucoes/resumo`, `GET /alunos/{id}/progresso`, `GET/POST /alunos/{id}/avaliacoes`, `DELETE /avaliacoes/{id}`, `GET/POST /indicadores`, `PUT /indicadores/{id}`, `POST /alunos/{id}/metas`, `PATCH/DELETE /metas/{id}` |
| Financeiro | `GET/POST /financeiro/lancamentos`, `PUT/DELETE /financeiro/lancamentos/{id}`, `PATCH /financeiro/lancamentos/{id}/pagamento`, `GET /financeiro/resumo` |
| Inteligência | `GET /inteligencia/negocio`, `GET /inteligencia/previsoes`, `GET /alertas`, `POST /assistente` |
| Mensagens | `GET/POST /mensagens`, `GET /mensagens/pendentes`, `GET /mensagens/rascunho` |
| Dúvidas | `GET /faq`, `POST /faq/perguntar` |

`dia_semana`: 0 = segunda … 6 = domingo. Expediente padrão: seg–sex 08:00–18:00, sáb 08:00–12:00.

## Exemplo de uso

```powershell
$api = "http://127.0.0.1:8000"
$json = @{ ContentType = "application/json; charset=utf-8" }

# Entrar e guardar o login em $s
$login = @{ email = "voce@exemplo.com"; senha = (Read-Host "Senha") } | ConvertTo-Json
Invoke-RestMethod -Method Post "$api/conta/entrar" @json -Body $login -SessionVariable s

# Cadastrar aluno e ver horários livres
Invoke-RestMethod -Method Post "$api/alunos" @json -WebSession $s -Body '{"nome":"Maria Silva"}'
Invoke-RestMethod "$api/agenda/horarios-livres?data=2030-01-07&duracao=60" -WebSession $s
```

## Como as previsões funcionam

São cálculos estatísticos simples sobre o seu histórico, não certezas.

| Análise | Base | Mínimo para aparecer |
|---|---|---|
| Risco de abandono | últimas 3 semanas contra as 8 anteriores, faltas, cancelamentos e tempo sem vir | 4 sessões realizadas em 3 semanas, antes das 3 últimas |
| Chance de falta | faltas do aluno, aproximadas da média geral, e o dia da semana | 20 sessões registradas no total e 5 do aluno |
| Projeção de receita | média dos últimos meses completos (até 6), com o pior e o melhor mês | 3 meses completos |

A chance de falta é testada em sessões passadas, e a tela informa se ela acertou mais do que usar só a média.

## Lembretes por e-mail e WhatsApp

1. Copie `.env.example` para `.env` e preencha as linhas `SMTP_`.
2. Reinicie a API. O `.env` é lido automaticamente.
3. Em Configurações, ligue os lembretes automáticos.

A rotina confere a agenda a cada 5 minutos, enquanto a API estiver no ar. No WhatsApp o envio é manual:
a conversa abre com o texto pronto. Envio automático exigiria a API oficial do WhatsApp Business, que é paga.

## Dados pessoais e LGPD

- Senhas são guardadas só como hash, e o login expira em 14 dias.
- Dá para baixar ou apagar os dados de cada aluno e da conta inteira.
- Quem não aceita mensagens não recebe lembretes nem avisos.
- **O banco não é criptografado.** Proteja o computador com senha e, se puder, com o BitLocker.
- **Mantenha o banco fora do OneDrive.** O caminho fica em `AGENDA_DB`, no `.env`. Pastas sincronizadas
  levam o banco e as cópias para a nuvem. Fora delas, faça você mesmo um backup do arquivo.
- As cópias `agenda.db.backup-*` também têm dados pessoais. Apague quando não precisar mais.
- Ao publicar na internet, use HTTPS e ligue `COOKIE_SEGURO=1`.

## Regras de negócio

- Uma sessão só pode ser agendada dentro do expediente do dia.
- Duas sessões ativas não podem se sobrepor (sessões canceladas liberam o horário).
- Para hoje, os horários livres que já passaram não aparecem.
- Reagendar muda a própria sessão; não cria outra.
- Excluir um aluno apaga sessões, evoluções, avaliações, metas e mensagens dele. Os lançamentos
  financeiros ficam, sem o vínculo.
- Só entra na receita o que foi pago. O mês atual é comparado com os mesmos dias do mês anterior.
