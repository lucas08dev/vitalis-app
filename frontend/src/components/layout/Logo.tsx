export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0F2747" />
      <path
        d="M7.5 17h4.2l2.6-6.2 3.1 11.2 2.5-5H24.5"
        fill="none"
        stroke="#34D399"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      {!collapsed && (
        <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink">
          Vitalis
        </span>
      )}
    </div>
  );
}
