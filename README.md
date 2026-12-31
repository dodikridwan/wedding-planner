English | [Bahasa Indonesia](./README.id.md)

# WeddingPlanner

A private wedding planner web app built for a single couple to share. It runs on free tiers (Firebase Spark, Cloudflare Workers Free, and Google Apps Script) with strict two-account Google sign-in, daily email reminders, PDF summary export, and an optional AI Agent API for updating your data from chat.

![WeddingPlanner Banner](./public/og-image.png)

> Note on language: the app UI is written in Bahasa Indonesia and tailored to Indonesian wedding workflows (KUA documents, seserahan, mahar, and IDR currency). Both English and Indonesian setup guides are provided here.

## What it covers

- Budget tracking (*Rincian Biaya* & *Total Biaya*) in IDR with payment status and due dates (*Jatuh Tempo*)
- Vendor directory where marking a vendor as `Deal` syncs automatically into the budget list
- Guest list grouped by bride's side (*Pihak Wanita*) and groom's side (*Pihak Pria*)
- Seserahan and mahar checklists with budget vs actual spending
- KUA document checklist and workflow steps for both sides
- Task tracker with deadlines (*Batas Waktu*) and preparation schedule (*Jadwal Persiapan*)
- Two-page PDF summary export (keeps individual guest names out of the printed report)
- Daily email digest at 08:00 WIB for H-7, H-3, H-1, H-0, and overdue items via Cloudflare Cron + Google Apps Script
- Light and dark mode with 6 accent themes, plus an isolated example workspace so you can preview sample data without touching your real records

## Built-in AI Agent API (Optional)

WeddingPlanner includes a REST API on its Cloudflare Worker (`/api/agent/*`) so you can connect a personal AI bot (such as a WhatsApp or Telegram agent) to read summaries, add tasks, log vendor deposits, or update preparation schedules directly from chat without opening the web dashboard.

It is designed with narrow permissions:

- Disabled by default until you set `AGENT_API_TOKEN` in Cloudflare Secrets
- Authenticated with a dedicated bearer token compared in constant time (no Google login or admin access)
- Requires an `Idempotency-Key` header on `POST` requests so retries do not create duplicate entries
- Blocks access to notification recipients, theme settings, backups, and data reset
- No permanent delete endpoint: cancelled vendors are updated to status `Batal`, which automatically zeroes out their linked budget item

Full endpoint list and validation rules are documented in [docs/agent-api.md](./docs/agent-api.md).

## Tech stack

- Frontend: React 19, Vite, TypeScript, Tailwind CSS
- Auth & database: Firebase Authentication (Google Sign-In) and Cloud Firestore
- Hosting, API & daily cron: Cloudflare Workers (Static Assets + Cron Trigger)
- Email relay: Google Apps Script Web App (`scripts/apps-script/Code.gs`)

## Self-hosting

### Prerequisites

- Node.js 20+ (Node.js 22 recommended) and npm
- A Firebase project on the free Spark plan (Google Sign-In + Cloud Firestore enabled)
- A Cloudflare account on the Free plan
- Optional: a Gmail account for sending daily reminder emails via Google Apps Script

### 1. Clone and install

```bash
git clone https://github.com/dodikridwan/wedding-planner.git
cd wedding-planner
npm install
```

### 2. Configure your couple allowlist and Firebase project

Replace the placeholder values in these files with your own Firebase project details and your two verified Google emails:

1. `firebase-applet-config.json`: paste your Firebase web app config (`projectId`, `appId`, `apiKey`, `authDomain`, `storageBucket`, `messagingSenderId`).
2. `firestore.rules`: replace `partner1@example.com` and `partner2@example.com` inside `isAllowedCouple()`, then publish the rules in Firebase Console (Firestore Database -> Rules).
3. `wrangler.jsonc`: set `FIREBASE_PROJECT_ID` and `ALLOWED_EMAILS` (comma-separated, lowercase).
4. `src/utils/access.ts` (or a local `.env` file copied from `.env.example`): set your two allowed Google emails (`VITE_ALLOWED_EMAILS`).

Run locally to verify:

```bash
npm run dev
```

The app runs at `http://localhost:3000`.

### 3. Deploy to Cloudflare Workers

1. Push your configured repository to your own private GitHub repo.
2. In **Cloudflare Dashboard -> Workers & Pages -> Create -> Workers -> Connect to Git**, connect your repository with:
   - Production branch: `main`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Build variable: `NODE_VERSION` = `22`
3. In **Firebase Console -> Authentication -> Settings -> Authorized domains**, add your Cloudflare Worker domain (`<your-worker>.workers.dev` or custom domain) so Google Sign-In works in production.

### 4. Set secrets in Cloudflare Dashboard

Never commit secrets, `.env*`, `.dev.vars`, or Firebase Service Account JSON files to Git.

Open **Cloudflare Dashboard -> Workers & Pages -> your Worker -> Settings -> Variables and secrets -> Add -> Type: Secret** and add:

| Secret name | Required for | Where to get it |
| :--- | :--- | :--- |
| `FIREBASE_CLIENT_EMAIL` | Email reminders & Agent API | `client_email` from Firebase Service Account JSON |
| `FIREBASE_PRIVATE_KEY` | Email reminders & Agent API | `private_key` from Firebase Service Account JSON |
| `APPS_SCRIPT_URL` | Daily email reminders | Deployed Web App URL from Google Apps Script |
| `APPS_SCRIPT_SECRET_TOKEN` | Daily email reminders | Random string matching `SECRET_TOKEN` in Apps Script |
| `AGENT_API_TOKEN` | AI Agent API (optional) | Random 32+ character token for your AI chat bot |

### 5. Set up daily email reminders (Optional)

1. Open [script.google.com](https://script.google.com) with the Gmail account you want as the sender.
2. Create a new project and paste the contents of `scripts/apps-script/Code.gs`.
3. Go to **Project Settings -> Script Properties** and add `SECRET_TOKEN` (same value as `APPS_SCRIPT_SECRET_TOKEN` in Cloudflare) and optionally `SENDER_NAME`.
4. Click **Deploy -> New deployment -> Web app** with **Execute as: Me** and **Who has access: Anyone**.
5. Copy the Web App URL into `APPS_SCRIPT_URL` in Cloudflare Dashboard.

### Useful commands

```bash
npm run lint    # TypeScript check + Firestore security rules lint
npm test        # Run all unit tests
npm run build   # Build production bundle to dist/
npm run preview # Preview production build locally
```

## Want it set up for you?

If you want to use WeddingPlanner with your partner without setting up Firebase, Firestore rules, Cloudflare Workers, Google Apps Script, or a chat AI integration yourself, send me a message on [Telegram](https://t.me/dodikridwan) or [Instagram](https://instagram.com/dodikridwan) and I can prepare a private instance ready to use.

## Support

If this project came in handy, feel free to star the repo or leave a tip on Trakteer:

[![Trakteer](https://img.shields.io/badge/TRAKTEER-SUPPORT%20ME-be1e2d?style=for-the-badge)](https://trakteer.id/dodikridwan/tip)

## License

Distributed under the [PolyForm Noncommercial License 1.0.0](./LICENSE). Free for personal, non-commercial use. Commercial use, corporate use, and resale are not permitted without written permission.

---

> Find me on [Telegram](https://t.me/dodikridwan) · [Instagram](https://instagram.com/dodikridwan)
