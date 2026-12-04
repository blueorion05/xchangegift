# XchangeGift

**Make giving a surprise.**

XchangeGift organizes private, anonymous gift exchanges. A host creates an event, adds participants and optional gift rules, then shares each participant's private link. Assignments are generated once on the server; opening or revisiting a link never creates a new draw.

## What it includes

- Host email/password sign-in, event creation, event list and dashboard, sharing, and confirmed deletion.
- Participant list entry by individual names or pasted lines; 2–100 people per event.
- Optional date, budget, currency (PHP by default), categories, and instructions.
- Secure server-side derangements, private access links, and idempotent participant reveals.
- Responsive participant experience with a hide/reveal control and reduced-motion support.
- Firestore rules that deny all direct client reads and writes; private operations run through Vercel Functions.

Participant links are bearer access keys: anyone who obtains a participant's link can view that participant's result. Hosts never receive recipient assignments from management APIs.

## Technology

- React, Vite, TypeScript, Tailwind CSS, Lucide React, and Motion.
- Firebase Authentication and Cloud Firestore on the Spark plan.
- Vercel Functions on Vercel Hobby.
- Locally bundled Caveat and Alegreya Sans fonts (SIL Open Font License); no third-party runtime font requests.

## Requirements

Use Node.js `^22.22.2`, `^24.15.0`, or `>=26.0.0` and npm. The current directory may be connected to a GitHub repository by following [GitHub setup](#github-setup).

## Local setup

1. Install dependencies:

   ```sh
   npm ci
   ```

2. Copy `.env.example` to `.env.local`.
3. Configure Firebase and server-only environment variables as described below.
4. Run `npm run dev` for the Vite frontend at `http://localhost:5173`.

`npm run dev` runs Vite only. To exercise `/api` endpoints locally, install the free Vercel CLI (`npm install --global vercel`) and run `vercel dev` from the linked project directory. Vercel's local dev server runs the Vite dev command and the Functions together, normally at `http://localhost:3000`. Set `PUBLIC_APP_URL=http://localhost:3000` for this local full-stack setup.

## Firebase setup (Spark; no billing)

1. Create a Firebase project on the **Spark** plan. Do not link a billing account or upgrade to Blaze.
2. Enable **Authentication → Sign-in method → Email/Password**. Do not enable phone/SMS authentication.
3. Create one Cloud Firestore database in Native mode. The app creates its documents on first event; no manual collections are needed.
4. Publish the included deny-all client rules and indexes:

   ```sh
   firebase deploy --only firestore:rules,firestore:indexes --project YOUR_FIREBASE_PROJECT_ID
   ```

   Install the free Firebase CLI with `npm install --global firebase-tools` if needed.
5. In Firebase project settings, register a web app and copy its `apiKey`, `authDomain`, `projectId`, and `appId` into `.env.local`:

   ```dotenv
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_APP_ID=
   ```

   These Firebase web settings are public client configuration, not server secrets. Keep the Firestore rules restrictive.
6. Create a Firebase service-account key for the server and set `FIREBASE_SERVICE_ACCOUNT_JSON` to the complete JSON object on one line. The Admin SDK needs `project_id`, `client_email`, and `private_key`; preserve the JSON escaping of `private_key`.
7. Generate a 32-byte encryption key and base64-encode it:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   ```

   Put the result in `PARTICIPANT_TOKEN_ENCRYPTION_KEY`. It protects the server-side copy of participant tokens used to recover and re-share a link. Do not change it without a token migration: existing participant links continue to work, but the host would no longer be able to recover those links.
8. Set `PUBLIC_APP_URL` to the app origin only: `http://localhost:3000` locally, or `https://YOUR-PROJECT.vercel.app` after deployment.

Never put the service-account JSON or encryption key in a `VITE_` variable, source file, GitHub repository, or browser code. `.env.local` is ignored by Git.

## GitHub setup

If the directory is not already a Git repository, initialize it, create a private or public repository on GitHub, and connect it:

```sh
git init
git add .
git commit -m "Initial XchangeGift release"
git branch -M main
git remote add origin https://github.com/YOUR-ACCOUNT/xchangegift.git
git push -u origin main
```

Do not commit `.env.local`, service-account files, or deployment credentials. The included `.gitignore` excludes these.

## Vercel deployment (Hobby; no paid services)

1. Import the GitHub repository into Vercel and select the free **Hobby** plan. Keep the default Vite build command (`npm run build`) and output directory (`dist`).
2. Add the four `VITE_FIREBASE_*` web settings and the server-only `FIREBASE_SERVICE_ACCOUNT_JSON`, `PARTICIPANT_TOKEN_ENCRYPTION_KEY`, and `PUBLIC_APP_URL` values in Vercel's project environment settings. Restrict secrets to the Production/Preview environments where they are needed.
3. Set `PUBLIC_APP_URL` to the final free `*.vercel.app` origin, then deploy. No paid domain or billing setup is needed.
4. Verify Authentication, Firestore rules, event creation, participant links on a second device, and event deletion on the deployed preview before sharing real links.

Vercel Hobby and Firebase Spark enforce usage limits; exceeding a limit can pause or restrict service until usage resets. Do not enable billing or upgrade plans to bypass a quota without explicit approval. Current published limits and terms can change:

- [Firebase pricing and Spark quotas](https://firebase.google.com/pricing)
- [Cloud Firestore quotas](https://firebase.google.com/docs/firestore/quotas)
- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)
- [Vercel pricing](https://vercel.com/pricing)

At the time of this documentation pass, Firebase Spark lists Cloud Firestore's free quota as one database per project, 1 GiB stored data, 50,000 document reads/day, 20,000 writes/day, 20,000 deletes/day, and 10 GiB/month outbound transfer. These quotas reset daily around midnight Pacific time, except monthly transfer. Features such as TTL deletes, backups, point-in-time recovery, restore, and clone require billing. Firebase Authentication's no-cost tier lists up to 50,000 monthly active users for supported non-phone providers. Vercel Hobby lists monthly included usage for Functions and network delivery; check its current plan page before launch.

## Privacy and operating limits

- Each draw token has 256 bits of random entropy. The database stores token hashes; an encrypted copy is retained only for host link recovery.
- Assignments are stored separately from event metadata and generated with a cryptographically secure shuffle that rejects self-assignments.
- Event generation and draws use Firestore transactions. A participant can reveal only their own assignment; repeat and simultaneous requests return the same result.
- Participant tokens live in URL fragments, not HTTP requests or referrer headers. Private endpoints use no-store/noindex headers.
- Host management APIs require Firebase ID-token verification and event ownership checks. They expose draw status, not assignments.
- Each event allows 2–100 participants. A host may have 25 active events and create 10 events per UTC day. The participant list cannot be changed after generation.
- No invitation email or SMS service is used. Firebase may send a host password-reset email when requested.

## Commands and tests

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The automated tests cover assignment invariants at 2, 3, 10, and 100 participants; duplicate display names; input validation; host authorization; private token handling; idempotent/repeated draws; hidden/revealed state; refresh consistency; and transient network retries.

## Design and assets

- [DESIGN.md](./DESIGN.md) is the token-level UI system.
- [PRODUCT.md](./PRODUCT.md) and `.impeccable/surfaces/` preserve product and surface context for future design work.
- `.github/skills/impeccable/` contains the Impeccable development skill and its detector. The detector hook is configured in `.github/hooks/impeccable.json`; run `impeccable detect --json src` manually when the hook is unavailable.
- Font license notices are in [assets/fonts/OFL.txt](./assets/fonts/OFL.txt) and [assets/fonts/ALEGREYA-SANS-OFL.txt](./assets/fonts/ALEGREYA-SANS-OFL.txt).
