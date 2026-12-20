// Componentes de exibição: painel, avatar, badges, skeleton, estados vazios e de erro.
import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import type { StatusSessao } from "../../types/api";
import { STATUS_META, cx, iniciais, tomAvatar } from "../../utils/format";
import { Button } from "./Button";

export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cx(
        "rounded-[var(--radius-panel)] border border-line bg-surface shadow-[var(--shadow-panel)]",
        className,
      )}
    >
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 px-5 pt-4">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
        </header>
      )}
      {/* bodyClassName substitui o padding padrão (evita classes p-* concorrentes) */}
      <div className={bodyClassName ?? cx("p-5", title ? "pt-4" : null)}>{children}</div>
    </section>
  );
}

export function Avatar({ nome, id, size = "md" }: { nome: string; id: number; size?: "sm" | "md" | "lg" | "xl" }) {
  const tamanho = {
    sm: "size-7 text-[11px]",
    md: "size-9 text-xs",
    lg: "size-11 text-sm",
    xl: "size-16 text-lg",
  }[size];
  return (
    <span
      aria-hidden
      className={cx(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-tight",
        tamanho,
        tomAvatar(id),
      )}
    >
      {iniciais(nome)}
    </span>
  );
}

export function StatusBadge({ status }: { status: StatusSessao }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-chip)] px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        meta.badge,
      )}
    >
      <span className={cx("size-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "positive" | "navy" }) {
  const tons = {
    neutral: "bg-sunken text-ink-2 ring-line",
    positive: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    navy: "bg-navy-50 text-navy-700 ring-navy-100",
  };
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-[var(--radius-chip)] px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        tons[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton rounded-md", className)} />;
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx("flex flex-col items-center text-center", compact ? "py-6" : "py-12")}>
      <div className="mb-3 flex size-11 items-center justify-center rounded-full border border-line bg-canvas text-muted">
        {icon}
      </div>
      <p className="text-sm font-medium text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-rose-50 text-rose">
        <AlertTriangle className="size-5" />
      </div>
      <p className="text-sm font-medium text-ink">Não foi possível carregar os dados</p>
      <p className="mt-1 max-w-md text-[13px] text-muted">{message}</p>
      {onRetry && (
        <Button size="sm" className="mt-4" onClick={onRetry} icon={<RotateCw className="size-3.5" />}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[var(--radius-control)] bg-sunken p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "h-7 rounded-[6px] px-3 text-[13px] font-medium transition-all duration-150",
            value === o.value ? "bg-surface text-ink shadow-[var(--shadow-panel)]" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
