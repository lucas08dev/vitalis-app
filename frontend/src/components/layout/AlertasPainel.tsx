import { Link } from "react-router-dom";
import { BellOff, CalendarX2, CircleDollarSign, ClipboardCheck, TrendingDown, TriangleAlert, UserX } from "lucide-react";
import { useAlertas } from "../../hooks/useModulos";
import { mensagemErro } from "../../services/http";
import type { Alerta } from "../../types/modulos";
import { cx } from "../../utils/format";
import { EmptyState, ErrorState, SkeletonRows } from "../ui/Display";
import { PainelLateral } from "./PainelLateral";

const ICONES: Record<Alerta["tipo"], typeof TriangleAlert> = {
  conflito: TriangleAlert,
  risco: TrendingDown,
  falta: UserX,
  financeiro: CircleDollarSign,
  registro: ClipboardCheck,
  cancelamento: CalendarX2,
};

const TONS: Record<Alerta["gravidade"], string> = {
  alta: "bg-rose-50 text-rose",
  media: "bg-amber-50 text-amber",
  baixa: "bg-sunken text-muted",
};

export function AlertasPainel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data = [], isLoading, error, refetch } = useAlertas();
  return (
    <PainelLateral open={open} onClose={onClose} title="Alertas">
      {error ? (
        <ErrorState message={mensagemErro(error)} onRetry={() => refetch()} />
      ) : isLoading ? (
        <SkeletonRows rows={4} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<BellOff className="size-5" />}
          title="Nada pede atenção agora"
          description="Conflitos na agenda, riscos de abandono, atrasos e sessões sem registro aparecem aqui."
        />
      ) : (
        <ul className="-my-3 divide-y divide-line">
          {data.map((a) => {
            const Icone = ICONES[a.tipo];
            return (
              <li key={a.id}>
                <Link to={a.rota} onClick={onClose} className="group flex gap-3 py-3">
                  <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-lg", TONS[a.gravidade])}>
                    <Icone className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink group-hover:underline">{a.titulo}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{a.texto}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </PainelLateral>
  );
}
