# Reading Rangers brand: the point of view

This file is the brand guideline: who the app is for, how it should feel, the visual system, and
what it must never do. Exact values live in `src/styles/tokens.css`; components use those custom
properties, never raw values. A browsable version with mocks of the parent home and logging
screens: https://claude.ai/artifact/3T1FvWPsPMgZEqeTbpyhYZ

_Status 2026-12-18: Joel decided we build our own strong guideline now, without waiting for Ashley
and Aaron, and tweak later. Purple and gold come from Lakewood City Schools; fonts are our choice;
the look is clean, minimal "modern SaaS" with one or two distinctive flourishes. If Ashley and
Aaron weigh in later, their decisions win over anything here._

## Who uses it

| Person | Where | What they need |
|--------|-------|----------------|
| **Parent / family** (most users) | Phone, evenings, often one-handed, often tired | Log minutes in seconds, see progress, share a donation link. Wide range of reading levels and some will read in a second language. |
| **Student (K-5)** | Beside a parent, or a classroom screen | Feel proud. Recognise their name, their class, their progress at a glance. Many cannot read yet. |
| **Teacher** | Laptop or classroom display, short gaps between lessons | Log a whole-class session fast; see their class only. |
| **PTA lead / school admin** | Laptop | Import a roster, check numbers, fix mistakes without fear. |
| **Sponsor / donor** | Phone, from a shared link, never signed in | Understand who they are supporting and give in under a minute. |

## How it should feel

- **Warm, proud, community.** A school event the whole family is part of, like a reading night in
  the school library, not a fundraising platform and not a video game.
- **Encouraging, never pressuring.** Progress is celebrated; falling behind is met with "every
  minute counts", never red warnings.
- **Calm and clear for adults, joyful in moments for kids.** Utility screens (forms, settings,
  admin) are plain and quiet. Delight is saved for moments that earn it: logging minutes, reaching
  a goal, the class moving up.
- **One district, many schools.** Shared district branding; a school's name is the only thing that
  changes. Never design something that needs per-school artwork.

## Visual system (decided 2026-12-18)

**In one line:** a calm, white-and-lavender utility app in the school's purple, where gold appears
only for progress and celebration, and two flourishes (the hilltop trail and the big number) make
it recognisably Reading Rangers.

### Color

Purple is the base, gold is the reward. Contrast ratios were computed with the WCAG 2.x formula
(any contrast checker gives the same numbers).

| Token | Hex | Use | Contrast |
|-------|-----|-----|----------|
| `--purple-950` | `#2a1452` | App bar, hilltop band, headings, wordmark | white on it 15.90:1, gold-400 on it 10.44:1 |
| `--purple-800` | `#3f1c68` | Hover and pressed primary | white on it 13.31:1 |
| `--purple-700` | `#522584` | Lakewood purple: primary buttons, links, focus ring | 10.73:1 with white either way |
| `--purple-500` | `#6e50c4` | Decorative accents only | 5.82:1 on white |
| `--purple-200` | `#d9cdf5` | Muted text on purple-950; unfilled trail | 10.60:1 on purple-950 |
| `--purple-100` | `#efeafa` | Selected chip, notice, secondary hover | purple-700 on it 9.11:1 |
| `--purple-50` | `#f7f5fb` | Page background behind white cards | ink-muted on it 6.43:1 |
| `--gold-400` | `#f7cd48` | Lakewood gold: the trail, big numbers on purple, the gold button | ink on it 11.32:1 |
| `--gold-100` | `#fff4cc` | Milestone and goal-reached ground | gold-800 on it 6.28:1 |
| `--gold-800` | `#7a5200` | Gold-family text on white or gold-100 | 5.76:1 on white |
| `--ink` | `#1d1730` | Body text | 17.25:1 on white |
| `--ink-muted` | `#5b5672` | Hints, captions | 6.96:1 on white |
| `--line` / `--line-strong` | `#e3dfec` / `#8a84a0` | Card borders / input borders | line-strong 3.57:1 on white |
| `--success-700` / `-50` | `#1e6b4a` / `#e9f5ef` | Done, saved | 6.45:1 on white |
| `--danger-700` / `-50` | `#b42318` / `#fef0ee` | Errors and destructive actions only | 6.57:1 on white |

Rules:
- **Gold is never text or a thin line on white** (under 3:1). On white, gold sits on a purple-950
  edge (the trail) or tile (the wordmark mark), or text uses `--gold-800`.
- **One gold button per screen**: the main thing a family came to do (Log reading). Everything else
  is purple primary, secondary or a link.
- **Red means an error, never "behind".** A child who is behind sees encouragement in ink, not a
  warning color.
- `--purple-700` and `--gold-400` were sampled on 2026-12-18 from a screenshot of
  lakewoodcityschools.org (the "News & Announcements" heading and the gold card rule). Joel notes
  the district's own assets are not always consistent, so these are "the site's colors", not an
  official spec. The other shades are ours, built around them.

### Type

- **Bricolage Grotesque** (display, 700 to 800): headings, the wordmark and numbers. Its slightly
  quirky, ink-trap shapes give the app character without a logo. Tight tracking, line height 0.95
  to 1.15.
- **Atkinson Hyperlegible Next** (body): everything a parent reads. Designed by the Braille
  Institute so similar letters (I, l, 1; O, 0) never get confused, which matters for parents of
  every reading level and for class codes. Its zero has a dot; that is a feature.
- Both are free (SIL Open Font License) and self-hosted through `@fontsource-variable` packages, so
  the CSP stays `font-src 'self'` and no font host sees our visitors.
- Scale: number 64px, display 40, h1 30, h2 22, lede 18, body 16 (the floor for anything a parent
  must read), small 14 for captions only.

### Shape and space

- 4px spacing base (`--space-1` to `--space-12`). Phone side margin 16px.
- Radius: 8px inputs, 12px buttons and messages, 20px cards, pill for chips and the gold button.
- Cards are white on the lavender `--purple-50` page with a faint purple shadow; no heavy borders.
- Tap targets 44px minimum, 56px for the main action and the minute steppers.

### The two flourishes

1. **The hilltop trail.** A deep-purple band whose bottom edge is a soft hill, with a dotted gold
   trail winding across it (`Hilltop.tsx`). It appears only on the screens families see every day:
   sign-in, home, logging minutes and the celebration after. Utility and admin screens never get
   it. The same winding trail becomes the **progress trail** on a child's card: the walked part
   gold on a purple-950 edge, the rest purple-200 dots, a marker with the child's initial, and a
   flag at the goal that turns gold when reached. The minutes are always written beside it, so
   color is never the only signal.
2. **The big number.** The one number a family cares about on a screen (minutes read, minutes just
   logged, the family total) is set huge in Bricolage ExtraBold: 64px, up to 80px in a
   celebration, gold on purple or purple-950 on white. One big number per screen; everything else
   stays quiet.

Nothing else is decorative: no gradients, blobs, illustrations or confetti in v1.

### Motion

Small animations make the app feel alive and answer "did that work?" without words. Every new
page or component should ask where a little motion would help, and the #7 build includes the
moments below. The rule from "How it should feel" still holds: motion is for moments that earn it,
not on every tap.

**Signature moment: the marker walks the trail.** When minutes are logged (and when a child's
card first appears), the marker moves along the trail from the old total to the new one, the gold
fills in behind it, and the big number counts up in step. When the goal is reached the flag turns
gold with a short wave. This is the one animation every family sees daily, so it gets the most
care. Demo: ProgressTrail in the design system page.

Other moments worth doing:
- **Logging**: the gold button presses in slightly; after it succeeds, "+20" rises into the
  hilltop and settles; the minute number ticks when steppers or quick amounts change it.
- **Arriving**: cards fade and rise 8px, a few dozen milliseconds apart, so a page settles rather
  than pops. Only on the first load, never on every refresh.
- **Milestones** (a quarter, half, three quarters and the goal): a brief gold sparkle around the
  marker. No full-screen confetti.
- **Feedback**: chips and segmented buttons slide their selected state; a saved change gets a
  small check that draws itself; errors appear in place without shaking.

Timing and feel:
- Small UI responses take 120 to 200ms; the trail walk takes 600 to 1200ms, scaled to the
  distance; nothing takes longer than 1.5s or blocks a tap.
- Ease out for things arriving, ease in-out for things moving along a path. No bounce except the
  flag's wave.
- Animate `transform` and `opacity` (and SVG stroke offsets), not layout, so phones stay smooth.
- **Reduced motion is respected**: under `prefers-reduced-motion: reduce` every animation jumps to
  its end state, and the numbers and text are already correct before any animation runs. Motion
  never carries information that the words do not.
- Duration and easing live in tokens (`--motion-fast`, `--motion-walk`, `--ease-out`) when the
  first animation ships with #7.

### Components

- **App bar** (`AppShell.tsx`): purple-950, the wordmark on the left, Sign out on the right.
- **Wordmark** (`Wordmark.tsx`, decided by Joel 2026-12-18): a solid gold disc with a purple-950
  pennant (the flag at the end of the trail, nudged right and down so it looks centered in the disc), then the name on one line in Bricolage ExtraBold.
  On purple, "Reading" is white and "Rangers" is gold; on white the whole name is purple-950 (a
  purple "Rangers" sits too close to the ink). The badge is decorative; the name is the text.
  Not a final logo: revisit if a designer joins. Spacing was set by Joel by eye: badge 1.25em of
  the name, gap 0.32em, badge lifted 0.06em, name lifted 0.03em. To change it, use the wordmark
  adjuster (https://claude.ai/artifact/19LG9BQCPNuaYS6bmijuqT): sliders with live previews, and it
  copies the four values, which map to `.wordmark`, `.wordmark-badge` and `.wordmark-name` in
  `src/index.css`.
- **Buttons**: `primary` (purple-700), `secondary` (white, purple border), `gold` (the one main
  action, pill, 56px), `link`, `danger`.
- **Chips** for choosing a child or a quick amount; selected chips get a thicker purple border and
  a check, not only a color change.
- **Messages**: `notice` (purple-100) and `error` (danger-50); errors say what to do next.

### Voice

Short, warm, plain. Talk to the parent as "you" and about the child by first name. Celebrate the
reading, not the ranking ("Nice reading, Maya!", "Every minute counts", "A little each day gets
there"). Never "You're behind" or "Only 3 days left!". Numbers are exact and computed, never
rounded up to flatter.

### Screens designed so far

Mocks at 375px in the design system link above, with empty, before-event, loading and error
states:
- **Parent home**: the hilltop with the family total, a card per child with the progress trail and
  their minutes, "Link another child", and the gold "Log reading" button held at the bottom.
- **Log reading**: who read (chips; more than one child can be chosen), when (Today, Yesterday,
  Other day), how many minutes (the big number with minus and plus in 5s and quick amounts 10 to
  60), then the gold "Log 20 minutes for Maya". After logging, the hilltop shows "+20" and the
  trail moves. Errors are the database's own sentences (the daily cap, the event window).

These are proposals for #7; its spec decides the details.

## Hard rules

1. **Never shame a child.** Leaderboards show top readers and celebrate classes; they never list
   the bottom, never show a child's rank outside the top group, and never show a single child's
   donation total to other families.
2. **Accessible by default.** WCAG 2.2 AA. 44px minimum tap targets. Color is never the only signal.
   Every action works by keyboard. Icons that matter have text labels.
3. **Phone first.** Every primary flow is designed at 375px wide before desktop.
4. **Child privacy is visible in the design.** Public and sponsor pages show at most a first name
   and last initial, no photos of children, no reading logs.
5. **Pre-readers can follow it.** Student-facing moments rely on pictures, numbers and color, not
   only words.
6. **Donations are invited, not pushed.** No countdown timers, guilt copy or pre-ticked upsells.
   The donation page says plainly that the money goes to the school's PTA.
7. **Every screen has its empty, loading and error state designed**, and every error says what to
   do next in plain words.

## Anti-patterns

- Fundraising-platform look: stock gradients, big thermometers, fee upsells.
- Generic SaaS: blue-purple gradients, emoji cards, a colored stripe on the left of every card.
- Kids'-app overload: every surface bouncing and confetti on every tap. Delight spent everywhere is
  noise.
- Gamification that ranks children against each other publicly.
- Dense admin-style tables on screens parents use.
- Raw colors or spacing in components instead of theme tokens.
- Copy written for adults on screens children read.

## Still open

- A designed logo later, if wanted (the pennant badge is ours for now); whether "Rangers" ever gets a mascot.
- The district's exact purple and gold hex values, if they publish them.
- Illustration style and who produces it; badge and reward artwork for goal milestones.
