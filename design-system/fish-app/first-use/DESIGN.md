# Fish.app · Silk

This study records the original artwork comparison. Follow [Silk B for application states](../../../DESIGN.md#silk-b-for-application-states) for current behavior and new work.

[Compare both versions](index.html) · [All three states](index.html#art) · [Phone comparison](silk-mobile.png) · [Motion recording](silk-retry.gif) · [Artwork sources](artwork.md) · [Screen review](../../../tasks/first-use-plan.md)

![The original and reversed assignments in two rows, first loading and then error](silk.png)

## Selected direction

**The original study selected B, Turn to load.** On a phone the curled body still reads as a betta. A sliver of ink circles its fins and suggests work in progress. When the request fails, the fish has slipped under the surface. The still tail, the name of the missing information and the retry action belong together. The drawing alone is ambiguous, so the text always names the state.

**A, Dive to load, is quieter.** The ripples feel like a continuation of sign-in. The turn suggests coming back for another try. At a small size the isolated tail can resemble a feather. Compare the two on [the same phone screen with Dive](loading-a-mobile.png) and [with Turn](loading-b-mobile.png).

| State | A · Dive to load | B · Turn to load | What the person can do |
| --- | --- | --- | --- |
| Empty | Still | Still | Read the missing prerequisite and take the first useful action. |
| Loading | Dive with two expanding rings | Turn with a short moving stroke and droplets | Keep using independent sections. |
| Read failed | Turn, motionless | Dive, motionless | Retry the affected request or change the date or currency. |
| Ready | Figures | Figures | Read the actual result, including zero or a loss. |

The comparison opens both at equal scale. Press **Play both** to watch a failed budget request, retry and recovery side by side. Use either column title to see that set with the shared empty illustration. Select a drawing to open a screen in that state. The selector in the dark toolbar changes the mapping without changing the current sample. A remains in the comparison for reference. Only B ships in the [Angular component](../../../src/app/shared/silk-state.html).

## Placement

- **One illustration per screen.** Reserve the drawing for the part of the page where the next answer or action belongs. Give priority to actionable read failures, followed by a long wait and then an empty prerequisite. Keep other messages beside their fields or totals. The comparison sheet alone places alternatives together.
- **First visit.** Use [one resting betta](first-visit.png) alongside two paths. Add balance leads to assets and debts. Start plan carries the month. Stack these choices on [a phone](first-visit-mobile.png). The shared welcome requires successful reads, no known balances in either currency, no plan in the selected month and no activity in the returned savings year. Its wording is specific to the selected period. An empty month alone says nothing about the age of an account.
- **Later visits.** Use the empty [chart area](net-worth.png) or first empty row. Leave the real header, controls and available values visible. An empty Actuals report should explain the prerequisite before offering [Plan this month](actuals-mobile.png). The [Savings form](savings-mobile.png) names the date on which a holding needs to be available.
- **Partial failures.** On Overview, place the fish in the affected answer area. A failed savings destination lookup leaves a verified [savings report](destination-mobile.png) in view. If a write is uncertain, preserve the draft and use the existing reconciliation flow. Keep field validation, chart-only failures, save progress and short waits local and textual.
- **Workspace and receipts.** In the startup slot, show one waiting state while the app becomes available. A missing response needs recovery. A failed saved review must never look like a new review. Keep a route to history. The [sign-in photograph](../../../public/waterline.jpg) remains exclusive to authentication in the product.

## Art and movement

The approved [Waterline direction](../../../DESIGN.md#artwork-and-image-generation) supplies the black betta, light through the fins, lilac water and short reflection. Each drawing is a transparent 660 × 440 WebP. Preserve its full 3∶2 bounds and the reflection. The illustration sits on the page ground. The broad lilac sky and continuous horizon belong to the comparison sheet.

Keep the existing 1,216 px content area, tabular numerals and square controls. The plot allows up to 312 px of drawing width, a standard answer 184 px and a compact row 132 px. The composition shrinks before the words do. The figure, the caption and the next action remain together at 320 px.

- **Turn.** A short curve and two droplets follow the outer contour behind the fins for three 1.5-second cycles. **Dive** stays still until retry. The fish and reflection stay level.
- **Retry.** The tail closes toward the waterline in 160 ms. The turning fish only loads if the request is still pending. Each incoming pose opens over 240 ms. Once a visible wait succeeds a fine line runs along the section rule for 280 ms. The text and amount appear immediately. Only the comparison uses fixed demonstration timers.
- **Access.** Reduced motion keeps the drawing and written state with no orbit, rings or transition. Keep a single status announcement, meaningful button names, visible keyboard focus and the relevant period. Use empty alt text and intrinsic dimensions through Angular’s `NgOptimizedImage` in the app. Failed image loads must leave the action usable.

## Inspiration

The starting point was Fish.app’s own [sign-in interaction](../../../src/app/auth/sign-in/waterline-ripple.ts). A visitor moves the water and the fish retains its weight. Seki Shūkō’s ink and color on silk suggested how much detail a quiet silhouette can carry. [Fishes Swimming at The Met](https://www.metmuseum.org/art/collection/search/54714)

I took the idea of a gesture leaving a trace across the water from teamLab. In this smaller setting the trace follows a request and disappears once the figures return. [Drawing on the Water Surface](https://www.teamlab.art/w/koi_and_people/)

The decision to explain a prerequisite where the data will appear and keep other sections available draws on Carbon’s guidance. [Empty states](https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states) · [Loading](https://www.carbondesignsystem.com/building-blocks/core/patterns/loading)
