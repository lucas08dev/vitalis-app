import { NavLink } from "react-router-dom";
import {
  BarChart3,
  Bell,
  Bot,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { CATEGORIAS, useProfissional } from "../../contexts/ProfissionalContext";
import { useConfirm } from "../../contexts/ConfirmContext";
import { useToast } from "../../contexts/ToastContext";
import { mensagemErro } from "../../services/http";
import { cx, iniciais } from "../../utils/format";
import { IconButton } from "../ui/Button";
import { Logo } from "./Logo";

export const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/alunos", label: "Alunos e pacientes", icon: Users },
  { to: "/sessoes", label: "Sessões", icon: ClipboardList },
  { to: "/evolucao", label: "Evolução", icon: TrendingUp },
  { to: "/inteligencia", label: "Inteligência", icon: Sparkles },
  { to: "/financeiro", label: "Financeiro", icon: CircleDollarSign },
  { to: "/mensagens", label: "Mensagens", icon: MessageSquareText },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
];

export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  onCloseMobile,
  onAssistente,
  onAlertas,
  alertas,
}: {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onAssistente: () => void;
  onAlertas: () => void;
  alertas: number;
}) {
  const { profissional, sair } = useProfissional();
  const confirm = useConfirm();
  const toast = useToast();
  const atalhos = [
    { label: "Assistente", icon: Bot, onClick: onAssistente, total: 0 },
    { label: "Alertas", icon: Bell, onClick: onAlertas, total: alertas },
  ];

  async function handleSair() {
    const ok = await confirm({
      title: "Sair do Vitalis?",
      description:
        "Você precisará do e-mail e da senha para entrar de novo. Seus dados continuam salvos.",
      confirmLabel: "Sair",
    });
    if (!ok) return;
    try {
      await sair();
    } catch (e) {
      toast.error("Não foi possível sair", mensagemErro(e));
    }
  }

  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 animate-fade-in bg-ink/30 lg:hidden" onClick={onCloseMobile} aria-hidden />
      )}
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-40 flex flex-col print:hidden border-r border-line bg-surface transition-[width,transform] duration-200 ease-out",
          collapsed ? "lg:w-[68px]" : "lg:w-60",
          "w-64",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className={cx("flex h-16 items-center", collapsed ? "lg:justify-center lg:px-0" : "", "justify-between px-4")}>
          <span className="hidden lg:block">
            <Logo collapsed={collapsed} />
          </span>
          <span className="lg:hidden">
            <Logo />
          </span>
          <IconButton label="Fechar menu" size="sm" onClick={onCloseMobile} className="lg:hidden">
            <X className="size-4" />
          </IconButton>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Navegação principal">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onCloseMobile}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                cx(
                  "group relative flex h-9 items-center gap-3 rounded-[var(--radius-control)] px-2.5 text-[13.5px] font-medium transition-colors",
                  collapsed && "lg:justify-center lg:px-0",
                  isActive ? "bg-navy-50 text-navy" : "text-muted hover:bg-sunken hover:text-ink",
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-navy" aria-hidden />
                  )}
                  <Icon className={cx("size-[18px] shrink-0", isActive ? "text-navy" : "text-faint group-hover:text-ink-2")} />
                  <span className={cx(collapsed && "lg:hidden")}>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          {atalhos.map(({ label, icon: Icon, onClick, total }) => (
            <button
              key={label}
              onClick={() => {
                onCloseMobile();
                onClick();
              }}
              title={collapsed ? label : undefined}
              aria-label={total ? `${label}: ${total}` : label}
              className={cx(
                "relative flex h-9 w-full items-center gap-3 rounded-[var(--radius-control)] px-2.5 text-[13.5px] font-medium text-muted transition-colors hover:bg-sunken hover:text-ink",
                collapsed && "lg:justify-center lg:px-0",
              )}
            >
              <Icon className="size-[18px] shrink-0 text-faint" />
              <span className={cx("flex-1 text-left", collapsed && "lg:hidden")}>{label}</span>
              {total > 0 && (
                <span
                  className={cx(
                    "tnum flex h-5 min-w-5 items-center justify-center rounded-full bg-rose px-1.5 text-[11px] font-semibold text-white",
                    collapsed && "lg:absolute lg:right-1 lg:top-0 lg:h-4 lg:min-w-4 lg:px-1 lg:text-[10px]",
                  )}
                >
                  {total}
                </span>
              )}
            </button>
          ))}
          <button
            onClick={onToggle}
            className={cx(
              "mb-2 hidden h-8 w-full items-center gap-3 rounded-md px-2.5 text-[13px] text-muted hover:bg-sunken hover:text-ink lg:flex",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
            title={collapsed ? "Expandir menu" : "Recolher menu"}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && "Recolher menu"}
          </button>
          <div className={cx("flex items-center gap-2.5 rounded-[10px] p-1.5", collapsed && "lg:flex-col lg:gap-2")}>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white">
              {iniciais(profissional?.nome ?? "?")}
            </span>
            <div className={cx("min-w-0 flex-1", collapsed && "lg:hidden")}>
              <p className="truncate text-[13px] font-semibold text-ink">{profissional?.nome}</p>
              <p className="truncate text-xs text-muted">
                {profissional && [CATEGORIAS[profissional.categoria], profissional.registro].filter(Boolean).join(", ")}
              </p>
            </div>
            <IconButton label="Sair" size="sm" onClick={handleSair}>
              <LogOut className="size-4" />
            </IconButton>
          </div>
        </div>
      </aside>
    </>
  );
}
