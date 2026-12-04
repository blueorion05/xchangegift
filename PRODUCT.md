# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React with Vite and TypeScript; Tailwind CSS, Lucide React, Motion, Firebase Authentication and Firestore on Spark, Vercel Functions on Hobby, GitHub, and the free Vercel subdomain. No paid services, paid APIs, paid domains, SMS, or Firebase Blaze.

## Users

Hosts organize gift exchanges for family, friends, classrooms, workplaces, and other groups. Participants open one shared event invitation, select their own name, confirm, and unwrap their pre-assigned recipient. They need no account, PIN, password, email, or app installation.

## Product Purpose

XchangeGift replaces drawing names from a box with a simple, private digital gift exchange. Hosts create an event, add participants and optional rules, then share one invitation link. Participants choose their own names; each receives one server-assigned recipient and can revisit that result in the same browser. Success means the exchange is easy to set up, fair, and safe to share.

## Positioning

Each event has one shared invitation. All assignments are generated securely on the server before participants draw; a signed, persistent browser session protects completed results without participant accounts or access codes.

## Operating Context

Hosts authenticate, create and manage events, and share the invitation through messaging apps. Participants select their own names, confirm, and explicitly unwrap to commit a draw. This is trust-based: the application cannot verify identity, so participants must not choose someone else’s name. Completed results persist in the claiming browser. A host may participate only when explicitly added; the host is not added automatically.

## Capabilities and Constraints

Events require a name and at least two participants, support up to 100 participants, and use stable participant IDs. Hosts may edit event details and correct display names without changing assignments. Adding or removing participants is allowed only through an explicitly confirmed full reset, which regenerates every assignment and revokes all old sessions. Hosts may undo one completed draw; the participant returns to Pending, their session is revoked, and their original recipient and gift category are preserved. Hosts may close or reopen draws without affecting completed results. Deletion requires confirmation.

Date, budget, currency (PHP by default), category, and instructions are optional. Categories may be absent, shared, or randomly selected per giver from a custom list. Assignments use a cryptographically secure, unbiased derangement generated server-side before anyone draws. Every participant gives and receives exactly once; no one draws themselves and no recipient is repeated. Draw claims, undo, and full reset are atomic and idempotent where applicable. Host APIs never return assignments. The shared invitation exposes names and draw status only; participant identity is trust-based. A signed HttpOnly browser session grants access only to that participant’s saved result and is revoked by undo/reset through version checks. Server operations verify host identity and ownership, validate inputs, limit abuse, and deny direct client access to private assignment data. Private responses are not cached, invitation pages are excluded from indexing, and credentials must not leak into logs, analytics, or referrers. Quota and network errors must be handled without enabling paid services. Mobile-first accessibility includes keyboard support, readable contrast, reduced motion, and usable touch targets. Product name and tagline: XchangeGift — “Make giving a surprise.”

## Brand Commitments

Playful but mature, warm, welcoming, personal, simple, and trustworthy. The interface should feel celebratory without clutter. Design inspiration includes gift wrapping, handwritten gift tags, ribbons, and printed greeting cards; the participant reveal receives the strongest expression, while host management stays practical and compact. Avoid generic gradients, glass effects, excess ornament, and stock or AI-generated artwork.

## Evidence on Hand

No real customer evidence, testimonials, or product imagery were supplied. Use local, authored illustrations only; do not invent customer claims or testimonials.

## Product Principles

- Make event creation and joining straightforward, with no unnecessary onboarding.
- Precompute fair assignments securely; never redraw on reveal or revisit.
- Keep each result private to the participant’s signed browser session and never expose the full draw to hosts.
- Use one shared event invitation; explain that participants must select only their own name.
- Keep host management compact, put secondary actions in contextual menus, and explain session revocation before undo or reset.
- Make optional gift rules and categories clear without forcing them.
- Remain within free service quotas and never activate paid infrastructure.

## Accessibility & Inclusion

Support keyboard access, accessible contrast, reduced motion, responsive layouts, and comfortable touch targets. Do not require sound, participant accounts, email, or app installation.
