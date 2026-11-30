---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/pages/Acceso.tsx","src/pages/Inicio.tsx","src/pages/Asistencia.tsx","src/components/ui.tsx"]
---

# Surface brief: app completa (acceso, inicio, cobro, personas, préstamos, reportes, ajustes)

Scope: whole authenticated app shell plus the access screen. Visitor mode: **Operate**.
Audience/job: cobrador/a and administrador/a of a Guatemalan savings group, mixed tech comfort, phone at the Friday meeting and computer for administration. Task: register arrivals and payments fast, give loans, see how the group is doing, keep a trail of who did what.
Constraints: PRODUCT.md; offline PWA; Spanish (usted); state never by color alone; generous text and targets.
Memorable moment: the cycle seen as a cloth being woven, one thread per Friday.
Unresolved: none.

## Direction contract

THESIS: Each meeting is one pass of the loom; the group's year is woven thread by thread. Refuses the fintech default of white KPI cards with a single green accent.

OWN-WORLD: Backstrap-loom discipline. Cotton ground (#f1f0ec) and white panels with crisp 6px corners; color owns whole regions as solid woven bands: añil #262457 (shell, Inicio), grana #b3262d (Cobro), jade #0f6e52 (Personas), maíz #f2ab1b with dark ink (Préstamos), mora #5b2a6e (Reportes), carbón (Ajustes). A thin diamond "orilla" selvage edges each band, never inside content. One face, Archivo (condensed width for band titles and big numerals, normal for UI), tabular figures everywhere. State by form: filled thread = paid/present, dashed = pending/absent, struck = void.

STORY: The user lands on Inicio, sees the year as a cloth (woven past Fridays, bare warp ahead, today's thread marked), reads the group's totals as one ledger row, and goes to Cobro, where every libreta is a numbered thread cell that fills as people arrive.

FIRST VIEWPORT: Inicio: añil band with greeting and the meeting itself (today: arrivals with a woven maíz progress bar, received, missing; otherwise the next meeting and its due interest), "Ir al cobro" on the band's right; then one ledger row of four figures (cash, owed by caja, double interest, unpaid fines); then the cycle cloth beside "Para atender"; then one-line recent activity. Cobro: grana band; libreta entry; below it the ordered day list in a scrolling box; right column the day summary only.

FORM: Tejido de telar (backstrap loom bands and thread counting), position 5 of 7 on the grounded list, seed key 29bafe6e. Raises: exact-length threads (from Labanotation), whole-region section color (from the zoo map), one numeral drawing at many scales (from the bitmap specimen), state by line form (from the emission rail).

SIGNATURE INTERACTION: hovering or tapping a thread of the cycle cloth lifts it and reads its date, savings and arrivals; registering an arrival fills that libreta's thread cell with a short weave-in.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
