import { APP_CONFIG } from '../config.js';

const callWorker = async (path, payload) => {
  if (!APP_CONFIG.workerBaseUrl) throw new Error('Worker not configured');
  const res = await fetch(`${APP_CONFIG.workerBaseUrl}${path}`, {
    method: 'POST',
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed: ${res.status}`);
  }

  return res.json();
};

export const parseViaAI = (rawText) => callWorker('/api/parse', { rawText });

export const generatePlanViaAI = (payload) => callWorker('/api/plan', payload);
