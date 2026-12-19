# PatriotFuel

PatriotFuel is a browser app for comparing nutrition labels. Paste a label, correct any missing fields, and save the food to a local library. A one-day planner lists the servings it selected and calculates totals from the same food records you can inspect.

The frontend uses vanilla JavaScript, Vite, Tailwind CSS and DaisyUI. Text analysis and the example planner run without API keys or a user account.

## Try it locally

Use Node.js 22 or newer with npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. On **Analyze**, paste the following sample and click **Analyze**.

```text
Vanilla shake
Serving Size: 1 scoop
Calories 120
Protein 24g
Total Carbohydrate 4g
Total Fat 1g
Ingredients: Whey protein isolate, vanilla flavor
```

1. Look for 24 g of protein and whey isolate as the primary source.
2. Choose **Edit fields**, replace the ingredients with `Collagen peptides` and save. The score and source should change together.
3. Choose **Save to Library** and search for “Vanilla” under **Food Library**.
4. Under **Meal Plan**, select **2 meals + 2 snacks** and generate a plan. Reload the page to see the saved plan.

Food records, settings and the latest plan persist in this browser's local storage. Use sample data on a shared device.

## How the results work

- [Label parsing](src/lib/parse.js) looks for common English nutrition fields. Review the numbers before saving. The app stores missing amounts as zero when you save a food.
- [Source detection](src/lib/scoring.js) prefers the earliest recognized ingredient. It uses a fixed biological value (BV) table to estimate a score. Unknown sources receive a default reference of 59. Ingredient order and keyword matches cannot establish exact protein composition.
- [Meal planning](src/lib/mealPlan.js) checks food IDs and serving amounts and calculates totals locally. The local example picks one serving per slot using meal tags and scores. Saved items tagged only as `saved` generally won't be picked by this fallback. It does not optimize for calorie or protein targets.

This is an educational prototype. Its scores and sample plans are not dietary recommendations.

## Tests and build

```sh
npm test
npm run build
npm run preview
```

The tests use Node's built-in runner with no live API calls. Rebuild from source before previewing because the checked-in `dist/` is an older snapshot.

## Optional integrations

**Photo OCR.** Tesseract.js recognizes text in the browser. It may download worker and language files on first use. Check the text before choosing **Analyze OCR text**.

**Cloudflare Worker.** Leave `VITE_WORKER_BASE_URL` unset to keep text analysis and plan generation local. If configured, hard-to-parse labels and webpage text can be sent to the worker for Gemini parsing. Plan requests include goals, targets and the available foods. The client falls back locally on request failure or an unusable plan.

To run the worker locally, copy `.env.example` to `.env` in the project root and set `VITE_WORKER_BASE_URL=http://localhost:8787`. Copy `worker/.dev.vars.example` to `worker/.dev.vars`, then set `GEMINI_API_KEY` there. Keep that key out of all `VITE_` variables. Check that the model in [worker/src/index.js](worker/src/index.js) is available for your account. In a separate terminal run

```sh
cd worker
npx wrangler dev
```

Restart Vite after changing the environment. The default worker origin in [wrangler.toml](worker/wrangler.toml) expects the frontend at `http://localhost:5173`.

**Supabase.** For optional sign-in and sync, run [schema.sql](supabase/schema.sql) in a new Supabase project, enable email magic links, and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the frontend's `.env`. Signing in can upload foods already saved in this browser.
