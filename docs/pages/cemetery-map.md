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

- **Generated from the database.** Each section becomes a gravel bed with lawn
  blocks (cells split into blocks of about five, like a surveyed plan); a plot
  sits at its `row` / `column`. Sections are arranged either side of a main
  avenue with a **chapel roundabout** in the middle, a perimeter loop road,
  gravel walks, trees, car parks and the main gate. The number of section
  columns per side is chosen so the park comes out close to the map's shape,
  so 4 large sections and 6 small ones both read well. A section created with
  the grid builder appears automatically. Plots with a missing or duplicate
  row/column are placed in extra rows under their section instead of being
  hidden.
- **Scenery is seeded by the cemetery id**, so trees and parked cars stay in
  the same place on every visit.
- **Zoom and pan:** mouse wheel or trackpad, drag, pinch on touch screens, the
  **+ / −** buttons, or the keyboard (arrow keys pan, `+` / `-` zoom, `0` shows
  the whole cemetery, `Esc` clears the selection). Camera moves are animated
  (and instant with reduced motion). Changing a plot's status never resets the
  view; switching cemetery re-frames it.
- **Level of detail:** plot numbers appear on cells once they are large enough
  to read; occupied plots show a headstone. Section, chapel and entrance labels
  keep a constant on-screen size and shrink to fit their parcel when zoomed out.
- **Search** (top left) finds plots by number or by the name a plot is held
  for, with keyboard-navigable suggestions; picking one selects it and flies
  to it.
- **Layers** (top right): **Status** colours (green Available, blue Reserved,
  red Occupied, yellow Waiting for Checking, grey Unavailable), **Plot type**
  colours (the category colours from `src/lib/plot-category.ts`), or
  **Aerial**, which hides the colours to show the grounds.
- **Legend** (bottom left) shows live counts; on the Status layer each chip
  toggles that status in the filter.
- **Overview** inset (bottom right) shows the whole park and the current view;
  click or drag in it to move.
- **Full screen** button for the map alone.
- Hovering a plot shows its number, status and holder; clicking selects it,
  clicking open ground clears the selection.
- Plots that don't match the filters dim rather than disappear, keeping the
  spatial context.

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
