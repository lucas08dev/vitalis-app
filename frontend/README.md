# Vitalis: front-end

Interface web da plataforma de agenda e sessões (saúde e fitness), conectada à API FastAPI que está na pasta acima (`../app`).

React 19, TypeScript, Vite, Tailwind CSS 4, React Router, React Query, Axios, Recharts e Lucide.

## Como rodar

São dois terminais: um para a API e outro para o front-end.

**1. API** (na pasta do projeto, acima de `frontend`):

```powershell
uvicorn app.main:app --reload
```

**2. Front-end** (dentro de `frontend`):

```powershell
npm install
npm run dev
```

Abra http://localhost:5173. Na primeira vez, crie sua conta.

### Dados de demonstração (opcional)

Para apresentar o sistema com dados, rode a API com **outro banco** e popule-o pelo script, que usa apenas os endpoints REST:

```powershell
$env:AGENDA_DB="demo.db"; uvicorn app.main:app --reload
```
```powershell
python frontend/scripts/popular_demo.py
```

O e-mail e a senha da conta de demonstração estão no início desse script.

## Configuração

| Variável | Onde | Padrão | Para quê |
|---|---|---|---|
| `VITE_API_URL` | `.env` | `/api` | URL base usada pelo Axios |
| `API_PROXY_TARGET` | `.env` | `http://127.0.0.1:8000` | Para onde o Vite repassa `/api` |

A API não habilita CORS. Por isso, em desenvolvimento, o front chama `/api/...` e o próprio Vite repassa para a API (veja `vite.config.ts`). Em produção, sirva o front e a API pela mesma origem (por exemplo, com um proxy reverso) ou habilite CORS na API.

## Estrutura

```
src/
  services/   http.ts (Axios e erros), api.ts e modulos.ts (um método por endpoint)
  hooks/      useApi.ts e useModulos.ts (consultas e mutações com cache e invalidação)
  contexts/   toasts, confirmação, conta e login, modais globais
  components/ ui/ (botões, campos, modal, menu…), layout/, dashboard/, sessoes/, evolucao/, inteligencia/, assistente/, configuracoes/, charts/, forms/
  layouts/    AppLayout (menu, busca Ctrl+K, assistente e alertas)
  pages/      Entrar, Dashboard, Agenda, Alunos, AlunoPerfil, RelatorioAluno, Sessoes, Evolucao,
              Inteligencia, Financeiro, Mensagens, Relatorios, Configuracoes
  types/      tipos espelhando os modelos da API
  utils/      datas, formatação e cálculos de indicadores
```

A lista de endpoints está no [README da API](../README.md).

## Limitações

- **Um profissional por conta.** Não há clínicas com várias pessoas na mesma agenda.
- **Evoluções não podem ser editadas nem excluídas.** Avaliações podem ser excluídas.
- **Uma sessão encerrada fica como `realizada` ou `falta`.** Não existe um estado de "confirmada".
- **No WhatsApp o envio é manual**, então o histórico mostra "Aberta no WhatsApp", não "Enviada".
- **O PDF do relatório** é gerado pela impressão do navegador.
