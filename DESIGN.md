---
name: XchangeGift
description: Make giving a surprise.
colors:
  paper: "#f6f0e9"
  paper-light: "#fcfaf7"
  paper-fold: "#ece3eb"
  ink: "#302a31"
  ink-soft: "#625a62"
  line: "#ded5d2"
  lavender: "#b7a4c0"
  lavender-deep: "#59475f"
  coral: "#b34d40"
  coral-soft: "#f0ddd7"
  sage: "#315d4c"
  white: "#fffdfa"
  danger: "#963d36"
  focus: "#6a4e76"
  status-error-border: "#d5aaa2"
  status-error-bg: "#faeae6"
  status-warning-border: "#d3b99a"
  status-warning-bg: "#f5ebdc"
  status-success-border: "#a9c2b5"
  status-success-bg: "#e7f0e9"
  dialog-backdrop: "rgb(40 32 41 / 48%)"
typography:
  body:
    fontFamily: '"Alegreya Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  small:
    fontFamily: '"Alegreya Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  lead:
    fontFamily: '"Alegreya Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  section:
    fontFamily: '"Alegreya Sans", "Segoe UI", Arial, sans-serif'
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: 1.25
  tag:
    fontFamily: '"Caveat", cursive'
    fontSize: "1.35rem"
    fontWeight: 600
    lineHeight: 1.2
  tag-caption:
    fontFamily: '"Caveat", cursive'
    fontSize: "1.2rem"
    fontWeight: 600
    lineHeight: 1.2
  display:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(2.85rem, 6vw, 4.65rem)"
    fontWeight: 700
    lineHeight: 0.96
    letterSpacing: "-0.025em"
  hero:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(4rem, 7.6vw, 5.85rem)"
    fontWeight: 700
    lineHeight: 0.96
    letterSpacing: "-0.025em"
  workspace:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(3rem, 5vw, 4.1rem)"
    fontWeight: 700
    lineHeight: 0.96
  participant:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(3.3rem, 8vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.96
  participant-mobile:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(3.3rem, 14vw, 4.5rem)"
    fontWeight: 700
    lineHeight: 0.96
  invalid:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(3rem, 8vw, 4.4rem)"
    fontWeight: 700
    lineHeight: 0.96
  landing-tablet:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(3.5rem, 8vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.96
  landing-mobile:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(3.65rem, 15vw, 5.15rem)"
    fontWeight: 700
    lineHeight: 0.96
  auth-mobile:
    fontFamily: '"Caveat", cursive'
    fontSize: "clamp(3rem, 15vw, 4.5rem)"
    fontWeight: 700
    lineHeight: 0.96
rounded:
  compact: "8px"
  control: "9px"
  surface: "14px"
  tag: "12px"
  round: "50%"
  mark: "11px 11px 11px 4px"
  tag-cut: "8px 8px 8px 2px"
spacing:
  page: "clamp(16px, 4vw, 36px)"
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "24px"
  space-6: "32px"
elevation:
  soft: "0 9px 24px -16px rgb(47 37 45 / 38%)"
motion:
  fast: "140ms ease"
  progress: "240ms ease-out"
  reduced: "Disable nonessential motion; preserve state updates"
interactive:
  focus-ring: "3px solid {colors.focus}"
  focus-offset: "3px"
  minimum-target: "44px"
components:
  button-primary:
    backgroundColor: "{colors.lavender-deep}"
    textColor: "{colors.white}"
    rounded: "{rounded.control}"
    padding: "11px 18px"
    height: "48px"
  button-primary-large:
    backgroundColor: "{colors.lavender-deep}"
    textColor: "{colors.white}"
    rounded: "{rounded.control}"
    padding: "14px 22px"
    height: "56px"
  field:
    backgroundColor: "{colors.paper-light}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "11px 13px"
    height: "48px"
---
## Overview

XchangeGift is a friendly, private gift exchange, not a generic event-management dashboard. The visual world borrows from wrapped parcels, handwritten tags, ribbon, and printed greeting cards. Keep host tasks compact and reassuring; reserve the expressive moment for a participant opening their one pre-assigned result.

## Colors

Warm paper is the page ground; the lighter stock distinguishes forms and focused surfaces. Deep lavender is the primary action and identity color, while muted lavender and coral are reserved for folds, ribbon, and small celebratory marks. Ink carries primary text; soft ink carries secondary copy. Sage and danger remain semantic success and error colors.

Use `ink` or `ink-soft` for text on paper. Use `lavender-deep`, not `lavender`, for text and primary controls. Keep coral decorative or semantic; do not use it as body text on light surfaces without checking contrast. Do not add gradients or a generic purple-blue palette.

## Typography

Use locally bundled Alegreya Sans for readable interface copy and Caveat for short handwritten display moments: primary page headings, gift tags, and small captions. Keep Caveat out of dense instructions, controls, or long-form copy. Maintain clear size and weight contrast between page title, section title, body, and metadata; let prose wrap naturally and preserve browser zoom.

## Layout

Use a centered content width up to 1120px with fluid page gutters. Landing content pairs the headline and local parcel illustration on wide screens, then stacks in reading order on phones. Host forms and dashboards use practical single-column sections with grouped fields; the participant reveal stays centered and constrained to a comfortable reading width.

Reflow at 820px, 620px, and 380px. On narrow screens, stack the hero, form groups, and dashboard rows rather than shrinking text or introducing horizontal scrolling. Keep primary controls and participant actions comfortable for touch and keyboard use. The gift-tag result may wrap long names without clipping.

## Elevation & Depth

Use the soft offset shadow token only to separate a modal, form panel, or revealed result from the paper beneath it. Prefer paper tone, alignment, and whitespace for ordinary grouping; do not nest cards or add decorative glow.

## Shapes

Controls use a restrained 9px radius and surfaces 14px. The tag is the one distinctive shape: a small asymmetry or paper-like notch can signal a tag without turning the entire interface into a pill or card. Keep borders quiet and consistent.

## Components

- **Primary button:** deep lavender fill, white label, clear verb, at least 48px high; use a larger 56px version for the landing action.
- **Form field:** persistent visible label, paper-light fill, 48px minimum height, visible focus ring, and adjacent validation text.
- **Host event row:** plain, readable list row with event name, progress, one shared invitation action, and compact contextual management controls; never render recipient names in host UI.
- **Participant selection:** display every participant and Pending/Drawn status. Disable drawn names unless a valid saved browser session belongs to that participant. Selection and confirmation do not consume the draw.
- **Participant reveal:** one clear gift-box action that commits the participant's existing server assignment. The animation is optional presentation; it must not delay the result, change the assignment, or block reduced-motion users.
- **Result tag:** lavender paper, handwritten recipient name, concise secrecy reminder, and an accessible hide/reveal control.
- **Status and errors:** pair color with clear text and an announced role; explain recovery without exposing private assignment data.

## Do's and Don'ts

- Do use authored local gift illustrations and reserve the strongest color and motion for the participant reveal.
- Do show one primary action at a time and explain what the participant confirms before unwrap.
- Do respect `prefers-reduced-motion`, keyboard focus, 200% zoom, and small screens.
- Do explain that participants must select their own names; identity is trust-based and the shared invitation does not reveal assignments.
- Do keep result sessions in secure browser cookies and explain when undo or reset revokes them.
- Don't add stock or AI-generated art, generic gradient heroes, glass effects, excess ornament, or decorative badges.
- Don't show assignments to hosts, require participant accounts, or imply that opening a link can redraw.
