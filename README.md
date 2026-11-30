# TradeLog

A personal, single-trader trading journal and analytics web app built with Next.js (App Router), strict TypeScript, Tailwind CSS, and Supabase (PostgreSQL + Auth + Private Storage). Designed for **XAUUSD**, **EURUSD**, and **GBPAUD** using a **4H Bias + 15M Zone** system, R-multiples, and emotional/mistake tracking.

## Tech Stack
- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript (`strict: true`, zero `any`)
- **Styling**: Tailwind CSS v4 (dark theme by default, responsive mobile & desktop shell)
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
2. Open **SQL Editor** in your Supabase Dashboard and run the full SQL from [`supabase/schema.sql`](./supabase/schema.sql).
   - Creates all 8 tables (`accounts`, `trades`, `trade_screenshots`, `daily_reviews`, `weaknesses`, `journal_entries`, `rules_to_remember`, `user_settings`), indexes, `set_updated_at()` trigger, `handle_new_user()` trigger, RLS policies, and the private `trade-screenshots` bucket.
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

## 4. Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Unauthenticated requests are redirected to `/login`.

### Verification Commands

```bash
npx tsc --noEmit
npm run lint
npm run build
```

---

## 5. Deploying to Vercel (Free Hobby Plan)

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project in **Vercel → Add New Project**.
3. Add the environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Deploy.
5. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to your production URL, e.g. `https://tradelog-yourname.vercel.app`
   - Add **Redirect URLs**:
     - `https://tradelog-yourname.vercel.app/**`
     - `http://localhost:3000/**`
