import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Lightbulb, TrendingUp, TriangleAlert } from "lucide-react";
import type { Insight, Nivel } from "../../types/modulos";
import { cx } from "../../utils/format";
import { Skeleton } from "../ui/Display";

const META = {
  oportunidade: { icone: Lightbulb, tom: "bg-navy-50 text-navy-700" },
  atencao: { icone: TriangleAlert, tom: "bg-amber-50 text-amber" },
  positivo: { icone: TrendingUp, tom: "bg-emerald-50 text-emerald-700" },
};

/** Conclusões automáticas, sempre com a base de dados que as sustenta. */
export function ListaInsights({ itens, vazio }: { itens: Insight[]; vazio: string }) {
  if (itens.length === 0) return <p className="py-2 text-[13.5px] text-muted">{vazio}</p>;
  return (
    <ul className={cx("grid gap-x-8 gap-y-5", itens.length > 1 && "md:grid-cols-2")}>
      {itens.map((i) => {
        const { icone: Icone, tom } = META[i.tipo];
        return (
          <li key={i.titulo} className="flex gap-3">
            <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg", tom)}>
              <Icone className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{i.titulo}</p>
              <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-2">{i.texto}</p>
              <p className="mt-1 text-xs text-muted">
                {i.base}
                {i.rota && (
                  <Link to={i.rota} className="ml-2 inline-flex items-center gap-1 font-medium text-navy hover:underline">
                    Ver <ArrowRight className="size-3" />
                  </Link>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Faixa de números em um só painel, para não multiplicar cards. */
export function FaixaNumeros({ itens, loading }: { itens: { rotulo: string; valor: ReactNode; nota?: ReactNode }[]; loading?: boolean }) {
  return (
    <dl
      className={cx(
        "grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line shadow-[var(--shadow-panel)]",
        itens.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-5",
      )}
    >
      {itens.map((i) => (
        <div key={i.rotulo} className="bg-surface px-5 py-4 max-lg:last:odd:col-span-2">
          <dt className="text-[13px] font-medium text-muted">{i.rotulo}</dt>
          {loading ? (
            <Skeleton className="mt-2.5 h-7 w-20" />
          ) : (
            <>
              <dd className="tnum mt-1.5 text-[24px] font-semibold leading-tight tracking-[-0.025em] text-ink">{i.valor}</dd>
              {i.nota && <dd className="mt-1 text-[12.5px] text-muted">{i.nota}</dd>}
            </>
          )}
        </div>
      ))}
    </dl>
  );
}

const NIVEIS: Record<Nivel, string> = {
  alto: "bg-rose-50 text-rose ring-rose-100",
  médio: "bg-amber-50 text-amber ring-amber-100",
  baixo: "bg-emerald-50 text-emerald-700 ring-emerald-100",
};

export function NivelBadge({ nivel, children }: { nivel: Nivel; children: ReactNode }) {
  return (
    <span className={cx("tnum inline-flex whitespace-nowrap rounded-[var(--radius-chip)] px-2 py-0.5 text-xs font-medium ring-1 ring-inset", NIVEIS[nivel])}>
      {children}
    </span>
  );
}
