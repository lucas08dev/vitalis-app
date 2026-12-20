import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { ComparacaoFrequencia, sinal, situacaoMeta } from "../components/evolucao/Progresso";
import { PageHeader } from "../components/layout/PageHeader";
import { Button } from "../components/ui/Button";
import { ErrorState, Panel, Segmented, SkeletonRows } from "../components/ui/Display";
import { useProfissional } from "../contexts/ProfissionalContext";
import { useAluno, useEvolucoes } from "../hooks/useApi";
import { useProgresso } from "../hooks/useModulos";
import { mensagemErro } from "../services/http";
import { baixarCsv } from "../utils/arquivo";
import { PERIODOS_PROGRESSO, formatData, hojeISO, inicioPeriodo, type PeriodoProgresso } from "../utils/date";
import { formatMedida } from "../utils/format";

/** Relatório individual, pensado para impressão ou PDF. */
export default function RelatorioAluno() {
  const id = Number(useParams().id);
  const [periodo, setPeriodo] = useState<PeriodoProgresso>("tudo");
  const inicio = inicioPeriodo(periodo);
  const { profissional } = useProfissional();
  const alunoQ = useAluno(id);
  const progressoQ = useProgresso(id, { inicio });
  const evolucoesQ = useEvolucoes(Number.isFinite(id) ? id : null, { data_inicio: inicio });
  const erro = alunoQ.error ?? progressoQ.error ?? evolucoesQ.error;
  const aluno = alunoQ.data;
  const p = progressoQ.data;
  const evolucoes = evolucoesQ.data;

  function exportar() {
    if (!p || !aluno) return;
    baixarCsv(
      [
        ["data", "indicador", "valor", "unidade"],
        ...p.indicadores.flatMap((i) => i.pontos.map((x) => [x.data, i.nome, x.valor, i.unidade])),
      ],
      `vitalis-evolucao-${aluno.nome.toLowerCase().replace(/[^\p{L}\d]+/gu, "-")}-${hojeISO()}.csv`,
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Link to={`/evolucao?aluno=${id}`} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink print:hidden">
        <ArrowLeft className="size-4" /> Evolução
      </Link>
      <PageHeader
        title={aluno ? `Relatório de ${aluno.nome}` : "Relatório de evolução"}
        description={`${inicio ? `De ${formatData(inicio)} até hoje` : "Todo o histórico"}. Emitido em ${formatData(hojeISO())} por ${[profissional?.nome, profissional?.registro].filter(Boolean).join(", ")}.`}
      />
      <div className="-mt-2 mb-6 flex flex-wrap items-center gap-2 print:hidden">
        <Segmented label="Período" value={periodo} onChange={setPeriodo} options={PERIODOS_PROGRESSO} />
        <span className="flex-1" />
        <Button icon={<Download className="size-4" />} onClick={exportar} disabled={!p || p.indicadores.length === 0}>
          Baixar CSV
        </Button>
        <Button variant="primary" icon={<Printer className="size-4" />} onClick={() => window.print()} disabled={!p || !evolucoes}>
          Imprimir ou salvar PDF
        </Button>
      </div>

      {erro ? (
        <Panel>
          <ErrorState message={mensagemErro(erro)} onRetry={() => [alunoQ, progressoQ, evolucoesQ].forEach((q) => q.refetch())} />
        </Panel>
      ) : !p || !evolucoes || !aluno ? (
        <Panel>
          <SkeletonRows rows={6} />
        </Panel>
      ) : (
        <div className="space-y-5">
          <Panel title="Frequência">
            {aluno.objetivo && <p className="mb-1 text-[13px] text-muted">Objetivo: {aluno.objetivo}</p>}
            <ComparacaoFrequencia p={p} />
          </Panel>
          <Panel title="Indicadores">
            {p.indicadores.length === 0 ? (
              <p className="text-[13px] text-muted">Nenhuma medição no período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="tnum w-full text-left text-[13px]">
                  <thead className="text-muted">
                    <tr className="border-b border-line">
                      {["Indicador", "Início", "Anterior", "Atual", "Variação", "Situação"].map((c) => (
                        <th key={c} className="py-2 pr-4 font-medium last:pr-0">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {p.indicadores.map((i) => (
                      <tr key={i.chave} className="border-b border-line last:border-0">
                        <td className="py-2 pr-4 font-medium text-ink">{i.nome}</td>
                        <td className="whitespace-nowrap py-2 pr-4">{formatMedida(i.primeiro.valor, i.unidade)}</td>
                        <td className="whitespace-nowrap py-2 pr-4">{i.penultimo ? formatMedida(i.penultimo.valor, i.unidade) : "—"}</td>
                        <td className="whitespace-nowrap py-2 pr-4 font-semibold">{formatMedida(i.ultimo.valor, i.unidade)}</td>
                        <td className="whitespace-nowrap py-2 pr-4">{i.variacao == null ? "—" : sinal(i.variacao, i.unidade)}</td>
                        <td className="py-2">{i.situacao ?? "uma medição"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
          {p.metas.length > 0 && (
            <Panel title="Metas">
              <ul className="space-y-2 text-[13px]">
                {p.metas.map((m) => (
                  <li key={m.id}>
                    <span className="font-medium text-ink">{m.descricao}</span>
                    <span className="text-muted">
                      {" "}
                      — {situacaoMeta(m).toLowerCase()}
                      {m.progresso != null && `, ${m.progresso}%`}
                      {m.prazo && `, prazo ${formatData(m.prazo)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title="Registros de evolução">
            {evolucoes.length === 0 ? (
              <p className="text-[13px] text-muted">Nenhum registro no período.</p>
            ) : (
              <ul className="space-y-3 text-[13px]">
                {evolucoes.map((e) => (
                  <li key={e.id} className="break-inside-avoid">
                    <p className="font-medium text-ink">{formatData(e.data)}</p>
                    <p className="whitespace-pre-line text-ink-2">{e.descricao}</p>
                    {e.observacoes && <p className="whitespace-pre-line text-muted">{e.observacoes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
