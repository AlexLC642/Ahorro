# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Installable PWA, used in the browser and installed on phones. Mobile web stays `web`.)

## Users

- **Cobrador/a**: a member of a savings group in Guatemala who runs the Friday meeting: registers who arrived, collects weekly savings, fines, loan interest and payments, gives loans and enrolls new members. Works fast while people queue in front of them.
- **Administrador/a**: leads the group. Does everything the cobrador does plus reports, cash book, year-end closing and distribution, corrections and deletions, settings, the meeting calendar and app users.
- Comfort with technology is **mixed**: some use phones every day, others barely. The interface must work for both without feeling childish.
- Group members (ahorradoras/es) do not use the app; they are identified by their **libreta number** (the paper passbook number is the person's ID).

## Product Purpose

Replace the paper libreta + Excel listado for a rotating savings and loan group: weekly savings, two loan funds (Caja Chica and Caja Grande), fines, raffle, and the year-end closing where the pooled earnings are split. Success: the Friday collection is fast and error-free, every quetzal is traceable to a person and to who registered it, and anyone can see how the group is doing at a glance.

## Positioning

Built around the group's own paper rules and vocabulary (libreta, listado, caja chica, caja grande, rifa, multa, cierre y reparto) rather than generic accounting. Works fully offline on the meeting's own device.

## Operating Context

- Meetings every Friday 2:00–3:00 pm, sometimes moved for holidays; may happen without internet or power.
- Devices: **mixed** — collection on a phone, administration and reports often on a computer; tablets possible.
- Core flow at the meeting: type libreta number → Enter → savings amount → Enter, with pending fines, interest and loan payments shown on the same screen.
- Outputs people hand around: weekly listado, monthly/cycle reports, closing/distribution, per-libreta statements, history — all as PDF and Excel.
- Data lives only on the device; weekly JSON backups are the safety net.

## Capabilities and Constraints

- Currency: quetzales (Q). Language: Spanish (Guatemala), formal "usted".
- Local users with name + PIN (4–6 digits) or device biometrics; roles **admin** and **cobrador**. A cobrador must never need an admin PIN to give loans.
- Every record stores who registered it; the history shows "Hecho por …". Traceability is a hard requirement.
- Validations on every input; confirmations for unusual situations.
- Group rules (savings Q30–Q200, Q4 caja chica, Q1 rifa, fines, 5% monthly interest, 3-month term, double interest when late, restructuring) live in Settings.
- Stack is fixed: React + TypeScript + Vite + Tailwind v4 + Dexie (IndexedDB), PWA, deployed on Vercel; pnpm only.

## Brand Commitments

None. The user said the current look (green, "Q" coin icon) can change completely. Only the group name (editable in Settings, default "Grupo de Ahorro") is content.

## Evidence on Hand

- Paper libreta PDF and Excel listado in `../AHORRO2026/` (sheet Hoja4: No / Nombres / Ahorro / Préstamos / Intereses / Abono / Caja Chica / Multa).
- No logo, photography, testimonials or brand assets exist. Do not fabricate any.

## Product Principles

1. The Friday collection is sacred: the fewest taps and the clearest feedback win over everything else on that screen.
2. Every quetzal and every action has an owner and a trail.
3. Readable for the least tech-comfortable user, efficient for the most.
4. Works with no internet, no surprises, no data loss.
5. Numbers people sign off on (totals, closing) must be unmistakable on screen and on paper.

## Accessibility & Inclusion

Mixed-age, mixed-literacy users on phones in variable light: generous text size and touch targets, strong contrast, never color alone for state, plain Spanish labels.
