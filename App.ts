import { ProfileStore } from "../data/profile-store";
import {
  getProfileStorageConsent,
  renderProfileStorageConsent,
  setProfileStorageConsent,
} from "../privacy/consent";
import { solve } from "../solver/solve";
import { renderDropChart } from "../visualizations/drop-chart";
import { renderDropGraph } from "../visualizations/drop-graph";
import { renderReticle } from "../visualizations/reticle";
import type {
  BallisticsProfile,
  SolverInput,
  SolverResult,
} from "../solver/types";

const APP_MARKUP = `
  <main>
    <h1>Solver</h1>
    <p>Ballistic trajectory calculator</p>
    <div id="privacy-consent"></div>

    <section aria-labelledby="saved-profiles-heading">
      <h2 id="saved-profiles-heading">Saved profiles</h2>
      <label for="saved-profile">Profile</label>
      <select id="saved-profile" name="savedProfile">
        <option value="">New profile</option>
      </select>
      <button id="delete-profile" type="button" disabled>Delete profile</button>
    </section>

    <form id="profile-form">
      <fieldset>
        <legend>Profile</legend>
        <label>
          Profile name
          <input name="profileName" type="text" required />
        </label>
      </fieldset>

      <fieldset>
        <legend>Bullet</legend>
        <label>
          Bullet name
          <input name="bulletName" type="text" required />
        </label>
        <label>
          Muzzle velocity (fps)
          <input name="muzzleVelocityFps" type="number" min="0.001" step="any" required />
        </label>
        <label>
          Bullet weight (grains)
          <input name="weightGrains" type="number" min="0.001" step="any" required />
        </label>
        <label>
          Ballistic coefficient
          <input name="ballisticCoefficient" type="number" min="0.001" step="any" required />
        </label>
        <label>
          Drag model
          <select name="dragModel">
            <option value="G1">G1</option>
            <option value="G7">G7</option>
          </select>
        </label>
      </fieldset>

      <fieldset>
        <legend>Rifle</legend>
        <label>
          Rifle name
          <input name="rifleName" type="text" required />
        </label>
        <label>
          Barrel length (inches)
          <input name="barrelLengthInches" type="number" min="0.001" step="any" required />
        </label>
        <label>
          Twist rate (inches per turn)
          <input name="twistInchesPerTurn" type="number" min="0.001" step="any" required />
        </label>
        <label>
          Scope height (inches)
          <input name="scopeHeightInches" type="number" min="0.001" step="any" required />
        </label>
        <label>
          Reticle turret count
          <input name="reticleTurretCount" type="number" min="0" step="1" required />
        </label>
        <label>
          Turret unit
          <select name="turretUnit">
            <option value="MOA">MOA</option>
            <option value="MIL">MIL</option>
          </select>
        </label>
        <label>
          Turret spacing
          <input name="turretSpacing" type="number" min="0" step="any" required />
        </label>
        <label>
          Zero distance (yards)
          <input name="zeroDistanceYards" type="number" min="0.001" step="any" required />
        </label>
      </fieldset>

      <fieldset>
        <legend>Environment</legend>
        <label>
          Wind speed (mph)
          <input name="windSpeedMph" type="number" min="0" step="any" required />
        </label>
        <label>
          Wind direction (degrees; 0 downrange, 90 right)
          <input name="windDirectionDegrees" type="number" step="any" required />
        </label>
        <label>
          Humidity (%)
          <input name="humidityPercent" type="number" min="0" max="100" step="any" required />
        </label>
        <label>
          Temperature (°F)
          <input name="temperatureFahrenheit" type="number" min="-459.66" step="any" required />
        </label>
        <label>
          Elevation (feet)
          <input name="elevationFeet" type="number" step="any" required />
        </label>
        <label>
          Sea-level barometric pressure (inHg)
          <input name="barometricPressureInHg" type="number" min="0.001" step="any" required />
        </label>
        <p>Elevation adjusts this reference pressure in the trajectory model.</p>
      </fieldset>

      <fieldset>
        <legend>Solver limits</legend>
        <label>
          Maximum yardage
          <input name="maxYardage" type="number" min="0.001" step="any" required />
        </label>
        <label>
          Yardage increment
          <input name="yardageIncrement" type="number" min="0.001" step="any" required />
        </label>
      </fieldset>

      <button type="submit">Save profile</button>
      <button id="calculate" type="button">Calculate trajectory</button>
    </form>

    <p id="app-message" role="status" aria-live="polite"></p>
    <button id="refresh-app" type="button">Refresh app from network</button>
    <section aria-labelledby="reticle-heading">
      <h2 id="reticle-heading">Generic reticle mockup</h2>
      <p>Illustrative angular scale only; this does not show impact or range.</p>
      <label>
        Vertical hashes per side
        <input id="vertical-hashes" type="number" min="0" max="8" step="1" value="4" />
      </label>
      <label>
        Horizontal hashes per side
        <input id="horizontal-hashes" type="number" min="0" max="8" step="1" value="4" />
      </label>
      <label>
        Angular spacing per hash
        <input id="reticle-spacing" type="number" min="0.01" step="any" value="1" />
      </label>
      <label>
        Angular unit
        <select id="reticle-unit">
          <option value="MOA">MOA</option>
          <option value="MRAD">MRAD</option>
        </select>
      </label>
      <div id="reticle-preview"></div>
    </section>
    <section id="results" aria-labelledby="results-heading">
      <h2 id="results-heading">Trajectory</h2>
      <p id="results-empty">Enter profile values and calculate a trajectory.</p>
      <label for="drop-unit">Drop unit</label>
      <select id="drop-unit" name="dropUnit">
        <option value="inches">Inches</option>
        <option value="MOA">MOA</option>
        <option value="MRAD">MRAD</option>
      </select>
      <div id="drop-chart"></div>
      <div id="drop-graph"></div>
    </section>
  </main>
`;

function formField(
  form: HTMLFormElement,
  name: string,
): HTMLInputElement | HTMLSelectElement {
  const field = form.elements.namedItem(name);
  if (!(field instanceof HTMLInputElement) && !(field instanceof HTMLSelectElement)) {
    throw new Error(`The profile form is missing the "${name}" field.`);
  }
  return field;
}

function readText(formData: FormData, name: string): string {
  const value = formData.get(name);
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${name} must not be empty.`);
  }
  return value.trim();
}

function readNumber(formData: FormData, name: string): number {
  const value = formData.get(name);
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${name} must be a number.`);
  }

  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new TypeError(`${name} must be a finite number.`);
  }
  return number;
}

function readProfile(form: HTMLFormElement, id: string): BallisticsProfile {
  const formData = new FormData(form);
  const dragModel = readText(formData, "dragModel");
  const turretUnit = readText(formData, "turretUnit");
  if (dragModel !== "G1" && dragModel !== "G7") {
    throw new TypeError("Drag model must be G1 or G7.");
  }
  if (turretUnit !== "MOA" && turretUnit !== "MIL") {
    throw new TypeError("Turret unit must be MOA or MIL.");
  }

  return {
    id,
    name: readText(formData, "profileName"),
    bullet: {
      name: readText(formData, "bulletName"),
      muzzleVelocityFps: readNumber(formData, "muzzleVelocityFps"),
      weightGrains: readNumber(formData, "weightGrains"),
      ballisticCoefficient: readNumber(formData, "ballisticCoefficient"),
      dragModel,
    },
    rifle: {
      name: readText(formData, "rifleName"),
      barrelLengthInches: readNumber(formData, "barrelLengthInches"),
      twistInchesPerTurn: readNumber(formData, "twistInchesPerTurn"),
      scopeHeightInches: readNumber(formData, "scopeHeightInches"),
      reticleTurretCount: readNumber(formData, "reticleTurretCount"),
      turretUnit,
      turretSpacing: readNumber(formData, "turretSpacing"),
      zeroDistanceYards: readNumber(formData, "zeroDistanceYards"),
    },
    environment: {
      windSpeedMph: readNumber(formData, "windSpeedMph"),
      windDirectionDegrees: readNumber(formData, "windDirectionDegrees"),
      humidityPercent: readNumber(formData, "humidityPercent"),
      temperatureFahrenheit: readNumber(formData, "temperatureFahrenheit"),
      elevationFeet: readNumber(formData, "elevationFeet"),
      barometricPressureInHg: readNumber(formData, "barometricPressureInHg"),
    },
    limits: {
      maxYardage: readNumber(formData, "maxYardage"),
      yardageIncrement: readNumber(formData, "yardageIncrement"),
    },
  };
}

function fillForm(form: HTMLFormElement, profile: BallisticsProfile | undefined): void {
  const values: Record<string, string | number> = profile
    ? {
        profileName: profile.name,
        bulletName: profile.bullet.name,
        muzzleVelocityFps: profile.bullet.muzzleVelocityFps,
        weightGrains: profile.bullet.weightGrains,
        ballisticCoefficient: profile.bullet.ballisticCoefficient,
        dragModel: profile.bullet.dragModel ?? "G1",
        rifleName: profile.rifle.name,
        barrelLengthInches: profile.rifle.barrelLengthInches,
        twistInchesPerTurn: profile.rifle.twistInchesPerTurn,
        scopeHeightInches: profile.rifle.scopeHeightInches,
        reticleTurretCount: profile.rifle.reticleTurretCount,
        turretUnit: profile.rifle.turretUnit,
        turretSpacing: profile.rifle.turretSpacing,
        zeroDistanceYards: profile.rifle.zeroDistanceYards,
        windSpeedMph: profile.environment.windSpeedMph,
        windDirectionDegrees: profile.environment.windDirectionDegrees,
        humidityPercent: profile.environment.humidityPercent,
        temperatureFahrenheit: profile.environment.temperatureFahrenheit,
        elevationFeet: profile.environment.elevationFeet,
        barometricPressureInHg: profile.environment.barometricPressureInHg,
        maxYardage: profile.limits.maxYardage,
        yardageIncrement: profile.limits.yardageIncrement,
      }
    : {
        profileName: "",
        bulletName: "",
        muzzleVelocityFps: "",
        weightGrains: "",
        ballisticCoefficient: "",
        dragModel: "G1",
        rifleName: "",
        barrelLengthInches: "",
        twistInchesPerTurn: "",
        scopeHeightInches: "",
        reticleTurretCount: 0,
        turretUnit: "MOA",
        turretSpacing: 0,
        zeroDistanceYards: "",
        windSpeedMph: 0,
        windDirectionDegrees: 0,
        humidityPercent: 50,
        temperatureFahrenheit: 59,
        elevationFeet: 0,
        barometricPressureInHg: 29.92126,
        maxYardage: "",
        yardageIncrement: "",
      };

  for (const [name, value] of Object.entries(values)) {
    formField(form, name).value = String(value);
  }
}

function clearResults(container: HTMLElement): void {
  container.querySelector("table[data-drop-chart]")?.remove();
  container.querySelector("svg[data-drop-graph]")?.remove();
  if (!container.querySelector("#results-empty")) {
    const emptyMessage = document.createElement("p");
    emptyMessage.id = "results-empty";
    emptyMessage.textContent = "Enter profile values and calculate a trajectory.";
    container.append(emptyMessage);
  }
}

function renderResults(container: HTMLElement, result: SolverResult): void {
  const emptyMessage = container.querySelector("#results-empty");
  emptyMessage?.remove();
  const chartContainer = requireElement<HTMLElement>(container, "#drop-chart");
  const graphContainer = requireElement<HTMLElement>(container, "#drop-graph");
  const unitSelect = requireElement<HTMLSelectElement>(container, "#drop-unit");
  const unit = unitSelect.value === "MOA" || unitSelect.value === "MRAD"
    ? unitSelect.value
    : "inches";
  renderDropChart(chartContainer, result, unit);
  renderDropGraph(graphContainer, result, unit);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function requireElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`The Solver app is missing the "${selector}" element.`);
  }
  return element;
}

export function mountApp(root: HTMLElement): void {
  root.innerHTML = APP_MARKUP;

  const form = requireElement<HTMLFormElement>(root, "#profile-form");
  const profileSelect = requireElement<HTMLSelectElement>(root, "#saved-profile");
  const deleteButton = requireElement<HTMLButtonElement>(root, "#delete-profile");
  const calculateButton = requireElement<HTMLButtonElement>(root, "#calculate");
  const refreshButton = requireElement<HTMLButtonElement>(root, "#refresh-app");
  const message = requireElement<HTMLParagraphElement>(root, "#app-message");
  const verticalHashes = requireElement<HTMLInputElement>(root, "#vertical-hashes");
  const horizontalHashes = requireElement<HTMLInputElement>(root, "#horizontal-hashes");
  const reticleSpacing = requireElement<HTMLInputElement>(root, "#reticle-spacing");
  const reticleUnit = requireElement<HTMLSelectElement>(root, "#reticle-unit");
  const reticlePreview = requireElement<HTMLElement>(root, "#reticle-preview");
  const results = requireElement<HTMLElement>(root, "#results");
  const consentContainer = requireElement<HTMLElement>(root, "#privacy-consent");
  const saveButton = requireElement<HTMLButtonElement>(
    form,
    'button[type="submit"]',
  );

  let store: ProfileStore | undefined;
  let activeProfileId: string | null = null;
  let latestResult: SolverResult | null = null;

  profileSelect.disabled = true;
  saveButton.disabled = true;
  deleteButton.disabled = true;

  function getStore(): ProfileStore {
    if (!store) {
      throw new Error("Local profile storage is unavailable.");
    }
    return store;
  }

  function showMessage(text: string, isError = false): void {
    message.textContent = text;
    message.setAttribute("role", isError ? "alert" : "status");
  }

  function runAction(action: () => void): void {
    try {
      action();
    } catch (error) {
      showMessage(errorMessage(error), true);
    }
  }

  function refreshProfileOptions(selectedId: string | null): void {
    const profiles = getStore().list();
    profileSelect.replaceChildren(new Option("New profile", ""));
    for (const profile of profiles) {
      const option = new Option(profile.name, profile.id);
      profileSelect.add(option);
    }
    profileSelect.value = selectedId ?? "";
    deleteButton.disabled = selectedId === null;
  }

  function applyStorageConsent(consent: "granted" | "denied"): void {
    setProfileStorageConsent(consent);
    renderProfileStorageConsent(
      consentContainer,
      (choice) => runAction(() => applyStorageConsent(choice)),
      consent,
    );

    if (consent === "denied") {
      store = undefined;
      activeProfileId = null;
      profileSelect.replaceChildren(new Option("New profile", ""));
      profileSelect.value = "";
      profileSelect.disabled = true;
      saveButton.disabled = true;
      deleteButton.disabled = true;
      showMessage("Profile saving is disabled. You can still calculate trajectories.");
      return;
    }

    store = new ProfileStore();
    profileSelect.disabled = false;
    saveButton.disabled = false;
    const profiles = store.list();
    const firstProfile = profiles[0];
    activeProfileId = firstProfile?.id ?? null;
    refreshProfileOptions(activeProfileId);
    fillForm(form, firstProfile);
    showMessage("Profiles are stored locally on this device.");
  }

  profileSelect.addEventListener("change", () => {
    runAction(() => {
      const selectedId = profileSelect.value || null;
      const profile = selectedId ? getStore().get(selectedId) : undefined;
      if (selectedId && !profile) {
        throw new Error("The selected profile no longer exists.");
      }
      activeProfileId = selectedId;
      fillForm(form, profile);
      latestResult = null;
      clearResults(results);
      showMessage(profile ? `Loaded "${profile.name}".` : "Ready for a new profile.");
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    runAction(() => {
      const id = activeProfileId ?? crypto.randomUUID();
      const profile = readProfile(form, id);
      getStore().save(profile);
      activeProfileId = profile.id;
      refreshProfileOptions(activeProfileId);
      showMessage(`Saved "${profile.name}" on this device.`);
    });
  });

  deleteButton.addEventListener("click", () => {
    const id = activeProfileId;
    if (!id) return;

    runAction(() => {
      const store = getStore();
      const profileName = store.get(id)?.name ?? "this profile";
      if (!window.confirm(`Delete "${profileName}" from this device?`)) return;
      store.delete(id);
      activeProfileId = null;
      refreshProfileOptions(null);
      fillForm(form, undefined);
      latestResult = null;
      clearResults(results);
      showMessage("Profile deleted from this device.");
    });
  });

  calculateButton.addEventListener("click", () => {
    if (!form.reportValidity()) return;

    runAction(() => {
      const profile = readProfile(form, activeProfileId ?? "unsaved");
      const input: SolverInput = {
        bullet: profile.bullet,
        rifle: profile.rifle,
        environment: profile.environment,
        limits: profile.limits,
      };
      latestResult = solve(input);
      renderResults(results, latestResult);
      showMessage("Trajectory calculated.");
    });
  });

  refreshButton.addEventListener("click", () => {
    const controller = navigator.serviceWorker.controller;
    if (!controller) {
      showMessage("Offline refresh is unavailable until the app has been loaded online.", true);
      return;
    }

    refreshButton.disabled = true;
    showMessage("Refreshing app from the network.");
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      refreshButton.disabled = false;
      channel.port1.close();
      showMessage("App refresh timed out; the current offline copy was kept.", true);
    }, 30_000);
    channel.port1.addEventListener(
      "message",
      (event: MessageEvent<{ ok?: unknown }>) => {
        window.clearTimeout(timeout);
        channel.port1.close();
        refreshButton.disabled = false;
        if (event.data?.ok === true) {
          window.location.reload();
        } else {
          showMessage(
            "Could not refresh the app; the current offline copy was kept.",
            true,
          );
        }
      },
      { once: true },
    );
    controller.postMessage({ type: "REFRESH_APP" }, [channel.port2]);
  });

  requireElement<HTMLSelectElement>(results, "#drop-unit").addEventListener(
    "change",
    () => {
      if (latestResult) {
        runAction(() => renderResults(results, latestResult!));
      }
    },
  );

  const updateReticle = (): void => {
    runAction(() => {
      if (reticleUnit.value !== "MOA" && reticleUnit.value !== "MRAD") {
        throw new TypeError("Angular unit must be MOA or MRAD.");
      }
      renderReticle(reticlePreview, {
        verticalHashCount: verticalHashes.valueAsNumber,
        horizontalHashCount: horizontalHashes.valueAsNumber,
        spacingPerHash: reticleSpacing.valueAsNumber,
        unit: reticleUnit.value,
      });
    });
  };
  verticalHashes.addEventListener("input", updateReticle);
  horizontalHashes.addEventListener("input", updateReticle);
  reticleSpacing.addEventListener("input", updateReticle);
  reticleUnit.addEventListener("change", updateReticle);
  updateReticle();

  fillForm(form, undefined);
  runAction(() => {
    const consent = getProfileStorageConsent();
    renderProfileStorageConsent(
      consentContainer,
      (choice) => runAction(() => applyStorageConsent(choice)),
      consent,
    );
    if (consent === "granted") {
      store = new ProfileStore();
      profileSelect.disabled = false;
      saveButton.disabled = false;
      const profiles = store.list();
      const firstProfile = profiles[0];
      activeProfileId = firstProfile?.id ?? null;
      refreshProfileOptions(activeProfileId);
      fillForm(form, firstProfile);
    } else {
      profileSelect.disabled = true;
      saveButton.disabled = true;
      deleteButton.disabled = true;
      if (consent === "denied") {
        showMessage("Profile saving is disabled. You can still calculate trajectories.");
      }
    }
  });
}