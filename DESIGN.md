---
name: Fish.app
description: Shared Design annual theme (U2.2)
colors:
  page: '#F5F4F6'
  ink: '#16181A'
  muted: '#54545C'
  selection: '#DCDDF3'
  divider: '#C9C7C4'
  control-border: '#71717B'
  field: '#FFFFFF'
  focus: '#4E46A6'
  error: '#962E22'
  warning: '#77480A'
  success: '#2E634F'
  error-surface: '#F9E6E3'
typography:
  page-title:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '3.25rem'
    fontWeight: 550
    lineHeight: 1.12
    letterSpacing: '-0.04em'
  section-title:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: 'normal'
  headline-amount:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '3.5rem'
    fontWeight: 550
    lineHeight: 1.15
    letterSpacing: '-0.035em'
  body:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '1rem'
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 'normal'
  supporting:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 'normal'
  compact-page-title:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '2rem'
    fontWeight: 550
  compact-section-title:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '1.25rem'
    fontWeight: 600
  detail-heading:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 600
  compact-amount:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '2.25rem'
    fontWeight: 550
  wordmark:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '1.6875rem'
    fontWeight: 700
  compact-wordmark:
    fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif'
    fontSize: '1.4375rem'
    fontWeight: 700
rounded:
  control: '0px'
spacing:
  space-1: '0.25rem'
  space-2: '0.5rem'
  space-3: '0.75rem'
  space-4: '1rem'
  space-5: '1.25rem'
  space-6: '1.5rem'
  space-8: '2rem'
components:
  button-primary:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.field}'
    rounded: '{rounded.control}'
    height: '2.75rem'
    padding: '0 1rem'
  button-outlined:
    backgroundColor: '{colors.page}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    height: '2.75rem'
    padding: '0 1rem'
  input:
    backgroundColor: '{colors.field}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    height: '2.75rem'
    padding: '0.5rem 0.75rem'
  selected-currency:
    backgroundColor: '{colors.selection}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    height: '2.75rem'
    padding: '0.5rem 0.75rem'
---

# Fish.app design system

## Overview

**Creative North Star: "Design annual"**

The owner approved **Design annual** and the fish symbol for the next iteration. The shared Angular shell and theme implement this identity in U2.2. The approved task compositions guide U3 and U4. See the [six approved wireframes and implementation guide](design-system/fish-app/MASTER.md).

The interface should feel like one continuous page. Fine rules align names and amounts. Lilac connects a selected control to the figures it governs. When a user opens Details, the amount stays in its column. Keep the name and [fish symbol](public/fish.svg) together in the header. The symbol is decorative when the name is present.

## Colors

Use near-black text on a light, slightly cool ground. Lilac marks selection, table headers and the compact save area. Underline the active destination and give it a stronger weight. Keep error, warning and success text legible without relying on hue. The [shared palette](design-system/fish-app/MASTER.md#proposed-shared-styles) includes measured contrast pairs. The semantic CSS properties in `src/styles.scss` drive Material, native controls and the charts.

## Typography

Use Helvetica Neue with Helvetica, Arial and sans-serif fallbacks. Give major figures tabular numerals and a smaller currency code on the same baseline. Keep amounts right-aligned within repeated rows. Use regular or medium weight for large figures and stronger weight for labels that distinguish rows. Leave tracking natural in editable fields.

## Layout

Use the full working width for comparisons. Preserve reading order as the layout stacks. At narrow widths move secondary information to Details before compressing an amount. Let long names wrap. Keep the editing area clear of persistent actions and the on-screen keyboard.

## Elevation & Depth

Use spacing and thin dividers between groups. Reserve the stronger rule for a change of section. Use a solid background and a top rule to separate a persistent action area from scrolling content.

## Shapes

Use straight edges for input fields and actions. Use filled ink for the main action and a clear outline for an alternate action. The curved fish silhouette distinguishes the wordmark from the working grid.

## Components

- Filled actions use ink on white-text contrast with a 44 px minimum control height. Outlined actions use an ink boundary and quiet actions are underlined.
- Native fields are white, with a dark gray boundary, 16 px text and no corner radius. Read-only fields use the page color. A field error keeps its description and uses the error color.
- A 3 px violet keyboard outline sits 2 px outside the control. Active navigation uses a 3 px underline. The currency selector and budget views combine a lilac fill with a visible selection underline.
- Table headings use lilac. Actuals use a violet bar alongside the gray hatched planned bar. The trend uses ink and a clear marker. Exact values stay in the table.

## Do's and Don'ts

- Do keep dates, currency and reporting state adjacent to the numbers they qualify.
- Do keep keyboard focus distinct from selection, including on lilac backgrounds.
- Do let errors wrap below the field and expose the field before moving focus.
- Don't rely on color alone, truncate financial figures, animate changes in value or use decorative registration marks in the work area.
- Don't put each allocation or holding in its own card.
