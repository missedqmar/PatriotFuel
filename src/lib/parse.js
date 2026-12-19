import { parseViaAI } from './geminiClient.js';
import { computeProteinQuality, detectProteinSources } from './scoring.js';

const numberFromMatch = (match) => {
  if (!match) return null;
  const value = parseFloat(match[1]);
  return Number.isFinite(value) ? value : null;
};

const regexes = {
  serving_size_text: /serving\s*size\s*[:\-]?\s*([^\n\r]+)/i,
  calories: /calories\s*[:\-]?\s*(\d{1,4})/i,
  protein_g: /protein\s*[:\-]?\s*(\d{1,3}(?:\.\d+)?)\s*g/i,
  carbs_g: /(?:total\s*)?carb(?:ohydrate)?s?\s*[:\-]?\s*(\d{1,3}(?:\.\d+)?)\s*g/i,
  fat_g: /total\s*fat\s*[:\-]?\s*(\d{1,3}(?:\.\d+)?)\s*g/i,
  fiber_g: /fiber\s*[:\-]?\s*(\d{1,3}(?:\.\d+)?)\s*g/i
};

export const extractIngredientsText = (rawText) => {
  const full = rawText || '';
  const match = full.match(/ingredients\s*[:\-]\s*([\s\S]{0,1200})/i);
  if (!match) return '';
  const trimmed = match[1].split(/\n\s*\n|allergen|contains\s*:/i)[0];
  return trimmed.trim();
};

export const quickLocalParse = (rawText) => {
  const ingredients = extractIngredientsText(rawText);
  const parsed = {
    name_guess: (rawText || '').split('\n').map((line) => line.trim()).filter(Boolean)[0]?.slice(0, 80) || 'Unknown food',
    serving_size_text: rawText.match(regexes.serving_size_text)?.[1]?.trim() || '',
    calories: numberFromMatch(rawText.match(regexes.calories)),
    protein_g: numberFromMatch(rawText.match(regexes.protein_g)),
    carbs_g: numberFromMatch(rawText.match(regexes.carbs_g)),
    fat_g: numberFromMatch(rawText.match(regexes.fat_g)),
    fiber_g: numberFromMatch(rawText.match(regexes.fiber_g)),
    ingredients_text: ingredients,
    notes: 'Quick local parse',
    parse_confidence: 'Low'
  };

  const fieldsFound = ['calories', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g'].filter((key) => parsed[key] !== null).length;
  if (fieldsFound >= 4 && parsed.ingredients_text) {
    parsed.parse_confidence = 'High';
  } else if (fieldsFound >= 3) {
    parsed.parse_confidence = 'Medium';
  }

  return parsed;
};

const looksLikeWebpage = (rawText) => {
  const text = (rawText || '').toLowerCase();
  return text.includes('<html') || text.includes('www.') || text.includes('add to cart') || text.length > 2500;
};

export const parseInputToAnalysis = async (rawText) => {
  const local = quickLocalParse(rawText);
  let parsed = local;

  if (local.parse_confidence === 'Low' || looksLikeWebpage(rawText)) {
    try {
      const aiParsed = await parseViaAI(rawText);
      parsed = { ...local };
      // Keep locally detected values if the worker omits a field or guesses its type.
      for (const key of ['calories', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g']) {
        const value = aiParsed?.[key];
        if (Number.isFinite(value) && value >= 0) parsed[key] = value;
      }
      for (const key of ['name_guess', 'serving_size_text', 'ingredients_text', 'notes']) {
        const value = aiParsed?.[key];
        if (typeof value === 'string' && value.trim()) parsed[key] = value;
      }
      if (['Low', 'Medium', 'High'].includes(aiParsed?.parse_confidence)) {
        parsed.parse_confidence = aiParsed.parse_confidence;
      }
    } catch {
      parsed = local;
    }
  }

  return scoreLabel(parsed, rawText);
};

export const updateAnalysis = (analysis, fields) => {
  const edited = { ...analysis, ...fields };
  // A source may only appear in the original pasted text, outside the editable fields.
  if (edited.name_guess === analysis.name_guess && edited.ingredients_text === analysis.ingredients_text) {
    return edited;
  }
  return scoreLabel(edited);
};

const scoreLabel = (parsed, rawText = '') => {
  const sources = detectProteinSources({
    ingredientsText: parsed.ingredients_text,
    name: parsed.name_guess,
    rawText
  });

  const quality = computeProteinQuality({
    primarySource: sources.primarySource,
    detectedSources: sources.detectedSources
  });

  return {
    ...parsed,
    ...sources,
    quality_score: quality.score,
    bv_reference: quality.bvReference,
    explanation: quality.explanation
  };
};
