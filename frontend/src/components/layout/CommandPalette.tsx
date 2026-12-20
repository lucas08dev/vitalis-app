import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { CalendarPlus, Search, UserPlus } from "lucide-react";
import { useAlunos } from "../../hooks/useApi";
import { useAcoes } from "../../contexts/AcoesContext";
import { cx } from "../../utils/format";
import { Avatar } from "../ui/Display";
import { NAV } from "./Sidebar";

interface Item {
  id: string;
  grupo: string;
  label: string;
  detalhe?: string;
  icone: ReactNode;
  run: () => void;
}

const normalizar = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Busca global (Ctrl+K): alunos, páginas e ações rápidas. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [ativo, setAtivo] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { data: alunos = [], isLoading } = useAlunos();
  const { agendar, editarAluno } = useAcoes();

  useEffect(() => {
    if (open) {
      setQ("");
      setAtivo(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const itens = useMemo<Item[]>(() => {
    const termo = normalizar(q.trim());
    const acoes: Item[] = [
      { id: "a-agendar", grupo: "Ações", label: "Novo agendamento", icone: <CalendarPlus className="size-4" />, run: () => agendar() },
      { id: "a-aluno", grupo: "Ações", label: "Cadastrar aluno ou paciente", icone: <UserPlus className="size-4" />, run: () => editarAluno() },
    ];
    const paginas: Item[] = NAV.map((n) => ({
      id: `p-${n.to}`,
      grupo: "Páginas",
      label: n.label,
      icone: <n.icon className="size-4" />,
      run: () => navigate(n.to),
    }));
    const pessoas: Item[] = alunos.map((a) => ({
      id: `al-${a.id}`,
      grupo: "Alunos e pacientes",
      label: a.nome,
      detalhe: [a.objetivo, a.ativo ? null : "inativo"].filter(Boolean).join(", "),
      icone: <Avatar nome={a.nome} id={a.id} size="sm" />,
      run: () => navigate(`/alunos/${a.id}`),
    }));
    const filtra = (lista: Item[]) =>
      termo ? lista.filter((i) => normalizar(`${i.label} ${i.detalhe ?? ""}`).includes(termo)) : lista;
    return [...filtra(pessoas).slice(0, termo ? 8 : 5), ...filtra(acoes), ...filtra(paginas)];
  }, [q, alunos, agendar, editarAluno, navigate]);

  useEffect(() => setAtivo(0), [q]);

  if (!open) return null;

  function executar(i: Item) {
    onClose();
    i.run();
  }

  let grupoAnterior = "";

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <div className="absolute inset-0 animate-fade-in bg-ink/25 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-label="Buscar"
        className="relative w-full max-w-xl animate-pop-in overflow-hidden rounded-[14px] border border-line bg-surface shadow-[var(--shadow-pop)]"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAtivo((a) => Math.min(a + 1, itens.length - 1));
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setAtivo((a) => Math.max(a - 1, 0));
          }
          if (e.key === "Enter" && itens[ativo]) executar(itens[ativo]);
        }}
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 text-faint" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar aluno, página ou ação"
            className="h-12 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
            aria-label="Buscar"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[11px] text-muted">Esc</kbd>
        </div>
        <ul className="max-h-[52vh] overflow-y-auto p-1.5" role="listbox">
          {isLoading && <li className="px-3 py-2 text-[13px] text-muted">Carregando alunos…</li>}
          {!isLoading && itens.length === 0 && (
            <li className="px-3 py-8 text-center text-[13px] text-muted">Nada encontrado para "{q}".</li>
          )}
          {itens.map((item, i) => {
            const cabecalho = item.grupo !== grupoAnterior ? item.grupo : null;
            grupoAnterior = item.grupo;
            return (
              <li key={item.id}>
                {cabecalho && <p className="px-3 pb-1 pt-2.5 text-xs font-medium text-faint">{cabecalho}</p>}
                <button
                  role="option"
                  aria-selected={i === ativo}
                  onMouseMove={() => setAtivo(i)}
                  onClick={() => executar(item)}
                  className={cx(
                    "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm",
                    i === ativo ? "bg-navy-50 text-navy" : "text-ink-2",
                  )}
                >
                  <span className="flex size-7 items-center justify-center text-muted">{item.icone}</span>
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.detalhe && <span className="truncate text-xs text-muted">{item.detalhe}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
