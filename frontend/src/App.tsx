import { lazy, Suspense } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { Compass } from "lucide-react";
import { AppLayout } from "./layouts/AppLayout";
import { AcoesProvider } from "./contexts/AcoesContext";
import { useProfissional } from "./contexts/ProfissionalContext";
import { mensagemErro } from "./services/http";
import { Entrar } from "./pages/Entrar";
import { EmptyState, ErrorState, Skeleton } from "./components/ui/Display";
import { Button } from "./components/ui/Button";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Agenda = lazy(() => import("./pages/Agenda"));
const Alunos = lazy(() => import("./pages/Alunos"));
const AlunoPerfil = lazy(() => import("./pages/AlunoPerfil"));
const Sessoes = lazy(() => import("./pages/Sessoes"));
const Evolucao = lazy(() => import("./pages/Evolucao"));
const Relatorios = lazy(() => import("./pages/Relatorios"));
const RelatorioAluno = lazy(() => import("./pages/RelatorioAluno"));
const Inteligencia = lazy(() => import("./pages/Inteligencia"));
const Financeiro = lazy(() => import("./pages/Financeiro"));
const Mensagens = lazy(() => import("./pages/Mensagens"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));

function CarregandoPagina() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-[12px]" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-[12px]" />
    </div>
  );
}

function NaoEncontrada() {
  return (
    <EmptyState
      icon={<Compass className="size-5" />}
      title="Página não encontrada"
      description="O endereço digitado não existe no Vitalis."
      action={
        <Link to="/">
          <Button variant="primary">Ir para o dashboard</Button>
        </Link>
      }
    />
  );
}

export function App() {
  const { profissional, erro, tentarDeNovo } = useProfissional();
  if (erro)
    return (
      <div className="flex min-h-screen items-center justify-center px-6">
        <ErrorState message={mensagemErro(erro)} onRetry={tentarDeNovo} />
      </div>
    );
  if (profissional === undefined) return <div className="min-h-screen" aria-busy="true" aria-label="Carregando" />;
  if (!profissional) return <Entrar />;

  return (
    <AcoesProvider>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Suspense fallback={<CarregandoPagina />}><Dashboard /></Suspense>} />
          <Route path="agenda" element={<Suspense fallback={<CarregandoPagina />}><Agenda /></Suspense>} />
          <Route path="alunos" element={<Suspense fallback={<CarregandoPagina />}><Alunos /></Suspense>} />
          <Route path="alunos/:id" element={<Suspense fallback={<CarregandoPagina />}><AlunoPerfil /></Suspense>} />
          <Route path="sessoes" element={<Suspense fallback={<CarregandoPagina />}><Sessoes /></Suspense>} />
          <Route path="evolucao" element={<Suspense fallback={<CarregandoPagina />}><Evolucao /></Suspense>} />
          <Route path="relatorios" element={<Suspense fallback={<CarregandoPagina />}><Relatorios /></Suspense>} />
          <Route path="inteligencia" element={<Suspense fallback={<CarregandoPagina />}><Inteligencia /></Suspense>} />
          <Route path="financeiro" element={<Suspense fallback={<CarregandoPagina />}><Financeiro /></Suspense>} />
          <Route path="mensagens" element={<Suspense fallback={<CarregandoPagina />}><Mensagens /></Suspense>} />
          <Route path="alunos/:id/relatorio" element={<Suspense fallback={<CarregandoPagina />}><RelatorioAluno /></Suspense>} />
          <Route path="configuracoes" element={<Suspense fallback={<CarregandoPagina />}><Configuracoes /></Suspense>} />
          <Route path="*" element={<NaoEncontrada />} />
        </Route>
      </Routes>
    </AcoesProvider>
  );
}
