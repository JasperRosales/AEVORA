# Cemetery Map

**Sidebar entry:** Cemetery Map
**Source:** `src/features/map/cemetery-map-page.tsx` (+ `map-toolbar.tsx`, `map-filters-panel.tsx`, `map-kpis.tsx`, `plot-details-panel.tsx`, `plot-grid-builder.tsx`, `plot-list-view.tsx`) and the shared aerial map in `src/features/site-map/`

An aerial site plan of one cemetery, drawn from the plots in the database.
Staff use it to find an open plot at a glance, see what surrounds it, change
its status, and jump to its reservation.

## Page structure

### KPI strip

Five tiles computed for the selected cemetery: Available Plots, Reserved
Plots, Occupied Plots, Plots to Verify, and Total Revenue (sum of prices of
Occupied + Reserved plots).

### Toolbar

Cemetery picker, a live caption (location and either the plot/section count
or "N of M plots match the filters"), **Add plots** (opens the grid builder
with the next unused section letter), and the **Map view / List view** toggle.
In list view a search box filters by plot number or the name a plot is held
for.

### Layout

Three columns on wide screens — **plot details | map | filters**. Below
1280 px the map spans the full width with details and filters side by side
underneath; on phones everything stacks.

### Map (`SiteMap`)

- **Generated from the database, different for every cemetery.** Each section
  becomes a hedged gravel bed with lawn blocks (cells split into blocks of
  about five); a plot sits at its `row` / `column`. The park around the
  sections depends on the cemetery (`styleFor` in
  `src/features/site-map/site-plan.ts`):

  | Style           | Cemetery                 | Layout                                                                 |
  | --------------- | ------------------------ | ---------------------------------------------------------------------- |
  | Chapel cross    | Mt. Zion Memorial Park   | Sections either side of an avenue, chapel roundabout, loop road         |
  | Garden lake     | Eternal Garden           | Sections around a lake with a gazebo island, footbridge and ring road   |
  | Floral terraces | Batangas Floral Garden   | Staggered rows on a winding road lined with flowerbeds, fountain plaza  |
  | Municipal grid  | Batangas Public Cemetery | Walled grid of lanes, apartment-niche walls, small chapel by the gate   |

  Other cemeteries get a style from their name (e.g. "public" → grid), then
  from a hash of the id. Sections created with the grid builder appear
  automatically; plots with a missing or duplicate row/column go in extra
  rows under their section instead of being hidden.

  Every park has a perimeter wall with piers, open only at the main entrance
  (`src/features/site-map/site-wall.ts`). The entrance has two tall pillars,
  iron gates swung open, and a board between the pillars carrying the
  cemetery's name; in both views the entrance label shows the name too.
- **3D view (default)**: a lit 3D scene (three.js, loaded on demand) with an
  atmospheric sky, sun shadows, sky reflections on water, distance haze and
  hills. Occupied plots carry headstones by plot type (flat markers, upright
  slabs, crosses), with flowers on some; trees, hedges, the chapel, fountain,
  gazebo, niche walls, parked cars, the perimeter wall and the entrance arch
  with its name board are modelled. The floating name label over the gate
  steps aside once you are close enough to read the board. Drag to
  pan, right-drag or two fingers to rotate, scroll or pinch to zoom toward
  the cursor; the **tilt** button looks straight down. Clicking a plot selects
  it (white frame + pin); hovering shows its number and status.

  The home view fits the whole park to the actual screen (projecting its
  corners for the real aspect ratio) and re-fits on resize until you move
  the camera. On portrait screens it tilts steeper, and a park wider than it
  is deep turns a quarter so its long side runs up the screen (sections top
  to bottom, gate on the left). Labels stay inside the screen; when two would
  overlap, the cemetery name wins, then sections, then landmarks.

  Performance (`site-quality.ts`): the sky is rendered once into a cube that
  is both backdrop and reflections; the distant hills are one mesh; trees,
  headstones and plots are instanced. Phones, tablets and low-memory devices
  (coarse pointer, screen under 600 px, ≤ 4 GB or ≤ 2 cores) get a lighter
  scene with the same layout: pixel ratio capped at 1.5, 1024 px shadows,
  simpler three-to-four-clump trees and no tree shadows outside the wall
  (about 80% fewer triangles). If the browser drops the WebGL context (phones
  do in the background), the scene rebuilds when it returns, keeping the
  camera where it was.
- **2D view**: the same plan as a flat aerial drawing (crisp on low-end
  devices, and the fallback when WebGL isn't available). Plot numbers appear
  once cells are big enough to read. The 3D/2D choice is remembered per
  browser. The compact (phone) map skips the hidden flat copy that the
  overview inset and details crop use, since it shows neither.
- Both views: search by plot number or holder name (flies to the plot),
  **Status / Plot type / Aerial** layers, keyboard control (arrows pan, `+` /
  `-` zoom, `0` shows the whole cemetery, `Esc` clears the selection), a
  legend with live counts whose status chips toggle the status filter, an
  **Overview** inset showing the area in view (click to move), full screen,
  and dimming (not hiding) of plots outside the filters. Status edits never
  reset the camera; switching cemetery re-frames it. Scenery is seeded by the
  cemetery id, so trees and cars stay put between visits.

### Filters panel (`MapFiltersPanel`)

Section dropdown, **status** and **plot type** checkboxes with live counts
(counts follow the section filter), and quick actions: **Locate plot** (focuses
the map search), **Next available** (selects and flies to the next Available
plot that passes the filters), **Clear filters**, and **Reset view**.

### Details panel (`PlotDetailsCard`)

When a plot is selected: a live crop of the map around the plot, its status,
cemetery, type, size, price, group, who it is reserved for, and — if a
reservation exists — its number and information-checking badge.

- **Set status** applies a status immediately (`PATCH /plots/:id`). Choosing
  **Available** also clears `reserved_for`, so a freed plot can be reserved
  again. The store updates in place, so the map, KPIs, counts and list follow.
- The main action fits the plot's state: **Reserve this plot** (Available —
  opens the create-reservation form prefilled), **Review request** + **View
  booking** (Waiting for Checking, or a reservation not yet `Verified`), or
  **View reservation** (Reserved/Occupied).
- **Map** flies to the plot, **Edit** opens the plot edit dialog (type,
  category, size, price, status, reserved-for), **Delete** deletes it after
  confirmation (`DELETE /plots/:id`; reserved or occupied plots are rejected by
  the API and must be freed first).

The reservation dialog is shared with the Overview page
(`src/features/shared/reservation-review-modal.tsx`).

### Plot grid builder (`PlotGridBuilderModal`)

A bulk alternative to the single **Add Plot** quick action. The admin describes
a rectangular block and previews it before creating anything:

- **Cemetery**, **Sections** (comma-separated, e.g. `A, B, C`), **Rows**,
  **Columns**, **Start row** and **Start column**.
- Rows × columns also sets the parcel's shape on the site plan: 3 × 3 is a
  square, 4 × 8 a wide rectangle, and 10 × 10 a large square.
- Shared **type**, **category**, **status**, **size** and **price** for every
  generated plot.
- The plot number and id use the same scheme as the single Add Plot action
  (`A-101`, id `<cemetery>-A-1-1`), so a grid extension lines up with existing
  records.
- The live preview colors new cells teal and cells that already exist grey, and
  reports how many will be created vs. skipped.
- Cells that already exist are skipped (`onConflictDoNothing`), so re-running a
  block or extending a section is safe. A request is capped at 500 plots.
- On success the new rows are appended to the staff store, so the map, KPIs and
  plot register update immediately; a dismissible banner reports the count.

### Details panel (`PlotDetailsCard`)

Shown next to the map (left column). When a plot is selected it displays its
number, section, type, category, group, size, price, and status; otherwise it
prompts the user to click a plot. If a reservation exists for the plot, the panel also shows its
number and information-checking badge, and the action buttons become live:

- **Reserve Plot** (Available) opens the create-reservation form with the plot
  and cemetery prefilled.
- **View Reservation** (Reserved/Occupied) opens the reservation record dialog.
- **Review Request** (Waiting for Checking, or any reservation not yet
  `Verified`) opens the same dialog in information-checking mode, where staff
  can set the reservation status and verification result.
- **View Details** always opens the plot edit dialog for type, category, size,
  price, status, and reserved-for changes.

The reservation dialog is shared with the Overview page
(`src/features/shared/reservation-review-modal.tsx`). Saving calls
`PATCH /reservations/:id`, mirrors the updated row into the store, and refreshes
the map, details panel, and Overview tables without a reload.

### List view (`PlotListView`)

The same filtered plots as a scrollable table (plot number, section, type,
category, group, size, price, status) for people who prefer rows over the map.

## Data

Plots and cemeteries come from the shared staff store (`/plots`, `/cemeteries`
endpoints, staff-guarded). The grid builder posts to `POST /plots/grid`
(staff-guarded) and receives `{ created, skipped }`. Grouping and category
changes use `PATCH /plots/group` and `PATCH /plots/:id`.

The mobile [client portal](client-portal.md) reads the same plots through
`GET /client/plots?scope=all` and renders the same aerial map, so an admin
layout is immediately visible to families. The same endpoint without `scope=all`
still returns Available plots only, which is what the portal's list view uses.
