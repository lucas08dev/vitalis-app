import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Bell, Bot, Menu } from "lucide-react";
import { Sidebar } from "../components/layout/Sidebar";
import { AssistentePainel } from "../components/assistente/AssistentePainel";
import { AlertasPainel } from "../components/layout/AlertasPainel";
import { CommandPalette } from "../components/layout/CommandPalette";
import { Logo } from "../components/layout/Logo";
import { IconButton } from "../components/ui/Button";
import { useAlertas } from "../hooks/useModulos";
import { cx } from "../utils/format";

const BuscaContext = createContext<() => void>(() => {});
export const useAbrirBusca = () => useContext(BuscaContext);
const AssistenteContext = createContext<() => void>(() => {});
export const useAlternarAssistente = () => useContext(AssistenteContext);

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("vitalis.sidebar") === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [busca, setBusca] = useState(false);
  const [painel, setPainel] = useState<"assistente" | "alertas" | null>(null);
  const fecharPainel = useCallback(() => setPainel(null), []);
  const alternar = useCallback((p: "assistente" | "alertas") => setPainel((a) => (a === p ? null : p)), []);
  const alternarAssistente = useCallback(() => alternar("assistente"), [alternar]);
  const alertas = useAlertas().data?.length ?? 0;
  const { pathname, key } = useLocation();

  useEffect(() => {
    // No celular o painel cobre a página: ao seguir um link, ele sai da frente
    if (window.innerWidth < 640) setPainel(null);
  }, [key]);

  useEffect(() => {
    localStorage.setItem("vitalis.sidebar", collapsed ? "1" : "0");
  }, [collapsed]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBusca((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <BuscaContext.Provider value={() => setBusca(true)}>
    <AssistenteContext.Provider value={alternarAssistente}>
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onAssistente={alternarAssistente}
        onAlertas={() => alternar("alertas")}
        alertas={alertas}
      />
      <div className={cx("min-h-screen transition-[padding] duration-200", "print:pl-0!", collapsed ? "lg:pl-[68px]" : "lg:pl-60")}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur lg:hidden print:hidden">
          <IconButton label="Abrir menu" onClick={() => setMobileOpen(true)}>
            <Menu className="size-5" />
          </IconButton>
          <Logo />
          <span className="flex-1" />
          <IconButton label="Assistente" onClick={alternarAssistente}>
            <Bot className="size-5" />
          </IconButton>
          <IconButton label={alertas ? `Alertas: ${alertas}` : "Alertas"} onClick={() => alternar("alertas")} className="relative">
            <Bell className="size-5" />
            {alertas > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-rose" aria-hidden />}
          </IconButton>
        </header>
        <main key={pathname} className="mx-auto w-full max-w-[1400px] animate-fade-in px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
      <CommandPalette open={busca} onClose={() => setBusca(false)} />
    <AssistentePainel open={painel === "assistente"} onClose={fecharPainel} />
    <AlertasPainel open={painel === "alertas"} onClose={fecharPainel} />
    </AssistenteContext.Provider>
    </BuscaContext.Provider>
  );
}
