import type { SolverResult } from "../solver/types";
import type { DropChartUnit } from "./drop-chart";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const WIDTH = 720;
const HEIGHT = 420;
const PADDING = { top: 24, right: 24, bottom: 52, left: 64 };

function svgElement<K extends keyof SVGElementTagNameMap>(
  name: K,
): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NAMESPACE, name);
}

function addText(
  parent: SVGElement,
  text: string,
  x: number,
  y: number,
  anchor: "start" | "middle" | "end" = "middle",
): void {
  const label = svgElement("text");
  label.textContent = text;
  label.setAttribute("x", String(x));
  label.setAttribute("y", String(y));
  label.setAttribute("text-anchor", anchor);
  parent.append(label);
}

function niceExtent(values: number[]): [number, number] {
  let minimum = Math.min(0, ...values);
  let maximum = Math.max(0, ...values);
  if (minimum === maximum) {
    minimum -= 1;
    maximum += 1;
  }
  const span = maximum - minimum;
  minimum -= span * 0.08;
  maximum += span * 0.08;
  return [minimum, maximum];
}

export function renderDropGraph(
  container: HTMLElement,
  result: SolverResult,
  unit: DropChartUnit = "inches",
): SVGSVGElement {
  container.querySelector("svg[data-drop-graph]")?.remove();

  const values = result.points.map((point) =>
    unit === "MOA"
      ? point.dropMoA
      : unit === "MRAD"
        ? point.dropMRAD
        : point.dropInches,
  );
  const ranges = result.points.map((point) => point.distanceYards);
  const [minimumDrop, maximumDrop] = niceExtent(values);
  const minimumRange = Math.min(0, ...ranges);
  const maximumRange = Math.max(...ranges, minimumRange + 1);

  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const scaleX = (range: number) =>
    PADDING.left +
    ((range - minimumRange) / (maximumRange - minimumRange)) * plotWidth;
  const scaleY = (drop: number) =>
    PADDING.top +
    ((maximumDrop - drop) / (maximumDrop - minimumDrop)) * plotHeight;

  const svg = svgElement("svg");
  svg.dataset.dropGraph = "";
  svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Ballistic drop graph in ${unit}`);

  const axis = svgElement("g");
  axis.setAttribute("stroke", "currentColor");
  axis.setAttribute("fill", "none");

  const left = PADDING.left;
  const top = PADDING.top;
  const bottom = HEIGHT - PADDING.bottom;
  const right = WIDTH - PADDING.right;
  const border = svgElement("rect");
  border.setAttribute("x", String(left));
  border.setAttribute("y", String(top));
  border.setAttribute("width", String(right - left));
  border.setAttribute("height", String(bottom - top));
  border.setAttribute("stroke-width", "1");
  axis.append(border);

  if (minimumDrop <= 0 && maximumDrop >= 0) {
    const zeroLine = svgElement("line");
    zeroLine.setAttribute("x1", String(left));
    zeroLine.setAttribute("x2", String(right));
    zeroLine.setAttribute("y1", String(scaleY(0)));
    zeroLine.setAttribute("y2", String(scaleY(0)));
    zeroLine.setAttribute("stroke-dasharray", "6 4");
    zeroLine.setAttribute("stroke-width", "1");
    axis.append(zeroLine);
  }

  svg.append(axis);

  const xTicks = 6;
  for (let index = 0; index <= xTicks; index += 1) {
    const fraction = index / xTicks;
    const range = minimumRange + fraction * (maximumRange - minimumRange);
    const x = scaleX(range);
    addText(svg, range.toFixed(0), x, bottom + 28);
  }
  addText(svg, "Range (yards)", (left + right) / 2, HEIGHT - 8);

  const yTicks = 5;
  for (let index = 0; index <= yTicks; index += 1) {
    const fraction = index / yTicks;
    const drop = maximumDrop - fraction * (maximumDrop - minimumDrop);
    const y = scaleY(drop);
    addText(svg, drop.toFixed(2), left - 10, y + 4, "end");
  }
  addText(svg, `Drop (${unit})`, 14, (top + bottom) / 2);

  const points = result.points
    .map((point, index) => `${scaleX(point.distanceYards)},${scaleY(values[index])}`)
    .join(" ");
  const polyline = svgElement("polyline");
  polyline.setAttribute("points", points);
  polyline.setAttribute("fill", "none");
  polyline.setAttribute("stroke", "currentColor");
  polyline.setAttribute("stroke-width", "3");
  svg.append(polyline);

  for (let index = 0; index < result.points.length; index += 1) {
    const point = svgElement("circle");
    point.setAttribute("cx", String(scaleX(result.points[index].distanceYards)));
    point.setAttribute("cy", String(scaleY(values[index])));
    point.setAttribute("r", "3");
    point.setAttribute("fill", "currentColor");
    svg.append(point);
  }

  container.append(svg);
  return svg;
}