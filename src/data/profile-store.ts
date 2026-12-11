import type { BallisticsProfile } from "../solver/types";

const STORAGE_KEY = "solver.ballistics-profiles.v1";

type ProfileStorage = Pick<Storage, "getItem" | "setItem">;

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function requireString(value: unknown, label: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }
}

function requireFiniteNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${label} must be a finite number.`);
  }
}

function requirePositive(value: unknown, label: string): void {
  requireFiniteNumber(value, label);
  if (value <= 0) {
    throw new RangeError(`${label} must be greater than zero.`);
  }
}

function requireNonNegative(value: unknown, label: string): void {
  requireFiniteNumber(value, label);
  if (value < 0) {
    throw new RangeError(`${label} cannot be negative.`);
  }
}

function validateProfile(value: unknown): asserts value is BallisticsProfile {
  const profile = asRecord(value, "Profile");
  requireString(profile.id, "Profile id");
  requireString(profile.name, "Profile name");

  const bullet = asRecord(profile.bullet, "Bullet profile");
  requireString(bullet.name, "Bullet name");
  requirePositive(bullet.muzzleVelocityFps, "Muzzle velocity");
  requirePositive(bullet.weightGrains, "Bullet weight");
  requirePositive(bullet.ballisticCoefficient, "Ballistic coefficient");
  if (bullet.dragModel !== undefined && bullet.dragModel !== "G1" && bullet.dragModel !== "G7") {
    throw new TypeError("Drag model must be G1 or G7.");
  }

  const rifle = asRecord(profile.rifle, "Rifle profile");
  requireString(rifle.name, "Rifle name");
  requirePositive(rifle.barrelLengthInches, "Barrel length");
  requirePositive(rifle.twistInchesPerTurn, "Rifling twist");
  requirePositive(rifle.scopeHeightInches, "Scope height");
  requireFiniteNumber(rifle.reticleTurretCount, "Reticle turret count");
  requireNonNegative(rifle.reticleTurretCount, "Reticle turret count");
  if (!Number.isInteger(rifle.reticleTurretCount)) {
    throw new RangeError("Reticle turret count must be an integer.");
  }
  if (rifle.turretUnit !== "MOA" && rifle.turretUnit !== "MIL") {
    throw new TypeError("Turret unit must be MOA or MIL.");
  }
  requireNonNegative(rifle.turretSpacing, "Turret spacing");
  requirePositive(rifle.zeroDistanceYards, "Zero distance");

  const environment = asRecord(profile.environment, "Environmental conditions");
  requireNonNegative(environment.windSpeedMph, "Wind speed");
  requireFiniteNumber(environment.windDirectionDegrees, "Wind direction");
  requireFiniteNumber(environment.humidityPercent, "Humidity");
  if (environment.humidityPercent < 0 || environment.humidityPercent > 100) {
    throw new RangeError("Humidity must be between 0 and 100 percent.");
  }
  requireFiniteNumber(environment.temperatureFahrenheit, "Temperature");
  if (environment.temperatureFahrenheit <= -459.67) {
    throw new RangeError("Temperature must be above absolute zero.");
  }
  requireFiniteNumber(environment.elevationFeet, "Elevation");
  requirePositive(environment.barometricPressureInHg, "Sea-level barometric pressure");

  const limits = asRecord(profile.limits, "Solver limits");
  requirePositive(limits.maxYardage, "Maximum yardage");
  requirePositive(limits.yardageIncrement, "Yardage increment");
}

export class ProfileStore {
  constructor(
    private readonly storage: ProfileStorage = window.localStorage,
  ) {}

  list(): BallisticsProfile[] {
    const stored = this.storage.getItem(STORAGE_KEY);
    if (stored === null) return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(stored) as unknown;
    } catch (error) {
      throw new Error("Saved profiles contain invalid JSON.", { cause: error });
    }

    if (!Array.isArray(parsed)) {
      throw new TypeError("Saved profiles must be an array.");
    }

    const profiles: BallisticsProfile[] = [];
    const ids = new Set<string>();
    for (const profile of parsed as unknown[]) {
      validateProfile(profile);
      if (ids.has(profile.id)) {
        throw new TypeError(`Saved profiles contain duplicate id "${profile.id}".`);
      }
      ids.add(profile.id);
      profiles.push(profile);
    }

    return profiles;
  }

  get(id: string): BallisticsProfile | undefined {
    return this.list().find((profile) => profile.id === id);
  }

  save(profile: BallisticsProfile): void {
    validateProfile(profile);
    const profiles = this.list();
    const existingIndex = profiles.findIndex(({ id }) => id === profile.id);

    if (existingIndex === -1) {
      profiles.push(profile);
    } else {
      profiles[existingIndex] = profile;
    }

    this.storage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  }

  delete(id: string): boolean {
    const profiles = this.list();
    const remaining = profiles.filter((profile) => profile.id !== id);
    if (remaining.length === profiles.length) return false;

    this.storage.setItem(STORAGE_KEY, JSON.stringify(remaining));
    return true;
  }
}