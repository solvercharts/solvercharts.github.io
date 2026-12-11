import type { SolverResult } from "../solver/types";

export type DropChartUnit = "inches" | "MOA" | "MRAD";

export function renderDropChart(
  container: HTMLElement,
  result: SolverResult,
  unit: DropChartUnit = "inches",
): HTMLTableElement {
  container.querySelector("table[data-drop-chart]")?.remove();

  const table = document.createElement("table");
  table.dataset.dropChart = "";
  table.setAttribute("aria-label", `Drop chart in ${unit}`);

  const headings = [
    "Range (yd)",
    `Drop (${unit})`,
    "Windage (in)",
    "Velocity (fps)",
    "Energy (ft-lb)",
    "Time (s)",
  ];
  const head = table.createTHead().insertRow();
  for (const heading of headings) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = heading;
    head.append(cell);
  }

  const body = table.createTBody();
  for (const point of result.points) {
    const drop =
      unit === "MOA"
        ? point.dropMoA
        : unit === "MRAD"
          ? point.dropMRAD
          : point.dropInches;
    const values = [
      point.distanceYards,
      drop,
      point.windageInches,
      point.velocityFps,
      point.energyFootPounds,
      point.timeSeconds,
    ];
    const row = body.insertRow();
    for (const value of values) {
      const cell = row.insertCell();
      cell.textContent = value.toFixed(2);
    }
  }

  container.append(table);
  return table;
}