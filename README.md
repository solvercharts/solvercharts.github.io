# Solver
Main Solver Solution

Privacy Requirements:
Absolutely no data collection from the user or devs except for user count with no identifiers.

The app does not send profile or calculation data over the network. Saving
profiles in browser storage is optional and requires the user's choice; the
calculator can be used without saving profiles. The storage choice itself is
saved locally in this browser. Disabling storage does not erase profiles already
saved; re-enable storage to remove them from the Saved profiles controls.

## Implemented

- Incremental trajectory chart and graph.
- Local profiles with bullet, rifle, and environmental fields.
- Generic angular reticle mockup with configurable hash counts, angular spacing,
  and MOA/MRAD labels. It does not show a predicted impact point or range.

## Unfinished features

-the ability to view the drop chart for multiple bullets at once. bullet 1 calculates based on rifle zero while bullet 2 calulates as if the rifle was still zeroed on bullet one and shows drop relative to the rifle zerod on bullet 1.
- Reticle impact-point visualization is not implemented; the current reticle is
  an angular-only mockup.
- Barrel length, rifling twist, and turret-count/spacing fields can be saved but
  are not yet used by the trajectory calculations.
- A future implementation may use these profile fields for additional outputs;
  they currently have no effect on solver results.

The solver limits let users set a maximum distance and calculation increment.

Units:
Zero Distance: Yards
Chart Distance: Yards
Drop: Inches, MOA, MRAD
Barrel Length: Inches
Wind Speed: Miles per Hour
Wind Direction: Degrees
Elevation: Feet
Scope Height: Inches
Sea-level Barometric Pressure: inHg
Humidity: %
Temperature: Fahrenheit

The ballistic coefficient drag model is selectable per bullet with
`dragModel: "G1"` or `dragModel: "G7"`. Use the model that matches the bullet's
published ballistic coefficient; profiles without a selected model use G1.

The pressure input is sea-level barometric pressure. The solver adjusts that
reference pressure using the entered elevation; it does not infer a pressure
value from elevation alone.

## Deployment

GitHub Pages is built with Vite by `.github/workflows/deploy-pages.yml`. Set
the repository's Pages source to **GitHub Actions** in Settings > Pages, then
push to `main` to build and deploy the site.

