import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { IconButton } from "../ui/Button";

/** Painel à direita que não bloqueia a tela, para ler e olhar os números juntos. */
export function PainelLateral({
  open,
  onClose,
  title,
  acao,
  children,
  rodape,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  acao?: ReactNode;
  children: ReactNode;
  rodape?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const anterior = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      // Um modal aberto por cima trata o próprio Esc
      if (e.key === "Escape" && !document.querySelector('[aria-modal="true"]')) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      anterior?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <aside
      aria-label={title}
      className="fixed inset-y-0 right-0 z-40 flex w-full animate-fade-in flex-col border-l border-line bg-surface shadow-[var(--shadow-pop)] sm:w-[400px]"
    >
      <header className="flex items-center gap-2 border-b border-line px-5 py-4">
        {acao}
        <h2 className="flex-1 text-base font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        <IconButton label="Fechar painel" size="sm" onClick={onClose}>
          <X className="size-4" />
        </IconButton>
      </header>
      <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
      {rodape}
    </aside>,
    document.body,
  );
}
