import { createWorker } from 'tesseract.js';

export const runOcr = async (file, onProgress) => {
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress?.(Math.round((m.progress || 0) * 100));
      }
    }
  });

  const {
    data: { text }
  } = await worker.recognize(file);

  await worker.terminate();
  return text;
};
