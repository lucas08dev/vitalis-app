import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cx } from "../../utils/format";
import { Skeleton } from "../ui/Display";

export function KpiCard({
  label,
  value,
  icon,
  delta,
  deltaLabel,
  invert,
  chart,
  footer,
  loading,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  delta?: number | null; // variação numérica (positivo = subiu)
  deltaLabel?: string;
  invert?: boolean; // quando "subir" é ruim
  chart?: ReactNode;
  footer?: ReactNode;
  loading?: boolean;
}) {
  const positivo = delta != null && (invert ? delta < 0 : delta > 0);
  const negativo = delta != null && (invert ? delta > 0 : delta < 0);
  return (
    <div className="flex flex-col rounded-[var(--radius-panel)] border border-line bg-surface p-5 shadow-[var(--shadow-panel)]">
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 items-center justify-center rounded-lg border border-line text-navy-500 [&>svg]:size-4">
          {icon}
        </span>
        <span className="text-[13px] font-medium text-muted">{label}</span>
      </div>
      {loading ? (
        <div className="mt-5 space-y-2">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-4 w-32" />
        </div>
      ) : (
        <>
          <div className="mt-4 flex items-end justify-between gap-3">
            <span className="tnum text-[32px] font-semibold leading-none tracking-[-0.03em] text-ink">{value}</span>
            {chart}
          </div>
          <div className="mt-3 flex min-h-5 items-center gap-1.5 text-[12.5px]">
            {delta != null && (
              <span
                className={cx(
                  "inline-flex items-center gap-0.5 rounded px-1 font-medium",
                  positivo && "bg-emerald-50 text-emerald-700",
                  negativo && "bg-rose-50 text-rose",
                  !positivo && !negativo && "bg-sunken text-muted",
                )}
              >
                {delta > 0 ? (
                  <ArrowUpRight className="size-3.5" />
                ) : delta < 0 ? (
                  <ArrowDownRight className="size-3.5" />
                ) : (
                  <Minus className="size-3.5" />
                )}
                {deltaLabel}
              </span>
            )}
            {footer && <span className="truncate text-muted">{footer}</span>}
          </div>
        </>
      )}
    </div>
  );
}
