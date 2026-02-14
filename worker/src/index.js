const MODEL = 'gemini-2.0-flash';

const jsonResponse = (data, status = 200, origin = '*') =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization'
    }
  });

const resolveOrigin = (request, env) => {
  const reqOrigin = request.headers.get('Origin') || '';
  const allowlist = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (allowlist.length === 0) return '*';
  if (allowlist.includes(reqOrigin)) return reqOrigin;
  return allowlist[0];
};

const parseGeminiJson = async (response) => {
  const json = await response.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  try {
    return JSON.parse(text);
  } catch {
    return { error: 'Model did not return valid JSON', raw: text };
  }
};

const callGemini = async (env, systemInstruction, userPayload) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;

  const body = {
    system_instruction: {
      parts: [{ text: systemInstruction }]
    },
    contents: [{ role: 'user', parts: [{ text: userPayload }] }],
    generationConfig: {
      temperature: 0.2,
      response_mime_type: 'application/json',
      responseMimeType: 'application/json'
    }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gemini request failed: ${response.status} ${text}`);
  }

  return parseGeminiJson(response);
};

const parsePrompt = `You are a strict nutrition parser. Return ONLY valid JSON.
Required JSON shape:
{
  "name_guess": string,
  "serving_size_text": string,
  "calories": number|null,
  "protein_g": number|null,
  "carbs_g": number|null,
  "fat_g": number|null,
  "fiber_g": number|null,
  "ingredients_text": string,
  "notes": string,
  "parse_confidence": "High"|"Medium"|"Low"
}
Rules:
- Extract from noisy webpage text when possible.
- Do not invent values.
- If unknown, use null for numeric fields and empty string for text.
- Keep parse_confidence realistic.
`;

const planPrompt = `You are a meal planning engine for PatriotFuel.
Return ONLY valid JSON with shape:
{
  "meals": [
    {"meal_name":"Breakfast|Lunch|Dinner|Snack", "items":[{"food_id":"string","servings":number}]}
  ],
  "totals": {"protein_g":number,"calories":number,"carbs_g":number,"fat_g":number,"fiber_g":number},
  "reasoning": ["string", "string", "string"],
  "missing_foods_suggestions": ["food_id"]
}
Critical rules:
- Use ONLY food_id values present in availableFoods from the user payload.
- No invented foods.
- Prioritize higher score foods for muscle-building protein quality.
- Respect template: 3m1s => 4 meal slots, 2m2s => still output Breakfast/Lunch/Dinner/Snack but bias lunch+snack lighter.
- If food variety is insufficient, rely more on higher score built-in options and return up to 5 missing_foods_suggestions from available food_ids only.
- Keep explanation educational, no medical claims.
`;

export default {
  async fetch(request, env) {
    const origin = resolveOrigin(request, env);

    if (request.method === 'OPTIONS') {
      return jsonResponse({ ok: true }, 200, origin);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse({ error: 'Missing GEMINI_API_KEY' }, 500, origin);
    }

    const url = new URL(request.url);

    try {
      if (request.method === 'POST' && url.pathname === '/api/parse') {
        const { rawText } = await request.json();
        if (!rawText || typeof rawText !== 'string') {
          return jsonResponse({ error: 'rawText is required' }, 400, origin);
        }

        const result = await callGemini(
          env,
          parsePrompt,
          `Parse this text into strict nutrition JSON:\n\n${rawText.slice(0, 16000)}`
        );

        return jsonResponse(result, 200, origin);
      }

      if (request.method === 'POST' && url.pathname === '/api/plan') {
        const payload = await request.json();
        const availableFoods = payload?.availableFoods || [];

        if (!Array.isArray(availableFoods) || availableFoods.length === 0) {
          return jsonResponse({ error: 'availableFoods is required' }, 400, origin);
        }

        const result = await callGemini(
          env,
          planPrompt,
          `Generate 1 day meal plan from this payload:\n${JSON.stringify(payload).slice(0, 16000)}`
        );

        return jsonResponse(result, 200, origin);
      }

      return jsonResponse({ error: 'Not found' }, 404, origin);
    } catch (error) {
      return jsonResponse({ error: error.message || 'Worker error' }, 500, origin);
    }
  }
};
