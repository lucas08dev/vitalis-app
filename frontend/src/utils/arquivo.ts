/** Baixa um arquivo gerado no navegador. */
export function baixar(conteudo: Blob, nome: string) {
  const url = URL.createObjectURL(conteudo);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

/** CSV no formato que o Excel em português abre direto (BOM, ponto e vírgula, vírgula decimal). */
export function baixarCsv(linhas: (string | number | null)[][], nome: string) {
  const celula = (v: string | number | null) => {
    if (typeof v === "number") return String(v).replace(".", ",");
    // Um texto iniciado por = + - @ seria executado como fórmula pela planilha
    const t = (v ?? "").replace(/^[=+\-@]/, "'$&");
    return `"${t.replace(/"/g, '""')}"`;
  };
  const csv = "\uFEFF" + linhas.map((l) => l.map(celula).join(";")).join("\r\n");
  baixar(new Blob([csv], { type: "text/csv;charset=utf-8" }), nome);
}
