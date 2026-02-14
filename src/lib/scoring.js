export const BV_REFERENCE = {
  whey_isolate: 104,
  whole_egg: 100,
  milk: 91,
  fish: 83,
  beef: 80,
  chicken: 79,
  casein: 77,
  soy: 74,
  pea: 65,
  rice: 59,
  wheat_gluten: 54,
  collagen: 20
};

const SOURCE_RULES = [
  { key: 'whey_isolate', label: 'whey isolate', terms: ['whey isolate', 'whey protein isolate', 'wpi'] },
  { key: 'whole_egg', label: 'whole egg', terms: ['egg', 'egg white', 'whole egg'] },
  { key: 'milk', label: 'milk', terms: ['milk protein', 'skim milk', 'milk'] },
  { key: 'casein', label: 'casein', terms: ['casein', 'micellar casein'] },
  { key: 'chicken', label: 'chicken', terms: ['chicken', 'chicken breast'] },
  { key: 'beef', label: 'beef', terms: ['beef'] },
  { key: 'fish', label: 'fish', terms: ['fish', 'tuna', 'salmon', 'cod'] },
  { key: 'soy', label: 'soy', terms: ['soy', 'soy protein isolate', 'tofu', 'edamame', 'tempeh'] },
  { key: 'pea', label: 'pea', terms: ['pea protein', 'pea isolate', 'pea'] },
  { key: 'rice', label: 'rice', terms: ['rice protein', 'brown rice protein', 'rice'] },
  { key: 'wheat_gluten', label: 'wheat gluten', terms: ['wheat gluten', 'seitan', 'gluten'] },
  { key: 'collagen', label: 'collagen', terms: ['collagen', 'collagen peptides', 'gelatin'] }
];

export const getSourceRules = () => SOURCE_RULES;

export const qualityTier = (score) => {
  if (score >= 80) return 'High';
  if (score >= 50) return 'Medium';
  return 'Low';
};

export const detectProteinSources = ({ ingredientsText = '', name = '', rawText = '' }) => {
  const haystack = `${ingredientsText} ${name} ${rawText}`.toLowerCase();
  const ingredientOnly = (ingredientsText || '').toLowerCase();

  const found = SOURCE_RULES.filter((rule) => rule.terms.some((term) => haystack.includes(term)));

  let primary = null;
  if (ingredientOnly) {
    const indexed = [];
    SOURCE_RULES.forEach((rule) => {
      rule.terms.forEach((term) => {
        const idx = ingredientOnly.indexOf(term);
        if (idx >= 0) indexed.push({ rule, idx });
      });
    });
    indexed.sort((a, b) => a.idx - b.idx);
    if (indexed.length) primary = indexed[0].rule;
  }

  if (!primary && found.length) {
    primary = found[0];
  }

  return {
    detectedSources: found.map((item) => item.label),
    primarySource: primary?.label || 'unknown'
  };
};

export const computeProteinQuality = ({ primarySource, detectedSources = [] }) => {
  const sourceRule = SOURCE_RULES.find((rule) => rule.label === primarySource);
  const bv = sourceRule ? BV_REFERENCE[sourceRule.key] : 59;

  let score = Math.round(Math.min(100, (bv / 104) * 100));
  const explanation = [];

  if (sourceRule?.key === 'collagen') {
    score = Math.min(score, 35);
    explanation.push('Primary protein is collagen/gelatin, which is incomplete for muscle-building use.');
  }

  const collagenSecondary = detectedSources.some((source) => source === 'collagen') && sourceRule?.key !== 'collagen';
  if (collagenSecondary) {
    score = Math.max(0, score - 10);
    explanation.push('Collagen appears as a secondary source, so a small quality penalty was applied.');
  }

  explanation.push(`Primary source BV reference: ${bv}.`);
  explanation.push(`${qualityTier(score)} quality tier (${score}/100).`);

  return {
    score,
    bvReference: bv,
    explanation: explanation.slice(0, 3)
  };
};
