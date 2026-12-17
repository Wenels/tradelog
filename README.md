# TradeLog

A personal, single-trader trading journal and analytics web app built with Next.js (App Router), strict TypeScript, Tailwind CSS, Recharts, and Supabase (PostgreSQL + Auth + Private Storage). Designed for **XAUUSD**, **EURUSD**, and **GBPAUD** using a **4H Bias + 15M Zone** system, R-multiples, risk guardrails, and emotional/mistake tracking.

## Features
- **Accounts (Demo & Live isolated)**: Separate Demo and Live accounts with archive protection (`ON DELETE RESTRICT` on `trades.account_id`).
- **Position Size Calculator (`/calculator` & embedded in `/trades/new`)**: Live risk $, SL pips, lot size rounded **down** to broker `0.01` step, minimum-lot warning, and `max_risk_per_trade_usd` guardrail check.
- **Trades (`/trades`, `/trades/new`, `/trades/[id]`)**: Pre-trade checklist, system context, trade management (`BE hit`, `Partial`, `Reached TP after exit`), psychology/mistake tags, private WebP-compressed screenshot upload (`click` / `drag & drop` / `Ctrl+V`), lightbox viewer, and storage-first deletion cleanup.
- **Dashboard (`/`)**: Pre-trade reminder panel (top 3 active rules + top active weakness), consecutive-loss cooldown banner, risk guardrail banners, stats cards, equity curve + drawdown chart, monthly P&L calendar, count-based breakdowns, and one-click 15 sample trades seed.
- **System Edge Analytics (`/analytics`)**: Setup edge (`FVG`, `Breaker Block`, `Order Block`, `Supply-Demand`, `Other`, `Untagged`), session/direction/4H bias, recent 4H bias flip vs established trend, followed plan vs not, planned R:R vs achieved R, `BE hit → reached TP` cost tracker, timezone-aware day/hour heatmap, and win/loss streaks.
- **Psychology, Weaknesses & Rules (`/psychology`)**: Pre-trade emotion edge, mistake R-costs, post-loss tilt/revenge analysis, mental state trend, linked weakness auto-counting with 8-week trend chart, and active rules management.
- **Daily & Weekly Reviews (`/reviews`) & Journal (`/journal`)**: Green/red daily review calendar, automated Monday–Sunday weekly summary with "One thing to improve next week" saved as a weekly reflection, and searchable journal with guided writing prompts.
- **Exness CSV Import, Backup Export & Settings (`/settings`)**: Configurable IANA timezone, breakeven threshold, risk guardrails, fixed symbol pip sizes, custom mistake tags, 1 GB screenshot storage indicator, Exness CSV import with column mapping + SHA-256 duplicate prevention, and full CSV backup export.

---

## Tech Stack
- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript (`strict: true`, zero `any`)
- **Styling**: Tailwind CSS v4 (dark theme by default, responsive mobile & desktop shell)
- **Charts**: Recharts
- **Backend / Auth / Storage**: Supabase (`@supabase/ssr`, `@supabase/supabase-js`)
- **Hosting**: Vercel (Hobby free tier) + Supabase (Free tier: 500 MB DB, 1 GB storage)

---

## 1. Environment Variables

Create `.env.local` in the project root (copied from `.env.example`). Either `NEXT_PUBLIC_SUPABASE_ANON_KEY` or Supabase's newer `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is supported:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
# Or use Supabase's publishable key:
# NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

> **Security note:** Never commit `.env.local` or hardcode keys. Never use the `service_role` key in frontend or client-reachable code. Every table enforces Row Level Security (`auth.uid() = user_id`).

---

## 2. Supabase Database & Storage Setup

1. Create a free Supabase project.
2. Open **SQL Editor** in your Supabase Dashboard and run the full idempotent SQL from [`supabase/schema.sql`](./supabase/schema.sql).
   - Creates all 8 tables (`accounts`, `trades`, `trade_screenshots`, `daily_reviews`, `weaknesses`, `journal_entries`, `rules_to_remember`, `user_settings`), indexes (including `trades_user_import_hash_uidx` for CSV duplicate prevention and `trades_user_account_close_idx`), `set_updated_at()` trigger, `handle_new_user()` trigger, RLS policies, and the private `trade-screenshots` bucket.
   - If you already ran an earlier version of the schema before Phase 4, ensure `user_settings` has `timezone` (default `'Africa/Nairobi'`) and `breakeven_threshold_usd` (default `0.50`).
   - If the `storage.objects` policies at the bottom return a `must be owner of table objects` error, skip those 4 lines and create them manually under **Storage → Policies → `storage.objects`** for `authenticated` (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) with:
     ```sql
     bucket_id = 'trade-screenshots' AND (storage.foldername(name))[1] = auth.uid()::text
     ```

---

## 3. Single-User Auth Lock-Down (Disable New Signups)

Because TradeLog is for **one trader**:

1. Run the app locally (or on Vercel) and visit `/login`.
2. Click **Create Account**, sign up with your email and password, and confirm your email if required.
3. Once you can sign in, open your **Supabase Dashboard → Authentication → Sign In / Providers** (or **Authentication → Settings**):
   - Turn **OFF** **"Allow new users to sign up"**.
   - Keep **Email** provider enabled so you can still sign in with email & password.

---

## 4. Local Development & Production Preview

```bash
npm install
npm run build && npm run start
```

Open `http://localhost:3000`. Unauthenticated requests are redirected to `/login`. (Use `npm run dev` during active editing for hot reload.)

### Verification Commands

```bash
npm test
npx next typegen
npx tsc --noEmit
npm run lint
npm run build
```

---

## 5. Deploying to Vercel (Free Hobby Plan)

1. Push this repository (`main`) to GitHub/GitLab/Bitbucket.
2. Import the project in **Vercel → Add New Project**.
3. Add the environment variables in **Vercel → Project Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
4. Deploy.
5. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to your production URL, e.g. `https://tradelog-yourname.vercel.app`
   - Add **Redirect URLs**:
     - `https://tradelog-yourname.vercel.app/**`
     - `https://tradelog-yourname.vercel.app/auth/callback`
     - `http://localhost:3000/**`
