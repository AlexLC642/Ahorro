---
name: Grupo de Ahorro
description: Offline savings-group ledger where each Friday meeting is one pass of the loom and the year is woven thread by thread.
colors:
  anil-900: "#1b1a41"
  anil-800: "#262457"
  anil-700: "#302c72"
  anil-600: "#3d3986"
  anil-300: "#948fcd"
  anil-200: "#bdbae3"
  anil-100: "#dedcf1"
  anil-50: "#eeedf8"
  grana-800: "#8a1d23"
  grana-700: "#b3262d"
  grana-100: "#f6d2d3"
  grana-50: "#fcecec"
  jade-800: "#0b5440"
  jade-700: "#0f6e52"
  jade-100: "#c8e6d9"
  jade-50: "#e7f3ee"
  maiz-900: "#3a2900"
  maiz-700: "#8a5b00"
  maiz-500: "#dc9511"
  maiz-400: "#f2ab1b"
  maiz-200: "#f8d684"
  maiz-100: "#fbe8b6"
  maiz-50: "#fdf6e3"
  mora-700: "#5b2a6e"
  mora-300: "#c99bd8"
  manta: "#f1f0ec"
  white: "#ffffff"
  gray-900: "#1d1c22"
  gray-800: "#2d2b28"
  gray-700: "#44413c"
  gray-600: "#57544e"
  gray-500: "#6f6b64"
  gray-400: "#9d9990"
  gray-300: "#cdcac2"
  gray-200: "#e3e1db"
  gray-100: "#efeeea"
  gray-50: "#f7f6f3"
typography:
  display:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "40px"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 78"
  headline:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.25
    fontVariation: "'wdth' 78"
  numeral:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "'tnum' 1"
    fontVariation: "'wdth' 78"
  numeral-entry:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "64px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "'tnum' 1"
    fontVariation: "'wdth' 78"
  title:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'tnum' 1"
  body-sm:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "'tnum' 1"
  label:
    fontFamily: "'Archivo Variable', system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: "'tnum' 1"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
spacing:
  hairline: "1px"
  cell: "4px"
  sm: "8px"
  md: "16px"
  panel: "20px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.anil-700}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.anil-800}"
  button-primary-active:
    backgroundColor: "{colors.anil-900}"
  button-primary-large:
    backgroundColor: "{colors.anil-700}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "52px"
  button-secondary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.gray-900}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.gray-50}"
  button-danger:
    backgroundColor: "{colors.grana-700}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-danger-hover:
    backgroundColor: "{colors.grana-800}"
  button-soft:
    backgroundColor: "{colors.anil-50}"
    textColor: "{colors.anil-800}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-soft-hover:
    backgroundColor: "{colors.anil-100}"
  button-ghost:
    textColor: "{colors.gray-600}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-ghost-hover:
    backgroundColor: "{colors.gray-100}"
    textColor: "{colors.gray-900}"
  button-band-primary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.anil-800}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "52px"
  band-inicio:
    backgroundColor: "{colors.anil-800}"
    textColor: "{colors.white}"
    typography: "{typography.display}"
  band-cobro:
    backgroundColor: "{colors.grana-700}"
    textColor: "{colors.white}"
    typography: "{typography.display}"
  band-personas:
    backgroundColor: "{colors.jade-700}"
    textColor: "{colors.white}"
    typography: "{typography.display}"
  band-prestamos:
    backgroundColor: "{colors.maiz-400}"
    textColor: "{colors.maiz-900}"
    typography: "{typography.display}"
  band-reportes:
    backgroundColor: "{colors.mora-700}"
    textColor: "{colors.white}"
    typography: "{typography.display}"
  band-ajustes:
    backgroundColor: "{colors.gray-800}"
    textColor: "{colors.white}"
    typography: "{typography.display}"
  panel:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "20px"
  ledger-cell:
    backgroundColor: "{colors.white}"
    textColor: "{colors.gray-900}"
    typography: "{typography.numeral}"
    padding: "16px 20px"
  input:
    backgroundColor: "{colors.white}"
    textColor: "{colors.gray-900}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "48px"
  input-libreta:
    backgroundColor: "{colors.white}"
    textColor: "{colors.gray-900}"
    typography: "{typography.numeral-entry}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "96px"
  badge-resolved:
    backgroundColor: "{colors.jade-700}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  badge-attention:
    backgroundColor: "{colors.grana-50}"
    textColor: "{colors.grana-800}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  badge-pending:
    backgroundColor: "{colors.maiz-50}"
    textColor: "{colors.maiz-900}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  badge-neutral:
    textColor: "{colors.gray-600}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  badge-info:
    backgroundColor: "{colors.anil-50}"
    textColor: "{colors.anil-800}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  thread-cell-present:
    backgroundColor: "{colors.grana-700}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: "36px"
  thread-cell-missing:
    textColor: "{colors.gray-600}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: "36px"
  segmented-track:
    backgroundColor: "{colors.gray-200}"
    rounded: "{rounded.md}"
    padding: "4px"
  segmented-option-active:
    backgroundColor: "{colors.white}"
    textColor: "{colors.gray-900}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
  nav-sidebar:
    backgroundColor: "{colors.anil-900}"
    textColor: "{colors.anil-100}"
    width: "256px"
  nav-tabbar:
    backgroundColor: "{colors.white}"
    textColor: "{colors.gray-500}"
    height: "64px"
  nav-tabbar-active:
    textColor: "{colors.gray-900}"
  modal:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "24px"
  toast:
    backgroundColor: "{colors.anil-900}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "12px 16px 12px 12px"
  avatar-admin:
    backgroundColor: "{colors.grana-700}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    size: "36px"
  avatar-cobrador:
    backgroundColor: "{colors.maiz-400}"
    textColor: "{colors.maiz-900}"
    rounded: "{rounded.md}"
    size: "36px"
  pin-key:
    backgroundColor: "{colors.gray-100}"
    textColor: "{colors.gray-900}"
    rounded: "{rounded.md}"
    height: "60px"
---

# Design System: Grupo de Ahorro

## Overview

**Creative North Star: "Telar del grupo" (the group's backstrap loom)**

The app is a piece of cloth the group weaves together. Each Friday meeting is one pass of the loom; the cycle is a warp of fifty-odd threads filled in, week by week, with the savings actually collected. Color behaves like dyed thread: a section owns one color whole and lays it down as a solid band across the top of its screen, closed by a woven diamond selvage. Everything below the band is plain cotton ground and white panels, so the numbers people sign off on read like a paper ledger rather than a dashboard.

The interface is dense where the work is dense (the Friday collection, the ledger of figures, the paper-style tables) and generous where people of every comfort level must act (48px fields, 44px and 52px buttons, a 96px libreta entry, a 60px PIN keypad). One typeface, Archivo, carries everything: condensed for band titles and big numerals, normal width for the interface, tabular figures throughout. State is never told by color alone; it is told by the form of the thread (filled, dashed, solid outline, struck through) and always named in text.

The world explicitly refuses the fintech default of separate white KPI cards with a single green accent: the figures sit in one ruled ledger row, and the old emerald accent was replaced by añil.

**Key Characteristics:**
- Whole-region section color: añil (Inicio and shell), grana (Cobro), jade (Personas and Libreta), maíz with dark ink (Caja Chica), dark maíz `maiz-700` with white ink (Caja Grande), mora (Reportes), carbón (Ajustes).
- A 12px diamond selvage ("orilla") closes every band and frames the access screen, never inside content.
- Cotton ground (manta) with flat white panels, 1px warm-gray borders and crisp 6px corners.
- One face (Archivo Variable) at two widths; tabular figures on the whole page.
- State by thread form plus text: filled = done or present, dashed = pending or missing, solid outline = attention, struck = did not happen.
- Short, functional motion; the one expressive moment is the cycle cloth weaving itself up from the bottom on Inicio.

## Colors

A dyed-thread palette of five saturated Guatemalan textile hues over warm, cotton-tinted grays; each hue is a section's identity, and añil also carries every primary action.

### Primary
- **Añil (indigo)** (#302c72, `anil-700`): every primary button, links ("Ver historial", "Ver caja"), the checkbox accent and the 6px top edge of modals. Deeper añil (#262457, `anil-800`) is the Inicio band; the deepest (#1b1a41, `anil-900`) is the shell itself: desktop sidebar, mobile header, access screen, toast and modal scrim (at 40%). `anil-600` (#3d3986) is the focus color. The light steps (`anil-50` to `anil-300`) are soft buttons, info notices, the "Activo" badge, and the sidebar's secondary text and icons.

### Secondary
- **Grana (cochineal red)** (#b3262d, `grana-700`): the Cobro band, the danger button, the admin avatar, the access card's top edge and the filled PIN rhombus. It is also the color of a thread that has been woven: arrival cells, the "Vino" mark in a libreta, and the weft of the cycle cloth (alternating with `grana-800`, #8a1d23, in 4px picks). `grana-50`/`grana-100` tint attention badges and error notices; `grana-700` text carries field errors and negative balances.

### Tertiary
- **Maíz (corn yellow)** (#f2ab1b, `maiz-400`): the Caja Chica band, the diamonds of most selvages, "today" on the cycle cloth (with `maiz-500` picks), the cobrador avatar, the loading bar and the selected thread-cell ring. Text on maíz is always dark ink `maiz-900` (#3a2900), never white. `maiz-700` (#8a5b00) is warning text ("tarde"); `maiz-50`/`maiz-200` tint pending badges, warning notices and the install strip; `maiz-200` is the text-selection color.
- **Jade** (#0f6e52, `jade-700`): the Personas and Libreta band and the filled "resolved" badge (Pagado, Pagada, Hoy). `jade-50`/`jade-100`/`jade-800` form the success notice.
- **Mora (blackberry)** (#5b2a6e, `mora-700`): the Reportes band only; `mora-300` is its marker in the añil sidebar where `mora-700` would disappear.

### Neutral
- **Manta (raw cotton)** (#f1f0ec): the page ground under all content.
- **White** (#ffffff): panels, ledger cells, inputs, modals, the mobile tab bar.
- **Carbón** (`gray-800`, #2d2b28): the Ajustes band.
- **Ink** (`gray-900`, #1d1c22): body text, figures, the 2px total rule under a column of numbers.
- **Warm grays** (`gray-50` to `gray-700`): `gray-600`/`gray-500` secondary text and captions, `gray-400` dashed "missing" outlines, `gray-300` input and table-header borders, `gray-200` default border and ledger hairlines, `gray-100` row dividers and PIN keys, `gray-50` hover rows and data wells.

### Named Rules

**The Whole-Region Rule.** A section's color is laid down as one solid band at the top of its screen, edge to edge of the content column. Inside content, the section hue appears only as small thread marks (arrival cells, the sidebar rhombus, the 3px tab thread), never as card fills, accent stripes or tinted panels.

**The Selvage Rule.** The diamond orilla edges a band: the bottom of every section band, the top and bottom of the access screen. Diamonds take the contrasting thread (grana on añil and maíz, maíz on grana, jade, mora and carbón). The orilla never appears inside content.

**The Añil Action Rule.** Primary actions are añil on every screen, including on the maíz band. On a dark band the primary inverts to a white button whose label takes the band color, and the secondary becomes a transparent button with a 45% white ring.

## Typography

**Display Font:** Archivo Variable (with system-ui, Segoe UI, Roboto, Helvetica Neue, Arial)
**Body Font:** Archivo Variable (same stack)

**Character:** One sturdy grotesque at two widths. Condensed (width axis 78%) is the woven-band voice for titles and big numerals; normal width keeps the working interface plain and legible. Every digit on the page is tabular so columns of quetzales align like the paper listado.

### Hierarchy
- **Display** (700, 34px on phones and 40px from 640px, line-height 1.02, -0.01em, condensed, balanced wrap): the band title of every screen (greeting on Inicio, meeting date on Cobro, section name elsewhere) and, at 32px, the group name on the access screen.
- **Headline** (700, 24px, 1.25, condensed): modal titles; 26px on the access card ("¿Quién entra?", "Bienvenido").
- **Numeral** (700, 28px, line-height 1, condensed, tabular): ledger figures; the same drawing at 24px (cloth total), 26px (total recibido), 28px (large money field, PIN keys) and 30px ("Han llegado" count).
- **Numeral entry** (700, 64px, condensed, tabular): the libreta number field at the center of Cobro; 28px when searching by name.
- **Title** (600, 17px): panel titles and the names in lists.
- **Body** (400, 17px, base size of the page): running text and every input value. **Body small** (15px) is the workhorse for UI text: buttons, band descriptions, field labels, list rows, tables, notices.
- **Label** (13px; 600 for badges and thread-cell numbers, 400 for captions, timestamps and ledger details): ledger labels sit at 14px; table headers at 13px semibold `gray-600`.

### Named Rules

**The One Face Rule.** Archivo is the only typeface. Emphasis comes from width (condensed), weight (600/700) and size, never from a second family.

**The Tabular Rule.** Tabular figures are set on the body and stay on everywhere; money is right-aligned in tables and lists so decimals line up.

## Layout

At 1024px and up the shell is a fixed 256px añil sidebar on the left and a content column capped at 1152px, centered, with 40px side gutters and 36px top padding. Below 1024px the sidebar becomes a sticky 56px añil header (brand plus account avatar) and a fixed 64px white tab bar at the bottom (plus the safe-area inset); content gutters are 16px on phones and 24px from 640px, and fixed elements such as toasts sit 12px above the tab bar.

Each screen opens with its band, pulled up under the shell so it meets the header, bleeding to the full width of the content column, with 28px (40px desktop) above the title and 36px below it before the selvage. Band actions sit at the band's right on wide screens and wrap beneath the title on phones.

Below the band the rhythm is a 24px vertical stack of full-width blocks. Two-column areas (Inicio's Pendientes and Actividad) split at 1024px with 24px gaps; Cobro uses a main column plus a 340px sticky side column with 20px gaps. The ledger row is 2 columns on phones and 4 from 1024px, joined by 1px hairlines rather than gaps. Arrival cells auto-fill at a 36px minimum with 4px gaps. Panels pad 16px on phones and 20px from 640px. Every touch target is at least 40px and most are 44px or more.

Print hides all navigation, removes panel borders and padding, and lets tables run full width on white.

## Elevation & Depth

The cloth is flat. Panels rest on the manta ground with a 1px `gray-200` border and no shadow; hierarchy comes from the color band, the ground-to-white step and ruled lines. Shadows appear only on things that float above the cloth, and they are tinted with the shell's deep añil rather than neutral black.

### Shadow Vocabulary
- **Sheet** (`box-shadow: 0 16px 48px -12px rgba(27,26,65,0.35)`): modals and bottom sheets.
- **Toast** (`box-shadow: 0 10px 30px -8px rgba(27,26,65,0.5)`): the confirmation toast and the floating save bar in a person's collection panel.
- **Access card** (`box-shadow: 0 24px 60px -20px rgba(0,0,0,0.55)`): the white card floating on the añil access screen.
- **Lifted thread** (`box-shadow: 0 8px 14px -6px rgba(27,26,65,0.55)`): the selected thread of the cycle cloth, raised 6px.
- **Selected segment** (`box-shadow: 0 1px 2px rgba(27,26,65,0.15)`): the active option in a segmented control.

### Named Rules

**The Flat Cloth Rule.** Nothing at rest casts a shadow. A shadow means "this is lifted off the cloth": a dialog, a toast, the access card, a chosen thread.

## Shapes

Corners are crisp, not soft: 6px for panels, buttons, inputs, notices, avatars, PIN keys and the ledger panel; 4px for small marks (badges, thread cells, segmented options, skeleton blocks, the "HOY" tag); 8px only for the top corners of a modal when it rises as a bottom sheet on phones. Avatars are rounded squares, not circles.

The recurring geometry is the rhombus, taken from brocade: the 14 by 12px diamond tile of the selvage, the 10px section marker in the sidebar, the 8px attention mark on a ledger figure, the "today" mark on the cycle cloth and the PIN progress diamonds. Thin rules carry structure: 1px hairlines between ledger cells, 1px `gray-100` row dividers, and a 2px ink rule above any total. Accent edges are drawn as a 6px top border (añil on modals, grana on the access card) or a 3px thread above the active tab.

## Components

### Buttons
Firm and plain, with a slight press.
- **Shape:** crisp corners (6px), semibold label with an optional 16px icon (20px on large).
- **Primary:** añil-700 with white text, 44px tall with 16px side padding; **large** is 52px tall with 24px padding and a 17px label.
- **Hover / Focus / Active:** hover deepens to añil-800, active to añil-900 and scales to 98%; focus is the global 2px añil-600 outline offset 2px (white on bands). Disabled drops to 40% opacity; loading swaps the icon for a spinner at 70%.
- **Secondary:** white with ink text and a 1px inset `gray-300` ring; hover `gray-50`. **Danger:** grana-700, hover grana-800. **Soft:** añil-50 with añil-800 text. **Ghost:** `gray-600` text, hover `gray-100`. **Icon button:** 40px square, `gray-500` icon, hover `gray-100`.
- **On a band:** dark bands invert primary to white with band-colored text (hover `maiz-50`) and secondary to transparent with a 45% white ring; on the maíz band secondary becomes 55% white with a dark-ink ring and primary stays añil.

### Status badges (Insignia)
- **Style:** 4px corners, 1px border, 13px semibold, 2px by 8px, always a word.
- **State by form:** **resolved** is filled jade-700 with white text (Pagado, Pagada, Hoy); **attention** is a solid grana-700 outline on grana-50 (Atrasado, Retirado, an unpaid fine); **pending/warning** is a dashed maiz-500 outline on maiz-50 (Plazo vencido, Movida); **neutral** is a dashed `gray-400` outline with no fill (Reestructurado); **info** is añil-50 with añil-200 border (Activo, Al día).
- In libreta tables the same grammar marks attendance: filled grana "Vino"/"Tarde" with an icon, dashed "Pendiente", solid-outline struck-through "Faltó".

### Panels (Tarjeta)
- **Corner Style:** 6px.
- **Background:** white on manta.
- **Shadow Strategy:** none (Flat Cloth Rule).
- **Border:** 1px `gray-200`.
- **Internal Padding:** 16px, 20px from 640px; title row 17px semibold with an optional `gray-400` icon and a right-side action, 16px above the content. A 3px maíz loading bar can run along the top edge.

### Ledger row (Cifras)
The group's totals as one ruled panel, like the totals line of the paper listado. Cells are white, 16px by 20px, separated by 1px `gray-200` hairlines inside a single 6px panel. Each cell: 14px `gray-600` label, a 28px condensed bold tabular figure, an optional 13px detail line. A negative or overdue figure turns grana-700 and gains an 8px grana rhombus before its label, so attention never rests on color alone. Cells that navigate become buttons with a `gray-50` hover.

### Inputs / Fields
- **Style:** 48px tall, white, 1px `gray-300` border, 6px corners, 12px side padding, 17px text, `gray-500` placeholder, grana caret. Labels sit above at 15px medium `gray-800`; help text 14px `gray-500`; errors replace help in grana-700.
- **Focus:** border shifts to añil-600 with a 3px añil-600 ring at 20%.
- **Money (EntradaQ):** a fixed "Q" prefix in `gray-500`; the large variant is 60px tall with a 28px condensed bold figure.
- **Libreta entry:** the Cobro hero field, 96px tall, 2px `gray-300` border, 64px condensed bold centered digits, a 4px añil ring at 15% on focus.
- **Checkbox row (Casilla):** unchecked is a dashed `gray-300` outline on white; checked becomes a solid añil-600 outline on añil-50.
- **On a band:** selects become translucent white (14% on dark bands, 55% on maíz) with inherited text.

### Segmented control
A `gray-200` (70%) track with 4px padding and 6px corners holding 15px semibold options; the active option is a white 4px-corner tile with the selected-segment shadow. Counts ride in small pills, grana-700 when they flag a problem. Used for filters and sub-views instead of dropdowns.

### Notices (Aviso)
Tinted panels with a 1px border, 6px corners, 14px by 12px padding, 15px text and an 18px leading icon: info añil, warning maíz, error grana, success jade (each a 50 fill, a 100/200 border and an 800/900 ink).

### Navigation
- **Desktop sidebar:** añil-900, 256px. Brand row (app icon plus the group name in 19px condensed bold white). Items are 15px medium `anil-100` with `anil-300` icons, 6px corners; hover 5% white; active 10% white with white text and a 10px rhombus in the section's marker color at the right edge. Two groups ("General", "Administración") headed by 12px semibold uppercase `anil-300` labels with 0.08em tracking. The account button sits at the foot on 7% white.
- **Mobile header:** sticky 56px añil-900 bar with the brand and the account avatar; an offline icon appears when there is no connection.
- **Bottom tab bar:** white, 1px `gray-200` top border, five 64px tabs with a 22px icon over a 12px semibold label; inactive `gray-500`, active ink with a heavier icon stroke and a 3px thread of the section color across the top of the tab.

### Section band (Encabezado)
The signature container of every screen: the section's color laid edge to edge, display title in white (dark ink on maíz), a 15px description at 85% opacity, actions to the right, and the 12px diamond selvage along the bottom. The section-to-color map lives in one place; screens never choose band colors themselves.

### Cycle cloth (Tela del ciclo)
Inicio's signature. A white panel holding one warp thread per meeting of the cycle: a 1px vertical line (`gray-300` past, `gray-200` future, `gray-600` selected). Saved money is woven up from the bottom as a weft block whose height is exactly proportional to that meeting's savings against a round guide value; the weft is striped in 4px picks of grana-700 and grana-800, offset half a step on alternate threads so it reads as cloth. Today's weft is maíz, or a maíz rhombus if nothing is in yet; a past meeting with no records shows a dashed stub. Hovering, focusing or tapping a thread lifts it 6px with the lifted-thread shadow and reads its date, amount and arrivals in a live line above. On load the weft scales up from the bottom in 0.55s (cubic-bezier(0.16, 1, 0.3, 1)), staggered 14ms per thread up to 600ms. Month initials run beneath, every other month on phones.

### Day list (Lista del día)
Cobro's attendance is a ruled table under the libreta entry, ordered like the paper listado: No · Nombre · Hora · Ahorro · Multa · Préstamos · Total (· Cobró on very wide screens). Each libreta number is a 32px thread cell: filled grana-700 = arrived, dashed `gray-400` = missing (with a dashed "Falta" badge). Tabs Todos / Llegaron / Faltan with counts, a search by number or name, and an order toggle (Por número / Por llegada). The table lives in a fixed-height box (min(62vh, 34rem)) with an always-visible themed scrollbar, a sticky header and a sticky totals row, so hundreds of members never push the page. On phones the hour moves under the name and only Ahorro stays as a column. The side column keeps only the day summary (count with a woven progress bar, the 2px total rule, a breakdown by Ahorro / Multas / Caja Grande / Caja Chica, cash available, close day).

### Modal
A white sheet with a 6px añil-700 top edge over a 40% añil-900 scrim. On phones it rises from the bottom (8px top corners, 0.22s rise and scale-in); from 640px it centers with 6px corners, 512px wide by default. Title in 24px condensed bold with a close icon button; Escape closes.

### Access screen
"La libreta abierta": entering is opening the group's passbook on the cloth. Full-screen añil-900 ground drawn as the loom's warp (1px white threads at 4% every 16px), crossed edge to edge by one woven band (picks of grana, maíz, añil-600, jade, mora between two maíz-on-grana selvages) that weaves once on load pick by pick, like the shuttle: each pick is a clip-path wipe (0.9s, cubic-bezier(0.22, 1, 0.36, 1)) entering from alternating sides, 70ms apart.
- **Desktop (from 1024px):** an open libreta (920px wide, 1000px from 1440px) lies across the band's middle. Its cover is the band's own grana cloth (`.forro`: grana-700 with a 1px dark pick every 4px) showing as a 12px frame, with the access-card shadow; the spine between the pages is stitched with 9px grana dashes (`.lomo`). Pages are flat paper with 2px corners and a fixed 600px height (548px on screens 800px tall or less), so steps never resize the book. Left page (gray-50): app icon, the group name in 56px condensed añil-900 (48px on short screens), the long date, then at the foot a ruled entry "Próxima reunión" (28px condensed date, "en 5 días · cobro de 14:00 a 16:00"), the cycle as a row of warp threads (past grana, current maíz and wider, future half-height gray-300) with "Semana N de M", and the offline note. On first use the left page instead lists the four setup steps as ruled lines numbered in grana. No money or member data appears before login. Right page (white): the step content over ledger rules every 64px (`.renglones`) that run to the foot of the page.
- **Load:** the libreta rises in at 0.3s (0.4s); it starts closed, its left half folded over the right showing the cover with a white label (icon, group name, "Ciclo AAAA"), and at 0.75s the cover swings open on the spine (rotateY 180° → 0, 0.95s, the same curve). This is the screen's single authored moment.
- **Phones and tablets (below 1024px):** only the right page, framed by an 8px cover with the stitched spine along its left edge. Above it the left page is summarized (icon, 40px group name, date, next meeting, "Funciona sin internet"), and the band, drawn at 45% pick height, crosses whole between that summary and the page. The page follows its content's height (250ms) when the step changes.
- Each step (choose user ↔ PIN) enters 8px from the side it advances toward with a 3px blur. Users are 64px ruled lines: a 44px rounded-square avatar, name and role, a "Huella" info badge when the device has biometrics, and a chevron that slides 2px on hover. With no active users the page offers loading a backup that has users. The PIN is shown as six rhombuses: filled grana as digits are typed (each grows in from 40%), solid `gray-400` outlines for the four required, dashed `gray-300` for the two optional. A wrong PIN marks the typed rhombuses as attention (grana outline on grana-50), shakes the row (6px, 6px, 4px over 280ms), clears it, and states the remaining attempts in grana after a grana rhombus. A right PIN turns the rhombuses jade one after another (40ms apart) under "PIN correcto, entrando…" for 420ms before the app opens. Keys are `gray-100` tiles (56px on phones, 60px on desktop, 52px on screens 800px tall or less) with 28px condensed digits; a physical keystroke lights the matching key in añil-100. Five wrong PINs lock that user for 30 seconds, stored on the device so a reload does not clear it. Every access motion is dropped under reduced-motion preferences, and the success and error holds shrink to zero.

### Feedback and loading
- **Toast:** añil-900, white 15px medium text with a maíz check icon, 6px corners, rising 12px in 0.25s above the tab bar.
- **Loading bar:** 3px maíz-100 track with a maíz-400 segment sliding across every 1.1s; the global bar appears only after 150ms of work.
- **Skeleton:** `gray-200` blocks with 4px corners pulsing every 1.4s, shaped like the page (title, ledger row, list).
- **Route entry:** each screen fades in and rises 6px in 0.2s. All motion collapses to near-instant under reduced-motion preferences.

## Do's and Don'ts

### Do:
- **Do** take every band color, selvage color and nav marker from the single section map; Inicio is añil-800, Cobro grana-700, Personas and Libreta jade-700, Caja Chica (`/prestamos/chica`) maiz-400 with maiz-900 ink, Caja Grande (`/prestamos/grande`) maiz-700 with white ink and a maiz-200 nav marker, Reportes mora-700, Ajustes gray-800.
- **Do** close every band with the 12px diamond selvage in the contrasting thread.
- **Do** put the group's figures in one ruled ledger row (1px hairlines, 28px condensed tabular figures) rather than separate cards.
- **Do** state status by thread form and a word together: filled for done or present, dashed for pending or missing, solid outline for attention, struck through for did-not-happen.
- **Do** mark attention with a grana rhombus in addition to grana text.
- **Do** use Archivo condensed (width 78%) for band titles, modal titles and any number meant to be read at a glance; normal width for everything else.
- **Do** keep panels flat (white, 1px `gray-200`, 6px corners) and reserve the añil-tinted shadows for floating layers.
- **Do** keep fields at 48px, buttons at 44px (52px for the main action of a screen) and body text at 17px.
- **Do** end any column of money with a 2px ink rule above the total, as on the paper listado.

### Don't:
- **Don't** fill cards, stripes or panel backgrounds with a section color inside content; the color belongs to the band.
- **Don't** place the diamond selvage inside content or use it as a divider between panels.
- **Don't** introduce a second typeface or a non-tabular figure style.
- **Don't** signal state by color alone; every colored state also has a shape and a word.
- **Don't** use Tailwind's default palettes (red, amber, sky, emerald) for meaning; errors and overdue are grana, warnings are maíz-700 text or maíz tints, information is añil.
- **Don't** put white text on maíz; maíz always takes maiz-900 ink.
- **Don't** round marks into circles or pills; avatars are rounded squares and markers are rhombuses.
- **Don't** add drop shadows to resting panels or give the cloth neutral gray shadows.
- **Don't** set content labels in uppercase with wide tracking; the sidebar group labels are the only uppercase text and they label navigation, not content.
