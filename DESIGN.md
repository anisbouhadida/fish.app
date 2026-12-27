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

## Artwork and image generation

**Art direction: Waterline**

Waterline extends Design annual into a photographic art direction for Fish.app. The approved [sign-in artwork](public/waterline.jpg) is the visual reference for future generated images throughout the app. Use it as an image reference when the generator supports reference images. Preserve its photographic character, palette, tonal range, texture and compositional restraint when changing the subject or crop.

![Approved Waterline artwork, a black betta fish above its reflection on a lilac field](public/waterline.jpg)

### Inspirations and visual character

- **Design annual.** Editorial composition, precise alignment, generous negative space and a limited black and lilac palette carry the existing interface identity into the imagery.
- **Contemporary Japanese graphic design.** The creative direction draws on its restrained composition, striking silhouettes, asymmetric balance and thoughtful use of empty space.
- **Large-format fine-art studio photography.** A single sharply detailed subject, controlled studio lighting and carefully composed negative space give the image the presence of a photographic print.
- **Analog silver gelatin prints.** Deep, near-black tones, restrained silver highlights, soft tonal transitions and the finest visible paper-like grain establish a tactile photographic finish.
- **Couture silk.** The betta's translucent fins evoke dark pleated silk and gossamer fabric, with fine radiating lines and organic folds. Preserve this attention to material and texture in subsequent subjects.
- **Water and optical reflection.** Mirror-like water reflects the subject and naturally fragments its silhouette into fine and broad horizontal streaks. The waterline echoes the horizontal rules and rows of the app. Use this motif where the subject and composition support it.

The quality target is the editorial craft of Awwwards-level art direction, expressed through a single strong image integrated into a usable product.

### Shared art direction for new images

| Element | Direction |
| --- | --- |
| Palette | Cool pale periwinkle lilac close to selection `#DCDDF3`, with the image extending naturally into `#D9D9FB` where needed. Use obsidian black close to ink `#16181A`, charcoal, translucent black and silver highlights. |
| Lighting | Soft, controlled studio backlighting, with clear subject separation and fine detail in the deepest shadows. |
| Texture | Natural, tactile surfaces with visible fine detail, subtle grain and transparent edges where physically appropriate. |
| Composition | One clearly identifiable focal subject in a clean studio field. Give it generous breathing room, an intentional direction of movement or gaze and visually quiet space for adjacent interface content. |
| Reflection | When present, use a level water surface and believable optical distortion. Reflections soften and dissipate with distance. |
| Finish | A restrained, high-resolution duotone photographic art print. Preserve crisp silhouettes and organic contours. |

Select subjects that fit the relevant screen or concept. The betta remains the reference for the visual style. New images may use other subjects, poses and proportions while belonging to the same photographic series.

Generate artwork independently of the interface. Keep text, branding, badges, borders, icons and interface controls in HTML. Avoid crowded scenes, stock-finance imagery, cartoon illustrations, literal oversized logo treatments, mechanical reflections, unrelated colors, exaggerated gradients and digital effects that overwhelm the photographic detail.

### Silk B for application states

Use the [Silk illustrations](design-system/fish-app/first-use/DESIGN.md) in the workspace. They translate the sign-in betta into ink and pale lilac linework. Keep the entire fish and its broken reflection on the page background. The original Waterline photograph stays on sign-in.

| State | Pose | Treatment |
| --- | --- | --- |
| Missing prerequisite | [Still](public/silk-still.webp) | Name what is missing and offer the next useful action. |
| Waiting for a read | [Turn](public/silk-turn.webp) | Announce the request immediately. After 160 ms let an ink stroke follow the fins. |
| Read failed | [Dive](public/silk-dive.webp) | Keep the tail still. Name the affected data and give the user a way to retry. |

Use [SilkState](src/app/shared/silk-state.ts) for one drawing per screen. A failed read takes precedence over a wait, then an empty state. Keep other independently loaded results visible. Use text for validation, pending saves, secondary lists and unavailable values. Leave the artwork out of populated charts and tables. Motion stops after three turns and respects reduced motion.

### Waterline composition

The reference is a square, full-bleed studio image. A single jet-black veiltail betta swims horizontally to the right. Its flowing tail occupies the left side, and its eye faces the sign-in form. The fish occupies approximately 62–68% of the image width. The horizon is about two-thirds down the frame, with a small gap between the fins and the water. The upper area provides uninterrupted lilac space for the wordmark. The reflection fragments across the water below the fish.

On desktop, the artwork fills the left half and the form occupies the right half. The horizon sits near the primary button. Portrait layouts use a banner that preserves the whole fish, its reflection and wordmark clearance. On very short screens, reduce the artwork to maintain access to the form.

The arrival and sign-in ripples follow the existing optical reflection. Keep the fish still and restrict motion to the water. Use the approved timings and a static fallback as documented in the [Waterline implementation guide](design-system/fish-app/MASTER.md#sign-in--waterline).

### Generation workflow

1. Inspect the approved reference and determine the subject, aspect ratio, intended crop and available negative space for the new surface.
2. Include the reference artwork in the generation request and describe the same duotone palette, studio lighting, silver gelatin finish, material detail and restrained composition. Describe the new subject and the direction in which it should face.
3. Generate the artwork at the needed aspect ratio with enough crop clearance for responsive layouts. Preserve the subject and photographic character when extending a crop.
4. Compare the candidate alongside Waterline at the intended display size. Check hue, shadow density, highlight softness, fine detail, subject scale and the amount of negative space. Review desktop and phone crops with surrounding interface content before selecting the asset.
5. Store the selected asset locally in an optimized format and record any intentional variation from this art direction in the relevant design-system page.

### Reusable prompt

> Create a full-bleed fine-art studio photograph for Fish.app, using the approved Waterline artwork as the visual reference. A single [subject], with an intentional [pose or direction], against an uninterrupted pale cool periwinkle lilac studio field close to #DCDDF3. Obsidian black, charcoal and delicate silver highlights. Extremely fine natural material detail, organic contours, subtle paper-like grain, soft controlled studio backlighting and a quiet analog silver gelatin print finish. Contemporary Japanese-inspired editorial composition, with generous negative space and one clear focal point. [Optional: a level mirror-like water surface with an optically believable reflection that fragments into fine horizontal streaks and dissipates into the lilac water.] [Aspect ratio and crop clearance specified for the target surface.] No lettering, borders, branding, interface elements, additional subjects or unrelated colors.

### Original generation prompts

The initial ImageGen prompt established the photographic treatment in a 4:5 composition. The second prompt used that image as its reference to produce the square crop that became the approved Waterline asset. The source below preserves the exact wording for reproducibility.

**Original artwork**

> Produce just one exquisite full-bleed vertical 4:5 fine-art photograph for a luxury design annual. A minimal monochrome black and very light cool lilac duotone photographic art print, large-format detail. Completely empty pale periwinkle lilac (#DCDDF3) studio background with the barest soft paper grain. A SINGLE magnificent jet-black veiltail betta fish in precise side profile, horizontal swimming to the RIGHT across the middle at about 48% height, held just over a mirror-smooth horizontal rippling liquid surface in a poetic surreal studio setup. A strikingly elegant silhouette with a single sharp gleaming dark eye and fiercely detailed tiny obsidian scales with silver highlights. Very long black translucent diaphanous fins and a dramatically extravagant long wide tail trailing toward the left like dark pleated couture silk, winding and flowing with organic undulations, see-through gossamer curled edges and hair-thin radiating lines, suspended in motion. Fish occupies about 86% of frame width. Subject is separated by a tiny gap from the surface below it. At about 65% down the frame a perfectly horizontal waterline, below this an optically real mirror reflection of the black fish delicately fragmented and smeared into fine and thick horizontal black ink streaks by natural ripples in pale lilac water. The ripple reflection dissipates toward the bottom. Strong black against powder lavender, airy lilac negative space top quarter uninterrupted for graphic design. Extreme restraint, superb studio backlighting and sharp fine details, analog silver gelatin print, quiet, sophisticated. Absolutely NO lettering, no borders, no branding, no UI, no typography, no other fish, no scenery, no vegetation, no bubbles, no splashes, no other colors, no graphics.

**Approved square refinement**

> Extend this studio fine art photograph to a wider frame (square 1:1 image). Preserve the beautiful original black betta fish exactly with the beautiful flowing fine translucent fin detail and sharp eye, the black ink reflection rippling below. Same even pale periwinkle lilac background, same duotone. Zoom OUT so the fish spans just 68% of the image width and is centered horizontally, with generous uninterrupted lilac negative space surrounding it on both the left and right sides. Waterline is about 62% down. Preserve detail, high resolution. This is a single square full-bleed photographic print with no borders, no lettering or graphic elements.

The final image is the locally hosted, optimized 1254 × 1254 JPEG at `public/waterline.jpg`.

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
