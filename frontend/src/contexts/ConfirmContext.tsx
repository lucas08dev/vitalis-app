import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "../components/ui/Button";
import { Modal } from "../components/ui/Modal";

interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/** Diálogo de confirmação baseado em Promise: `if (await confirm({...})) { ... }` */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<(v: boolean) => void>(() => {});

  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const responder = useCallback((v: boolean) => {
    resolver.current(v);
    setOpts(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!opts}
        onClose={() => responder(false)}
        title={opts?.title ?? ""}
        size="sm"
        footer={
          <>
            <Button onClick={() => responder(false)}>Voltar</Button>
            <Button
              data-autofocus
              variant={opts?.danger ? "danger" : "primary"}
              onClick={() => responder(true)}
            >
              {opts?.confirmLabel}
            </Button>
          </>
        }
      >
        <div className="flex gap-3">
          {opts?.danger && (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose">
              <AlertTriangle className="size-[18px]" />
            </div>
          )}
          <p className="text-sm leading-relaxed text-ink-2">{opts?.description}</p>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm precisa estar dentro de ConfirmProvider");
  return ctx;
}
