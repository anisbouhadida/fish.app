# Fish.app account study

Open [the combined prototype](index.html) or [start with the dropdown open](index.html?view=overview&menu=1). The portrait and name open B’s menu. Profile and Settings lead directly to the matching tab from A. Profile contains identity and password controls. Both currency controls live in Settings.

In [comparison mode](index.html?variant=D), use the bottom arrows or the left and right keys to compare layouts. All examples are synthetic and reset on reload. No account operations or requests to Supabase.

## Design contract

Keep the current four destinations and header dimensions from the signed-in workspace. Use Overview’s underlined lilac selection and Budget’s compact mobile layout. Keep the profile recognizable at a glance, reserve editing controls for the selected task, and let the user get back to the financial page in one step. Stack navigation under the brand on phones. The active account entry stays separate from the finance links. Use the existing ink, rules and focus ring. Keep the pictures still. Open the account disclosure from its trigger and fade in the related content. Keyboard and reduced-motion navigation are immediate.

- **A · Direct** keeps Sign out visible. The name and portrait open Account. Two views separate personal details from financial and display preferences.
- **B · Menu** groups Profile, Settings and Sign out. A section list keeps the portrait choices, security and individual settings separate as the list grows.
- **C · All in one** gives the portrait and gear separate targets beside Sign out. Both lead to sections on one page.
- **D · Combined** pairs the dropdown with the two account tabs and opens by default.

This is a design decision only. Production changes require approval.

## Behavior to approve

- The sign-in email and membership date come from the signed-in account. A display name and portrait are optional. Offer initials without asking for gender. Keep password changes separate from profile edits. The prototype only accepts generated samples for that flow.
- Main currency applies to pay and new plans. Retain the original currency for every saved plan. When changing currency, start with blank amounts and offer to reuse category names only.
- The main currency is always visible. Other choices control which currencies appear in Net worth and Savings. Hiding a currency never deletes records. Keep historical data accessible and show a way to reveal hidden currencies from those views. Never add currencies together.
- Today the database is limited to EUR and DZD. GBP and USD require a separate expansion across money types, constraints, functions, reports and tests. The sample pages show how selectors might work once expanded.
- Theme, language and number format are independent. A French number format can coexist with English labels and any currency. Keep the budget method and reserve target on their respective financial pages. Dark mode and translation need app-wide design and testing before release.

## Waterline portraits

[Front-facing pair](portraits.webp) generated with built-in ImageGen using the [Waterline reference](../../../public/waterline.jpg) and the initial side portraits. The two halves are square and individually framed by CSS. The frontal studio pose and tailoring replace the swimming pose and reflection to make a small account portrait legible. Ink and Pearl are style names.

### Final prompt

Edit image 1, the paired Fish.app portraits. Change the pose of BOTH subjects. They are now looking DIRECTLY STRAIGHT AT THE CAMERA, exactly FRONTAL, like a pair of striking formal passport photographs with faces perfectly symmetrical along the vertical axis. Rotate BOTH heads and BOTH sets of shoulders so each faces the viewer dead-on. Show BOTH gleaming eyes equally visible, one left and one right of each centered face, looking straight out at us. Each mouth is centered between the eyes, each set of gills and pectoral fins visible on both sides. Absolutely no profile, no sideways gaze, no three-quarter view, no tilt. Beautiful, friendly, poised, dignified and quietly endearing expressions, a very slight gentle upturn of the mouth. Realistic dark betta fish faces with delicate small scales. Keep a clearly different silhouette for each. Left character has a short sculpted swept-up crest like a stylish quiff of translucent fins, tailored black suit, crisp pale shirt and black tie. Right character has billowing asymmetrical, diaphanous long fine pleated silk fins like a gorgeous couture updo, drop pearl earrings and high-neck black pleated dress. Preserve the styling of image 1 very closely. Large heads at exactly matching eye level, some breathing room above the fins, upper chest and shoulders at bottom. Preserve the 2:1 diptych, TWO separate SQUARE portraits edge to edge split precisely at the center with no border. One subject centered per square, each centered for a square avatar crop. Image 2 is the original Waterline artwork for palette, photographic textures and lighting only. Same even very pale cool periwinkle lilac #DCDDF3, obsidian black and delicate silver highlights. Controlled studio backlight, fine organic material detail and analog silver gelatin photographic print finish. No words, no graphics or lettering, no extra subjects, no water, no bubbles, no other colors. No human skin. No illustration or cartoon.
