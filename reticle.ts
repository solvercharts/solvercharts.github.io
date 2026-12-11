export type ReticleUnit = "MOA" | "MRAD";

export interface ReticleOptions {
  verticalHashCount: number;
  horizontalHashCount: number;
  spacingPerHash: number;
  unit: ReticleUnit;
}

export interface ReticleMark {
  offset: number;
  label: string;
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const SIZE = 520;
const CENTER = SIZE / 2;
const EXTENT = 205;
const MAX_HASH_COUNT = 8;

export function getReticleHashStep(
  verticalHashCount: number,
  horizontalHashCount: number,
): number {
  for (const count of [verticalHashCount, horizontalHashCount]) {
    if (!Number.isInteger(count) || count < 0 || count > MAX_HASH_COUNT) {
      throw new RangeError(`Hash counts must be integers from 0 to ${MAX_HASH_COUNT}.`);
    }
  }
  return EXTENT / Math.max(1, verticalHashCount, horizontalHashCount);
}

function svgElement<K extends keyof SVGElementTagNameMap>(
  name: K,
): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG_NAMESPACE, name);
}

function makeLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  className: string,
): SVGLineElement {
  const line = svgElement("line");
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
  line.setAttribute("class", className);
  line.setAttribute("stroke", "currentColor");
  line.setAttribute("stroke-width", className === "reticle-axis" ? "2" : "1.5");
  return line;
}

function validateOptions(options: ReticleOptions): void {
  for (const [label, count] of [
    ["Vertical hash count", options.verticalHashCount],
    ["Horizontal hash count", options.horizontalHashCount],
  ] as const) {
    if (!Number.isInteger(count) || count < 0 || count > MAX_HASH_COUNT) {
      throw new RangeError(
        `${label} must be an integer from 0 to ${MAX_HASH_COUNT}.`,
      );
    }
  }
  if (!Number.isFinite(options.spacingPerHash) || options.spacingPerHash <= 0) {
    throw new RangeError("Spacing per hash must be a positive finite number.");
  }
  if (options.unit !== "MOA" && options.unit !== "MRAD") {
    throw new TypeError("Reticle unit must be MOA or MRAD.");
  }
}

export function getReticleMarks(
  count: number,
  spacingPerHash: number,
  unit: ReticleUnit,
): ReticleMark[] {
  if (!Number.isInteger(count) || count < 0 || count > MAX_HASH_COUNT) {
    throw new RangeError(`Hash count must be an integer from 0 to ${MAX_HASH_COUNT}.`);
  }
  if (!Number.isFinite(spacingPerHash) || spacingPerHash <= 0) {
    throw new RangeError("Spacing per hash must be a positive finite number.");
  }

  return Array.from({ length: count * 2 }, (_, index) => {
    const sideOffset = index < count ? index - count : index - count + 1;
    const value = Math.abs(sideOffset) * spacingPerHash;
    return {
      offset: sideOffset,
      label: `${value.toFixed(2)} ${unit}`,
    };
  });
}

export function renderReticle(
  container: HTMLElement,
  options: ReticleOptions,
): SVGSVGElement {
  validateOptions(options);
  container.querySelector("svg[data-reticle]")?.remove();

  const svg = svgElement("svg");
  svg.dataset.reticle = "";
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    `Generic reticle with ${options.verticalHashCount} vertical and ${options.horizontalHashCount} horizontal hashes per side, spaced ${options.spacingPerHash} ${options.unit} apart`,
  );

  const title = svgElement("title");
  title.textContent = "Generic angular reticle mockup";
  svg.append(title);
  const description = svgElement("desc");
  description.textContent =
    "A symmetric crosshair with user-configured hash marks and angular spacing labels. It does not show a predicted impact point or range.";
  svg.append(description);

  const circle = svgElement("circle");
  circle.setAttribute("cx", String(CENTER));
  circle.setAttribute("cy", String(CENTER));
  circle.setAttribute("r", String(EXTENT));
  circle.setAttribute("class", "reticle-boundary");
  circle.setAttribute("fill", "none");
  circle.setAttribute("stroke", "currentColor");
  circle.setAttribute("stroke-width", "1");
  svg.append(circle);

  const centerGap = 11;
  const axisClass = "reticle-axis";
  svg.append(
    makeLine(CENTER, CENTER - EXTENT, CENTER, CENTER - centerGap, axisClass),
    makeLine(CENTER, CENTER + centerGap, CENTER, CENTER + EXTENT, axisClass),
    makeLine(CENTER - EXTENT, CENTER, CENTER - centerGap, CENTER, axisClass),
    makeLine(CENTER + centerGap, CENTER, CENTER + EXTENT, CENTER, axisClass),
  );

  const hashStep = getReticleHashStep(
    options.verticalHashCount,
    options.horizontalHashCount,
  );
  for (let index = 1; index <= options.verticalHashCount; index += 1) {
    const offset = index * hashStep;
    const angularValue = (index * options.spacingPerHash).toFixed(2);
    for (const direction of [-1, 1] as const) {
      const y = CENTER + direction * offset;
      svg.append(makeLine(CENTER - 9, y, CENTER + 9, y, "reticle-hash"));
      const label = svgElement("text");
      label.setAttribute("x", String(CENTER + 15));
      label.setAttribute("y", String(y + 4));
      label.setAttribute("class", "reticle-label");
      label.setAttribute("fill", "currentColor");
      label.setAttribute("font-size", "10");
      label.textContent = `${angularValue} ${options.unit} ${direction < 0 ? "up" : "down"}`;
      svg.append(label);
    }
  }

  for (let index = 1; index <= options.horizontalHashCount; index += 1) {
    const offset = index * hashStep;
    const angularValue = (index * options.spacingPerHash).toFixed(2);
    for (const direction of [-1, 1] as const) {
      const x = CENTER + direction * offset;
      svg.append(makeLine(x, CENTER - 9, x, CENTER + 9, "reticle-hash"));
      const label = svgElement("text");
      label.setAttribute("x", String(x));
      label.setAttribute("y", String(CENTER + (direction < 0 ? 25 : -15)));
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("class", "reticle-label");
      label.setAttribute("fill", "currentColor");
      label.setAttribute("font-size", "10");
      label.textContent = `${angularValue} ${options.unit} ${direction < 0 ? "left" : "right"}`;
      svg.append(label);
    }
  }

  const centerMark = svgElement("circle");
  centerMark.setAttribute("cx", String(CENTER));
  centerMark.setAttribute("cy", String(CENTER));
  centerMark.setAttribute("r", "2");
  centerMark.setAttribute("class", "reticle-center");
  centerMark.setAttribute("fill", "currentColor");
  svg.append(centerMark);

  container.append(svg);
  return svg;
}