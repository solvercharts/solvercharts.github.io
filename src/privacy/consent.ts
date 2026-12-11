export type ProfileStorageConsent = "granted" | "denied";

const CONSENT_STORAGE_KEY = "solver.profile-storage-consent.v1";

type ConsentStorage = Pick<Storage, "getItem" | "setItem">;

export function getProfileStorageConsent(
  storage: ConsentStorage = window.localStorage,
): ProfileStorageConsent | null {
  const value = storage.getItem(CONSENT_STORAGE_KEY);
  if (value === null) return null;
  if (value !== "granted" && value !== "denied") {
    throw new TypeError("Saved profile-storage consent has an invalid value.");
  }
  return value;
}

export function setProfileStorageConsent(
  consent: ProfileStorageConsent,
  storage: ConsentStorage = window.localStorage,
): void {
  if (consent !== "granted" && consent !== "denied") {
    throw new TypeError("Profile-storage consent must be granted or denied.");
  }
  storage.setItem(CONSENT_STORAGE_KEY, consent);
}

export function renderProfileStorageConsent(
  container: HTMLElement,
  onChoice: (consent: ProfileStorageConsent) => void,
  currentConsent: ProfileStorageConsent | null = null,
): void {
  const section = document.createElement("section");
  section.setAttribute("aria-labelledby", "privacy-consent-heading");
  section.setAttribute("aria-live", "polite");

  const heading = document.createElement("h2");
  heading.id = "privacy-consent-heading";
  heading.textContent = "Local profile storage";

  const explanation = document.createElement("p");
  explanation.textContent =
    "Solver does not send your profile or calculation data anywhere. " +
    "Your storage choice is saved in this browser. Allowing local storage saves " +
    "profiles on this device. Changing to no-storage does not delete profiles " +
    "already saved; re-enable storage to delete them from Saved profiles. " +
    "You can use the calculator without saving profiles.";

  if (currentConsent !== null) {
    const currentChoice = document.createElement("p");
    currentChoice.textContent =
      currentConsent === "granted"
        ? "Local profile storage is enabled on this device."
        : "Profile storage is disabled. Previously saved profiles remain on this device.";

    const changeButton = document.createElement("button");
    changeButton.type = "button";
    changeButton.textContent = "Change storage choice";
    changeButton.addEventListener("click", () =>
      renderProfileStorageConsent(container, onChoice),
    );
    section.append(heading, explanation, currentChoice, changeButton);
    container.replaceChildren(section);
    return;
  }

  const allowButton = document.createElement("button");
  allowButton.type = "button";
  allowButton.textContent = "Allow profile storage on this device";
  allowButton.addEventListener("click", () => onChoice("granted"));

  const declineButton = document.createElement("button");
  declineButton.type = "button";
  declineButton.textContent = "Continue without saving profiles";
  declineButton.addEventListener("click", () => onChoice("denied"));

  section.append(heading, explanation, allowButton, declineButton);
  container.replaceChildren(section);
}