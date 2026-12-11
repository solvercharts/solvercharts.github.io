export type DistanceUnit = "yards";
export type DropUnit = "inches" | "MOA" | "MRAD";
export type LengthUnit = "inches";
export type VelocityUnit = "fps";
export type WeightUnit = "grains";
export type WindSpeedUnit = "mph";
export type PressureUnit = "inHg";
export type TemperatureUnit = "fahrenheit";
export type ElevationUnit = "feet";
export type HumidityUnit = "percent";
export type AngleUnit = "degrees";
export type TurretUnit = "MOA" | "MIL";
export type DragModel = "G1" | "G7";

export interface BulletProfile {
  name: string;
  muzzleVelocityFps: number;
  weightGrains: number;
  ballisticCoefficient: number;
  dragModel?: DragModel;
}

export interface RifleProfile {
  name: string;
  barrelLengthInches: number;
  twistInchesPerTurn: number;
  scopeHeightInches: number;
  reticleTurretCount: number;
  turretUnit: TurretUnit;
  turretSpacing: number;
  zeroDistanceYards: number;
}

export interface EnvironmentalConditions {
  windSpeedMph: number;
  windDirectionDegrees: number;
  humidityPercent: number;
  temperatureFahrenheit: number;
  elevationFeet: number;
  /** Sea-level pressure; the solver adjusts it using elevation. */
  barometricPressureInHg: number;
}

export interface SolverLimits {
  maxYardage: number;
  yardageIncrement: number;
}

export interface BallisticsProfile {
  id: string;
  name: string;
  bullet: BulletProfile;
  rifle: RifleProfile;
  environment: EnvironmentalConditions;
  limits: SolverLimits;
}

export interface SolverInput {
  bullet: BulletProfile;
  rifle: RifleProfile;
  environment: EnvironmentalConditions;
  limits: SolverLimits;
}

export interface SolutionPoint {
  distanceYards: number;
  dropInches: number;
  dropMoA: number;
  dropMRAD: number;
  windageInches: number;
  windageMoA: number;
  windageMRAD: number;
  velocityFps: number;
  energyFootPounds: number;
  timeSeconds: number;
}

export interface SolverResult {
  points: SolutionPoint[];
  zeroDistanceYards: number;
  maxYardage: number;
  yardageIncrement: number;
}
