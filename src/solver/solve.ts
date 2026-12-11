import type {
  DragModel,
  SolutionPoint,
  SolverInput,
  SolverResult,
} from "./types";

const GRAVITY_FPS2 = 32.174;
const FEET_PER_YARD = 3;
const INCHES_PER_FOOT = 12;
const MOA_PER_RADIAN = (180 * 60) / Math.PI;
const MRAD_PER_RADIAN = 1000;
const G1_DRAG_SCALE = 0.0002656;
const STANDARD_AIR_DENSITY_KG_M3 = 1.225;
const TIME_STEP_SECONDS = 0.002;

const G1_DRAG_COEFFICIENTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.2629],
  [0.5, 0.2558],
  [0.7, 0.2487],
  [0.8, 0.253],
  [0.9, 0.279],
  [0.95, 0.317],
  [1, 0.401],
  [1.05, 0.482],
  [1.1, 0.55],
  [1.2, 0.62],
  [1.4, 0.6],
  [1.6, 0.53],
  [2, 0.45],
  [2.5, 0.37],
  [3, 0.32],
  [4, 0.26],
  [5, 0.22],
  [10, 0.15],
];

const G7_DRAG_COEFFICIENTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0.1198],
  [0.5, 0.1197],
  [0.7, 0.1196],
  [0.8, 0.1202],
  [0.9, 0.1299],
  [0.95, 0.1562],
  [1, 0.2927],
  [1.05, 0.4039],
  [1.1, 0.4579],
  [1.2, 0.4661],
  [1.4, 0.4034],
  [1.6, 0.355],
  [2, 0.293],
  [2.5, 0.239],
  [3, 0.202],
  [4, 0.157],
  [5, 0.133],
  [10, 0.09],
];

interface State {
  xFeet: number;
  yFeet: number;
  zFeet: number;
  velocityXFeetPerSecond: number;
  velocityYFeetPerSecond: number;
  velocityZFeetPerSecond: number;
  timeSeconds: number;
}

interface Derivative {
  x: number;
  y: number;
  z: number;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
}

function assertFinitePositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a finite number greater than zero.`);
  }
}

function validateInput(input: SolverInput): void {
  const { bullet, rifle, environment, limits } = input;

  assertFinitePositive(bullet.muzzleVelocityFps, "Muzzle velocity");
  assertFinitePositive(bullet.weightGrains, "Bullet weight");
  assertFinitePositive(bullet.ballisticCoefficient, "Ballistic coefficient");
  if (bullet.dragModel !== undefined && bullet.dragModel !== "G1" && bullet.dragModel !== "G7") {
    throw new RangeError("Drag model must be G1 or G7.");
  }
  assertFinitePositive(rifle.barrelLengthInches, "Barrel length");
  assertFinitePositive(rifle.twistInchesPerTurn, "Rifling twist");
  assertFinitePositive(rifle.scopeHeightInches, "Scope height");
  assertFinitePositive(rifle.zeroDistanceYards, "Zero distance");
  assertFinitePositive(limits.maxYardage, "Maximum yardage");
  assertFinitePositive(limits.yardageIncrement, "Yardage increment");
  assertFinitePositive(
    environment.barometricPressureInHg,
    "Sea-level barometric pressure",
  );

  if (!Number.isFinite(rifle.reticleTurretCount) || rifle.reticleTurretCount < 0) {
    throw new RangeError("Reticle turret count must be a finite non-negative number.");
  }
  if (!Number.isFinite(rifle.turretSpacing) || rifle.turretSpacing < 0) {
    throw new RangeError("Turret spacing must be a finite non-negative number.");
  }
  if (!Number.isFinite(environment.windSpeedMph) || environment.windSpeedMph < 0) {
    throw new RangeError("Wind speed must be a finite non-negative number.");
  }
  if (
    !Number.isFinite(environment.windDirectionDegrees) ||
    !Number.isFinite(environment.humidityPercent) ||
    environment.humidityPercent < 0 ||
    environment.humidityPercent > 100 ||
    !Number.isFinite(environment.temperatureFahrenheit) ||
    environment.temperatureFahrenheit <= -459.67 ||
    !Number.isFinite(environment.elevationFeet)
  ) {
    throw new RangeError("Environmental conditions contain an invalid value.");
  }
}

function getAirProperties(input: SolverInput): {
  densityRatio: number;
  speedOfSoundFeetPerSecond: number;
} {
  const { environment } = input;
  const temperatureK = ((environment.temperatureFahrenheit - 32) * 5) / 9 + 273.15;
  const pressureAltitudeFactor = 1 - 0.00000687535 * environment.elevationFeet;
  if (pressureAltitudeFactor <= 0) {
    throw new RangeError("Elevation is outside the supported atmospheric model.");
  }

  const localPressureInHg =
    environment.barometricPressureInHg * pressureAltitudeFactor ** 5.2561;
  const temperatureC = (environment.temperatureFahrenheit - 32) * (5 / 9);
  const saturationPressurePa = temperatureC < 0
    ? 610.94 * Math.exp((22.587 * temperatureC) / (temperatureC + 273.86))
    : 610.94 * Math.exp((17.625 * temperatureC) / (temperatureC + 243.04));
  const pressurePa = localPressureInHg * 3386.389;
  const vaporPressurePa =
    saturationPressurePa * (environment.humidityPercent / 100);
  if (pressurePa <= vaporPressurePa) {
    throw new RangeError("Air pressure must exceed the water vapor pressure.");
  }

  const dryAirDensity = (pressurePa - vaporPressurePa) / (287.05 * temperatureK);
  const waterVaporDensity = vaporPressurePa / (461.495 * temperatureK);
  const densityRatio =
    (dryAirDensity + waterVaporDensity) / STANDARD_AIR_DENSITY_KG_M3;
  const speedOfSoundMetersPerSecond = Math.sqrt(1.4 * 287.05 * temperatureK);
  if (
    !Number.isFinite(densityRatio) ||
    densityRatio <= 0 ||
    !Number.isFinite(speedOfSoundMetersPerSecond) ||
    speedOfSoundMetersPerSecond <= 0
  ) {
    throw new RangeError("Environmental conditions produce invalid air properties.");
  }

  return {
    densityRatio,
    speedOfSoundFeetPerSecond: speedOfSoundMetersPerSecond * 3.28084,
  };
}

function dragCoefficient(mach: number, model: DragModel): number {
  const coefficients =
    model === "G7" ? G7_DRAG_COEFFICIENTS : G1_DRAG_COEFFICIENTS;
  const first = coefficients[0];
  const last = coefficients[coefficients.length - 1];
  if (mach <= first[0]) return first[1];
  if (mach >= last[0]) return last[1];

  for (let index = 1; index < coefficients.length; index += 1) {
    const [upperMach, upperCoefficient] = coefficients[index];
    const [lowerMach, lowerCoefficient] = coefficients[index - 1];
    if (mach <= upperMach) {
      const ratio = (mach - lowerMach) / (upperMach - lowerMach);
      return lowerCoefficient + ratio * (upperCoefficient - lowerCoefficient);
    }
  }

  return last[1];
}

function derivative(
  state: State,
  input: SolverInput,
  windXFeetPerSecond: number,
  windYFeetPerSecond: number,
  densityRatio: number,
  speedOfSoundFeetPerSecond: number,
): Derivative {
  const relativeVelocityX = state.velocityXFeetPerSecond - windXFeetPerSecond;
  const relativeVelocityY = state.velocityYFeetPerSecond;
  const relativeVelocityZ = state.velocityZFeetPerSecond - windYFeetPerSecond;
  const relativeSpeed = Math.hypot(
    relativeVelocityX,
    relativeVelocityY,
    relativeVelocityZ,
  );
  const mach = relativeSpeed / speedOfSoundFeetPerSecond;
  const model = input.bullet.dragModel ?? "G1";
  const drag =
    (G1_DRAG_SCALE * densityRatio * dragCoefficient(mach, model)) /
    input.bullet.ballisticCoefficient;

  return {
    x: state.velocityXFeetPerSecond,
    y: state.velocityYFeetPerSecond,
    z: state.velocityZFeetPerSecond,
    velocityX: -drag * relativeSpeed * relativeVelocityX,
    velocityY: -GRAVITY_FPS2 - drag * relativeSpeed * relativeVelocityY,
    velocityZ: -drag * relativeSpeed * relativeVelocityZ,
  };
}

function addScaled(state: State, change: Derivative, scale: number): State {
  return {
    xFeet: state.xFeet + change.x * scale,
    yFeet: state.yFeet + change.y * scale,
    zFeet: state.zFeet + change.z * scale,
    velocityXFeetPerSecond:
      state.velocityXFeetPerSecond + change.velocityX * scale,
    velocityYFeetPerSecond:
      state.velocityYFeetPerSecond + change.velocityY * scale,
    velocityZFeetPerSecond:
      state.velocityZFeetPerSecond + change.velocityZ * scale,
    timeSeconds: state.timeSeconds + scale,
  };
}

function nextState(
  state: State,
  input: SolverInput,
  windXFeetPerSecond: number,
  windYFeetPerSecond: number,
  densityRatio: number,
  speedOfSoundFeetPerSecond: number,
): State {
  const step = TIME_STEP_SECONDS;
  const k1 = derivative(
    state, input, windXFeetPerSecond, windYFeetPerSecond,
    densityRatio, speedOfSoundFeetPerSecond,
  );
  const k2 = derivative(
    addScaled(state, k1, step / 2), input, windXFeetPerSecond,
    windYFeetPerSecond, densityRatio, speedOfSoundFeetPerSecond,
  );
  const k3 = derivative(
    addScaled(state, k2, step / 2), input, windXFeetPerSecond,
    windYFeetPerSecond, densityRatio, speedOfSoundFeetPerSecond,
  );
  const k4 = derivative(
    addScaled(state, k3, step), input, windXFeetPerSecond,
    windYFeetPerSecond, densityRatio, speedOfSoundFeetPerSecond,
  );

  return {
    xFeet: state.xFeet + (step / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
    yFeet: state.yFeet + (step / 6) * (k1.y + 2 * k2.y + 2 * k3.y + k4.y),
    zFeet: state.zFeet + (step / 6) * (k1.z + 2 * k2.z + 2 * k3.z + k4.z),
    velocityXFeetPerSecond:
      state.velocityXFeetPerSecond +
      (step / 6) *
        (k1.velocityX + 2 * k2.velocityX + 2 * k3.velocityX + k4.velocityX),
    velocityYFeetPerSecond:
      state.velocityYFeetPerSecond +
      (step / 6) *
        (k1.velocityY + 2 * k2.velocityY + 2 * k3.velocityY + k4.velocityY),
    velocityZFeetPerSecond:
      state.velocityZFeetPerSecond +
      (step / 6) *
        (k1.velocityZ + 2 * k2.velocityZ + 2 * k3.velocityZ + k4.velocityZ),
    timeSeconds: state.timeSeconds + step,
  };
}

function interpolateAtRange(previous: State, next: State, targetXFeet: number): State {
  const fraction = (targetXFeet - previous.xFeet) / (next.xFeet - previous.xFeet);
  return {
    xFeet: targetXFeet,
    yFeet: previous.yFeet + fraction * (next.yFeet - previous.yFeet),
    zFeet: previous.zFeet + fraction * (next.zFeet - previous.zFeet),
    velocityXFeetPerSecond:
      previous.velocityXFeetPerSecond +
      fraction * (next.velocityXFeetPerSecond - previous.velocityXFeetPerSecond),
    velocityYFeetPerSecond:
      previous.velocityYFeetPerSecond +
      fraction * (next.velocityYFeetPerSecond - previous.velocityYFeetPerSecond),
    velocityZFeetPerSecond:
      previous.velocityZFeetPerSecond +
      fraction * (next.velocityZFeetPerSecond - previous.velocityZFeetPerSecond),
    timeSeconds:
      previous.timeSeconds + fraction * (next.timeSeconds - previous.timeSeconds),
  };
}

function integrateToRange(
  start: State,
  targetXFeet: number,
  input: SolverInput,
  windXFeetPerSecond: number,
  windYFeetPerSecond: number,
  densityRatio: number,
  speedOfSoundFeetPerSecond: number,
): State {
  let state = start;
  while (state.xFeet < targetXFeet) {
    if (state.timeSeconds >= 120 || state.velocityXFeetPerSecond <= 0) {
      throw new RangeError(`The bullet cannot reach ${targetXFeet / FEET_PER_YARD} yards.`);
    }
    const next = nextState(
      state,
      input,
      windXFeetPerSecond,
      windYFeetPerSecond,
      densityRatio,
      speedOfSoundFeetPerSecond,
    );
    if (next.xFeet <= state.xFeet) {
      throw new RangeError("The trajectory stopped making forward progress.");
    }
    if (next.xFeet >= targetXFeet) {
      return interpolateAtRange(state, next, targetXFeet);
    }
    state = next;
  }
  return state;
}

function trajectoryAtRange(
  launchAngleRadians: number,
  targetXFeet: number,
  input: SolverInput,
  windXFeetPerSecond: number,
  windYFeetPerSecond: number,
  densityRatio: number,
  speedOfSoundFeetPerSecond: number,
): State {
  const muzzleVelocity = input.bullet.muzzleVelocityFps;
  return integrateToRange(
    {
      xFeet: 0,
      yFeet: -input.rifle.scopeHeightInches / INCHES_PER_FOOT,
      zFeet: 0,
      velocityXFeetPerSecond: muzzleVelocity * Math.cos(launchAngleRadians),
      velocityYFeetPerSecond: muzzleVelocity * Math.sin(launchAngleRadians),
      velocityZFeetPerSecond: 0,
      timeSeconds: 0,
    },
    targetXFeet,
    input,
    windXFeetPerSecond,
    windYFeetPerSecond,
    densityRatio,
    speedOfSoundFeetPerSecond,
  );
}

function findZeroAngle(
  input: SolverInput,
  windXFeetPerSecond: number,
  windYFeetPerSecond: number,
  densityRatio: number,
  speedOfSoundFeetPerSecond: number,
): number {
  const zeroRangeFeet = input.rifle.zeroDistanceYards * FEET_PER_YARD;
  let low = 0;
  let high = Math.PI / 3;
  let highState = trajectoryAtRange(
    high, zeroRangeFeet, input, windXFeetPerSecond, windYFeetPerSecond,
    densityRatio, speedOfSoundFeetPerSecond,
  );
  if (highState.yFeet < 0) {
    throw new RangeError("Unable to find a launch angle for the requested zero distance.");
  }

  for (let iteration = 0; iteration < 40; iteration += 1) {
    const middle = (low + high) / 2;
    const state = trajectoryAtRange(
      middle, zeroRangeFeet, input, windXFeetPerSecond, windYFeetPerSecond,
      densityRatio, speedOfSoundFeetPerSecond,
    );
    if (state.yFeet < 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function makeSolutionPoint(
  distanceYards: number,
  state: State,
  bulletWeightGrains: number,
): SolutionPoint {
  const dropInches = -state.yFeet * INCHES_PER_FOOT;
  const windageInches = state.zFeet * INCHES_PER_FOOT;
  const velocityFps = Math.hypot(
    state.velocityXFeetPerSecond,
    state.velocityYFeetPerSecond,
    state.velocityZFeetPerSecond,
  );
  const angleRadians =
    state.xFeet === 0 ? 0 : Math.atan2(dropInches / INCHES_PER_FOOT, state.xFeet);
  const windageAngleRadians =
    state.xFeet === 0 ? 0 : Math.atan2(windageInches / INCHES_PER_FOOT, state.xFeet);

  return {
    distanceYards,
    dropInches,
    dropMoA: angleRadians * MOA_PER_RADIAN,
    dropMRAD: angleRadians * MRAD_PER_RADIAN,
    windageInches,
    windageMoA: windageAngleRadians * MOA_PER_RADIAN,
    windageMRAD: windageAngleRadians * MRAD_PER_RADIAN,
    velocityFps,
    energyFootPounds: (bulletWeightGrains * velocityFps ** 2) / 450240,
    timeSeconds: state.timeSeconds,
  };
}

/**
 * Calculates a zeroed point-mass trajectory using an interpolated G1 or G7 drag approximation.
 * Wind direction is relative to the firing line: 0° is downrange and 90° is right.
 * Barometric pressure is treated as sea-level pressure and adjusted for elevation.
 */
export function solve(input: SolverInput): SolverResult {
  validateInput(input);

  const air = getAirProperties(input);
  const windSpeedFeetPerSecond = input.environment.windSpeedMph * 5280 / 3600;
  const windDirectionRadians =
    (input.environment.windDirectionDegrees * Math.PI) / 180;
  const windXFeetPerSecond =
    windSpeedFeetPerSecond * Math.cos(windDirectionRadians);
  const windYFeetPerSecond =
    windSpeedFeetPerSecond * Math.sin(windDirectionRadians);
  const launchAngle = findZeroAngle(
    input,
    windXFeetPerSecond,
    windYFeetPerSecond,
    air.densityRatio,
    air.speedOfSoundFeetPerSecond,
  );

  const distances = [0];
  const sampleCount = Math.ceil(
    input.limits.maxYardage / input.limits.yardageIncrement,
  );
  if (!Number.isFinite(sampleCount) || sampleCount > 100_000) {
    throw new RangeError("Solver limits would create more than 100,000 chart points.");
  }
  for (let index = 1; index < sampleCount; index += 1) {
    const distance = index * input.limits.yardageIncrement;
    if (distance < input.limits.maxYardage) distances.push(distance);
  }
  if (distances[distances.length - 1] !== input.limits.maxYardage) {
    distances.push(input.limits.maxYardage);
  }

  let state: State = {
    xFeet: 0,
    yFeet: -input.rifle.scopeHeightInches / INCHES_PER_FOOT,
    zFeet: 0,
    velocityXFeetPerSecond: input.bullet.muzzleVelocityFps * Math.cos(launchAngle),
    velocityYFeetPerSecond: input.bullet.muzzleVelocityFps * Math.sin(launchAngle),
    velocityZFeetPerSecond: 0,
    timeSeconds: 0,
  };
  const points = distances.map((distanceYards) => {
    if (distanceYards > 0) {
      state = integrateToRange(
        state,
        distanceYards * FEET_PER_YARD,
        input,
        windXFeetPerSecond,
        windYFeetPerSecond,
        air.densityRatio,
        air.speedOfSoundFeetPerSecond,
      );
    }
    return makeSolutionPoint(distanceYards, state, input.bullet.weightGrains);
  });

  return {
    points,
    zeroDistanceYards: input.rifle.zeroDistanceYards,
    maxYardage: input.limits.maxYardage,
    yardageIncrement: input.limits.yardageIncrement,
  };
}