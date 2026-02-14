# PatriotFuel MVP

PatriotFuel analyzes nutrition labels and ingredient text, estimates protein quality using BV-normalized scoring, and generates a 1-day meal plan that prioritizes high-quality protein.

## Tech
- Vite + vanilla JavaScript SPA
- Tailwind CSS + DaisyUI
- Tesseract.js (in-browser OCR)
- Cloudflare Worker proxy to Gemini (`gemini-2.0-flash`)
- Supabase optional auth + sync (local-first app)

## Setup

### 1) Frontend
```bash
npm install
cp .env.example .env
npm run dev
```

`VITE_WORKER_BASE_URL` should point to your worker URL, for local dev use `http://localhost:8787`.

### 2) Cloudflare Worker
```bash
cd worker
npm install -D wrangler
cp .dev.vars.example .dev.vars
npx wrangler dev
```

Add your `GEMINI_API_KEY` to `worker/.dev.vars`.

### 3) Supabase (optional)
If you want optional login + sync:
1. Create a Supabase project.
2. Run SQL from [supabase/schema.sql](supabase/schema.sql).
3. Enable email magic link auth in Supabase Auth settings.
4. Put values in `.env`:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

If Supabase values are missing, the app still works fully local-first.

## Worker Endpoints
- `POST /api/parse` body: `{ "rawText": "..." }`
- `POST /api/plan` body:
  ```json
  {
    "goal": "lose_weight",
    "proteinTarget": 140,
    "calorieTarget": 2200,
    "activityLevel": "moderate",
    "template": "3m1s",
    "availableFoods": []
  }
  ```

## Demo Seed Scenario
1. Open Analyze page, paste a collagen label text and click Analyze.
2. Confirm low score and collagen explanation, then click Save to Library.
3. Paste a whey isolate label text and Analyze.
4. Confirm high score and save it.
5. Open Meal Plan page and generate a 1-day plan.
6. Observe reasoning showing preference toward higher-quality protein sources.

## Notes
- No medical claims are made.
- UI includes educational-use disclaimer.
- The app avoids any GLP-1 dosing advice.
