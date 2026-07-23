# CredentialHub

A working prototype of H2 Health's credentialing team tool: payer updates with an "Impact Matrix,"
acknowledgements, read receipts, discussion threads, file attachments, PDF export, a documents
repository, and an expanded Quality Center.

- **Backend:** Firebase — Firestore (data), Firebase Authentication (email/password + Google
  Sign-In + sign-up), Firebase Storage (attachments and repository files). There is no custom
  server; the React app talks directly to Firebase, with all access control enforced by Firestore
  and Storage **security rules**.
- **Frontend:** React, TypeScript, Vite, React Router
- **PDF export:** generated entirely client-side with jsPDF — no server or Cloud Function involved.

An earlier version of this app ran on a Python/Django REST API. That code is preserved, unmodified,
in `backend-django-legacy/` for reference — it is not used by the current app and needs nothing
installed to ignore it.

> **Important — this could not be live-tested end-to-end.** The environment this was built in has
> no network access to Firebase/Google APIs, so while every file type-checks and the frontend builds
> cleanly, I have not been able to actually run it against a real Firebase project. Budget some time
> for first-run debugging, and see the Troubleshooting section below for the most likely issues.

---

## 1. Create a Firebase project

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and create a new project (any name).
2. **Authentication** → Get started → enable:
   - **Email/Password** provider
   - **Google** provider (pick a support email when prompted)
3. **Firestore Database** → Create database → start in **production mode** (the security rules below
   handle access control) → pick any region.
4. **Storage** → Get started → production mode → same region as Firestore.
5. **Project settings (gear icon) → General** → scroll to "Your apps" → click the web icon `</>` →
   register an app (any nickname, no need for Firebase Hosting) → copy the `firebaseConfig` values.

## 2. Configure the frontend

```bash
cd frontend
cp .env.example .env
```

Fill in `.env` with the six values from the `firebaseConfig` object you just copied:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

```bash
npm install
npm run dev
```

Open the URL Vite prints. You won't be able to log in yet — do the next two steps first.

## 3. Deploy the security rules

Easiest path (copy-paste, no CLI install):
- Firestore rules: open `firebase/firestore.rules` in this repo, copy its contents into
  **Firestore Database → Rules** in the console, and click **Publish**.
- Storage rules: same idea with `firebase/storage.rules` into **Storage → Rules**.

Or with the Firebase CLI, from the `firebase/` folder:
```bash
npm install -g firebase-tools
firebase login
firebase use --add        # pick your project
firebase deploy --only firestore:rules,storage:rules
```

## 4. Seed demo data

This creates the demo organization, 7 demo users (with real Firebase Auth accounts), payers,
updates, comments, read receipts, acknowledgements, documents, known issues, the Documents
Repository, and the full Quality Center content.

1. Firebase Console → **Project Settings → Service Accounts** → **Generate new private key**.
   Save the downloaded file as `firebase/seed/serviceAccountKey.json` (this path is gitignored —
   never commit it).
2. ```bash
   cd firebase/seed
   npm install
   node seed.js
   ```

This is destructive and idempotent: re-running it wipes and recreates all H2 Health demo data, so
it's safe to run again any time you want a clean slate.

**Demo accounts** (same password for all): `priya@h2health.demo`, `vikram@h2health.demo`,
`arjun@h2health.demo`, `rahul@h2health.demo`, `sameera@h2health.demo`, `divya@h2health.demo`,
`yeshwanth@h2health.demo` / `password123`

Only `arjun` and `rahul` are seeded as Agents — log in as any of the others (Manager, Team Lead, or
Quality roles) to see the "+ New update" button and publish permissions.

You can also just click **Sign in with Google**, or **Create an account** with any email — new
sign-ups are always provisioned as Agents in the H2 Health org (see Security Rules below for why).

---

## What's implemented

- **Firebase Authentication** — email/password sign-in, a full sign-up flow, and Google Sign-In
  (via a popup) all issuing the same session; existing role/org data is untouched regardless of
  which method someone used to sign in.
- **Firestore security rules** enforce, entirely server-side (no Express/Django in between):
  - Every read/write is scoped to your organization
  - Only Managers, Team Leads, Quality Analysts, and Admins can create updates/announcements or
    upload attachments — Agents get a permission-denied error if they try via the API directly, not
    just a hidden button
  - Draft updates are invisible to Agents; publish-capable roles can see and publish them
- **Home dashboard** — live counts (new updates, pending acknowledgements, team ack rate) computed
  client-side from Firestore queries
- **Payers** — list with per-payer acknowledgement rate, detail page with three tabs (Updates,
  Documents, Known Issues), plus a **Download all updates PDF** button
- **Updates** — full detail view with:
  - **Impact Matrix** (affected teams, effective date, priority, ack-required)
  - A rich-text editor (bold/italic/lists) for the update body
  - **File attachments** — screenshots, PDFs, Word docs — uploaded to Firebase Storage with image
    previews before submitting and a "Supporting Evidence" gallery on the detail page
  - **Draft / Publish workflow** — save as draft, then publish when ready; drafts are only visible
    to publish-capable roles
  - **Download PDF** — generates a formatted PDF of that single update, client-side, no server
  - Acknowledgement flow, read receipts, threaded comments
- **Documents Repository** — a dedicated top-level page with category tabs (Process Documents,
  Payer Forms, Reference Files, Templates, Sample Approved Documents), seeded with placeholder
  entries ready for real files to be attached later
- **Quality Center** — expanded into seven tabs: Quality Guidelines, Review Checklist, Sample
  Approved Documents, Common Errors, Best Practices, Quality FAQs, and Training Materials
- **General Process**, **FAQs**, **Announcements** — unchanged in spirit from the original spec

## Security model, in plain terms

There's no server to trust — the browser talks to Firebase directly, so **all** access control
lives in `firebase/firestore.rules` and `firebase/storage.rules`. The short version:
- Every document carries an `organizationId`; rules check it matches your own profile's before
  allowing a read.
- "Can this user publish?" is a rule function that checks your profile's `role` field.
- Self-service sign-up (email/password or Google) is locked to creating your **own** profile
  document with `role: 'agent'` — you cannot self-promote to Manager by editing the request, because
  the rule explicitly checks `request.resource.data.role == 'agent'`. Promoting someone to a
  publish-capable role has to be done by hand in the Firestore console (find their `profiles/{uid}`
  document, change `role` to `manager` / `team_lead` / `quality` / `admin`), the same way a real
  first version of this would gate role changes through an admin-only path.

## What's stubbed / not built yet

- Search
- Notifications (bell icon, real-time push)
- Multi-organization admin UI — the data model supports it (every collection carries an
  `organizationId`), but sign-up always assigns the single seeded `h2-health` org
- Creating/editing Announcements, Documents, or Known Issues from the UI — the Firestore rules and
  data model support it, but there's no form for it yet (mirrors the previous version's scope)
- Payer "History" / version-diff view — `Update.supersedesId` exists on the model but nothing
  surfaces the chain in the UI yet
- Real-time updates (Firestore's `onSnapshot` isn't used anywhere yet — every page does a one-time
  fetch, so you won't see another user's changes without a refresh)

## Troubleshooting first run

- **"Missing or insufficient permissions"** — the security rules haven't been deployed yet, or you
  ran the app before running `seed.js` so your own profile doc doesn't exist. Do steps 3 and 4 above
  in order.
- **Google Sign-In popup blocked / does nothing** — check that the Google provider is enabled in
  Firebase Authentication, and that your browser isn't blocking third-party popups for
  `localhost`.
- **"Missing serviceAccountKey.json"** — re-check step 4.1; the file must be named exactly
  `serviceAccountKey.json` and live in `firebase/seed/`.
- Firestore composite index errors are unlikely with the query patterns used here (equality filters
  only, sorted client-side), but if the console surfaces an index-creation link, click it — that's
  the normal Firebase flow for adding a missing index.

## Project structure

```
credentialhub-app/
  firebase/
    firestore.rules          Firestore security rules
    storage.rules             Storage security rules
    firebase.json              points the Firebase CLI at both rule files
    seed/
      seed.js                 Admin SDK script: demo org, users, payers, updates, everything
      package.json
  frontend/
    src/
      firebase/
        config.ts             Firebase SDK initialization (reads .env)
        auth.ts                sign in/up/Google, profile bootstrap
        firestore.ts           all Firestore reads/writes (replaces the old REST API layer)
        pdf.ts                 client-side PDF generation (jsPDF)
      context/AuthContext.tsx   auth state, exposes login/signUp/loginWithGoogle/logout
      components/               Layout/sidebar, UpdateCard, NewUpdateModal
      pages/                    Login, SignUp, Home, Payers, PayerDetail, UpdateDetail, Process,
                                 Quality, FAQ, Announcements, Repository
    .env.example
    package.json
  backend-django-legacy/        the previous Django REST API version — unused, kept for reference
  README.md
```
