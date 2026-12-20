// Tooltip único usado em todos os gráficos Recharts.
interface Item {
  name?: string | number;
  value?: number | string | (number | string)[];
  color?: string;
  payload?: { fill?: string };
}

export function ChartTooltip({
  active,
  payload,
  label,
  unidade = "",
  formatLabel,
  formatValor,
}: {
  active?: boolean;
  payload?: Item[];
  label?: string | number;
  unidade?: string;
  formatLabel?: (l: string) => string;
  formatValor?: (v: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-[12px] shadow-[var(--shadow-pop)]">
      {label !== undefined && label !== "" && (
        <p className="mb-1 font-medium text-ink">{formatLabel ? formatLabel(String(label)) : label}</p>
      )}
      <ul className="space-y-0.5">
        {payload.map((p, i) => (
          <li key={i} className="flex items-center gap-2 text-ink-2">
            <span className="size-2 rounded-sm" style={{ background: p.color ?? p.payload?.fill }} />
            <span className="capitalize">{p.name}</span>
            <span className="tnum ml-auto pl-3 font-medium text-ink">
              {formatValor ? formatValor(Number(p.value)) : typeof p.value === "number" ? p.value.toLocaleString("pt-BR") : String(p.value)}
              {unidade}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const CORES_GRAFICO = ["#0F2747", "#059669", "#3B5B8C", "#7C93B8", "#34D399", "#CBD5E1"];
export const EIXO = { stroke: "#94A3B8", fontSize: 12, tickLine: false, axisLine: false } as const;

export function Legenda({ itens }: { itens: { cor: string; label: string }[] }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted">
      {itens.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: i.cor }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}
