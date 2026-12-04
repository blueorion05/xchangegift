# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React with Vite and TypeScript; Tailwind CSS, Lucide React, Motion, Firebase Authentication and Firestore on Spark, Vercel Functions on Hobby, GitHub, and the free Vercel subdomain. No paid services, paid APIs, paid domains, SMS, or Firebase Blaze.

## Users

Hosts organize gift exchanges for family, friends, classrooms, workplaces, and other groups. Participants use a private link to see the person they will give a gift to; they need no account, email, password, or app installation.

## Product Purpose

XchangeGift replaces drawing names from a box with a simple, private digital gift exchange. Hosts create an event, add participants and optional rules, then share individual draw links. Each participant gets one recipient, revealed privately and only once. Success means the exchange is easy to set up, fair, and safe to share.

## Positioning

Each participant receives a unique private link to a server-generated, pre-assigned recipient; opening or revisiting the link never creates a new draw.

## Operating Context

Hosts authenticate, create and manage events, and share participant links through messaging apps. Participants open their link on any device and reveal their existing result. A host may participate only when explicitly added; the host is not added automatically.

## Capabilities and Constraints

Events require a name and at least two participants, support up to 100 participants, and become immutable after generation. Names must have distinguishable display values when duplicated. Date, budget, currency (PHP by default), category, and instructions are optional. Categories may be absent, shared, or randomly selected per giver from a custom list. Assignments use stable participant IDs and a cryptographically secure, unbiased derangement generated server-side. Every participant gives and receives exactly once; a recipient cannot be themselves or repeat. Event creation stores metadata, assignments, and hashed private tokens atomically; draw requests are atomic and idempotent. Host APIs never return assignments. Participant links are bearer access keys: anyone who obtains one can see that participant's result. Server operations verify host identity and ownership, validate inputs, limit abuse, and prevent client access to private assignment data. Private responses are not cached, links are excluded from indexing, and tokens must not leak into logs, analytics, or referrers. Quota and network errors must be handled without enabling paid services. Mobile-first accessibility includes keyboard support, readable contrast, reduced motion, and usable touch targets. Product name and tagline: XchangeGift — “Make giving a surprise.”

## Brand Commitments

Playful but mature, warm, welcoming, personal, simple, and trustworthy. The interface should feel celebratory without clutter. Design inspiration includes gift wrapping, handwritten gift tags, ribbons, and printed greeting cards; the participant reveal receives the strongest expression, while host management stays practical and compact. Avoid generic gradients, glass effects, excess ornament, and stock or AI-generated artwork.

## Evidence on Hand

No real customer evidence, testimonials, or product imagery were supplied. Use local, authored illustrations only; do not invent customer claims or testimonials.

## Product Principles

- Make event creation and joining straightforward, with no unnecessary onboarding.
- Precompute fair assignments securely; never redraw on reveal or revisit.
- Keep each result private to its participant link and never expose the full draw to hosts.
- Make optional gift rules and categories clear without forcing them.
- Remain within free service quotas and never activate paid infrastructure.

## Accessibility & Inclusion

Support keyboard access, accessible contrast, reduced motion, responsive layouts, and comfortable touch targets. Do not require sound, participant accounts, email, or app installation.
