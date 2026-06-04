# Mapit Atlas Refactor Steps

This directory is a structural refactor copy of `../mapit-atlas`.

## Step 1: Preserve Behavior

- Split CSS into `styles/`.
- Split the single inline script into `src/` by responsibility.
- Keep Vanilla JS and SVG rendering.
- Keep file:// compatibility by using classic script tags instead of ES modules.

## Step 2: Product Structure Pass

- Rename Annotations to Place Notes.
- Move advanced API/token controls into a clearer advanced section.
- Split UI event handlers into smaller files by panel.

Status: partially complete.

- The right panel now uses `Place Notes`.
- `Mapbox DEM token`, `xeno-canto API key`, and terrain tile controls moved to `Advanced`.
- Layer controls now render from `groupedLayers`.
- UI handler files are still mostly grouped in `events.js`; finer UI splits are reserved for a later safe pass.

## Step 3: PlaceNote Model

- Add a real PlaceNote data model.
- Convert GBIF, xeno-canto, vegetation, and manual notes into PlaceNote.
- Add JSON export after the model is stable.
