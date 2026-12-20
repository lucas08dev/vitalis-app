import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { cx } from "../../utils/format";
import { IconButton } from "./Button";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  hidden?: boolean;
}

/** Menu de ações (três pontos). Renderizado em portal para não ser cortado por tabelas. */
export function ActionMenu({ items, label = "Mais ações" }: { items: MenuItem[]; label?: string }) {
  const [aberto, setAberto] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const botaoRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const visiveis = items.filter((i) => !i.hidden);

  useLayoutEffect(() => {
    if (!aberto || !botaoRef.current) return;
    const r = botaoRef.current.getBoundingClientRect();
    const largura = 208;
    const altura = visiveis.length * 34 + 10;
    const top = r.bottom + altura + 8 > window.innerHeight ? r.top - altura - 4 : r.bottom + 4;
    setPos({ top: top + window.scrollY, left: Math.max(8, r.right - largura + window.scrollX) });
  }, [aberto, visiveis.length]);

  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !botaoRef.current?.contains(e.target as Node)) {
        setAberto(false);
      }
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    const rolar = () => setAberto(false);
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", tecla);
    window.addEventListener("scroll", rolar, true);
    requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>("button")?.focus());
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("scroll", rolar, true);
    };
  }, [aberto]);

  if (visiveis.length === 0) return null;

  return (
    <>
      <IconButton
        ref={botaoRef}
        label={label}
        size="sm"
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={(e) => {
          e.stopPropagation();
          setAberto((v) => !v);
        }}
      >
        <MoreHorizontal className="size-4" />
      </IconButton>
      {aberto &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: pos.top, left: pos.left }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              const botoes = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
              const i = botoes.indexOf(document.activeElement as HTMLButtonElement);
              const prox = e.key === "ArrowDown" ? (i + 1) % botoes.length : (i - 1 + botoes.length) % botoes.length;
              botoes[prox]?.focus();
            }}
            className="absolute z-50 w-52 animate-pop-in rounded-[10px] border border-line bg-surface p-1 shadow-[var(--shadow-pop)]"
          >
            {visiveis.map((item) => (
              <button
                key={item.label}
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setAberto(false);
                  item.onSelect();
                }}
                className={cx(
                  "flex h-[34px] w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] outline-none",
                  item.danger
                    ? "text-rose hover:bg-rose-50 focus:bg-rose-50"
                    : "text-ink-2 hover:bg-sunken hover:text-ink focus:bg-sunken",
                )}
              >
                <span className="flex size-4 items-center justify-center [&>svg]:size-4">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
