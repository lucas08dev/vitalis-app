import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Evolucao } from "../../types/api";
import { formatData, formatDataCurta } from "../../utils/date";
import { ChartTooltip, EIXO, Legenda } from "../charts/ChartTooltip";

/** Peso (kg) e gordura (%) ao longo do tempo, em dois eixos. */
export function GraficoMedidas({ evolucoes, altura = 240 }: { evolucoes: Evolucao[]; altura?: number }) {
  const pontos = evolucoes
    .filter((e) => e.peso_kg != null || e.gordura_pct != null)
    .sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id)
    .map((e) => ({ data: e.data, peso: e.peso_kg, gordura: e.gordura_pct }));
  const temGordura = pontos.some((p) => p.gordura != null);
  const temPeso = pontos.some((p) => p.peso != null);

  return (
    <>
      <div style={{ height: altura }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={pontos} margin={{ top: 8, right: temGordura ? -12 : 8, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#EEF2F6" />
            <XAxis dataKey="data" {...EIXO} tickFormatter={(d) => formatDataCurta(d)} minTickGap={24} />
            {temPeso && <YAxis yAxisId="peso" {...EIXO} domain={["dataMin - 2", "dataMax + 2"]} tickFormatter={(v) => Math.round(v).toString()} />}
            {temGordura && (
              <YAxis yAxisId="gordura" orientation="right" {...EIXO} domain={["dataMin - 2", "dataMax + 2"]} tickFormatter={(v) => `${Math.round(v)}%`} />
            )}
            <Tooltip content={<ChartTooltip formatLabel={(l) => formatData(l)} />} />
            {temPeso && (
              <Line yAxisId="peso" type="monotone" dataKey="peso" name="Peso (kg)" stroke="#0F2747" strokeWidth={2} dot={{ r: 3, fill: "#0F2747" }} activeDot={{ r: 5 }} connectNulls />
            )}
            {temGordura && (
              <Line yAxisId="gordura" type="monotone" dataKey="gordura" name="Gordura (%)" stroke="#059669" strokeWidth={2} dot={{ r: 3, fill: "#059669" }} activeDot={{ r: 5 }} connectNulls />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <Legenda
        itens={[
          ...(temPeso ? [{ cor: "#0F2747", label: "Peso (kg)" }] : []),
          ...(temGordura ? [{ cor: "#059669", label: "Gordura corporal (%)" }] : []),
        ]}
      />
    </>
  );
}

export function contarMedicoes(evolucoes: Evolucao[]) {
  return evolucoes.filter((e) => e.peso_kg != null || e.gordura_pct != null).length;
}
