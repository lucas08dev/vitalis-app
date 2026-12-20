import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cx } from "../utils/format";

type Tone = "success" | "error" | "info";
interface Toast {
  id: number;
  tone: Tone;
  title: string;
  description?: string;
}

interface ToastApi {
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

let proximoId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remover = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (tone: Tone, title: string, description?: string) => {
      const id = proximoId++;
      setToasts((t) => [...t.slice(-3), { id, tone, title, description }]);
      setTimeout(() => remover(id), tone === "error" ? 6500 : 3800);
    },
    [remover],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (t, d) => push("success", t, d),
      error: (t, d) => push("error", t, d),
      info: (t, d) => push("info", t, d),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role={t.tone === "error" ? "alert" : "status"}
              className="pointer-events-auto flex animate-slide-in items-start gap-3 rounded-[10px] border border-line bg-surface p-3.5 shadow-[var(--shadow-pop)]"
            >
              {t.tone === "success" && <CheckCircle2 className="mt-px size-[18px] shrink-0 text-emerald" />}
              {t.tone === "error" && <AlertCircle className="mt-px size-[18px] shrink-0 text-rose" />}
              {t.tone === "info" && <Info className="mt-px size-[18px] shrink-0 text-navy-500" />}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-ink">{t.title}</p>
                {t.description && (
                  <p className={cx("mt-0.5 text-[13px]", t.tone === "error" ? "text-ink-2" : "text-muted")}>
                    {t.description}
                  </p>
                )}
              </div>
              <button
                onClick={() => remover(t.id)}
                aria-label="Fechar aviso"
                className="-m-1 rounded p-1 text-faint hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast precisa estar dentro de ToastProvider");
  return ctx;
}
