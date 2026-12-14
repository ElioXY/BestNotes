import { chat, defaultSystemPrompt } from './client';
import type { Settings } from '../types';

const SYS_SUMMARY =
  'Eres un asistente de estudio. Resume en el idioma del texto original, con títulos cortos y viñetas. Destaca definiciones, fórmulas y fechas. Máximo 220 palabras.';

export async function aiSummarizeNotes(ai: Settings['ai'], text: string) {
  return chat({
    ai,
    maxTokens: 900,
    messages: [
      { role: 'system', content: `${SYS_SUMMARY}\n${defaultSystemPrompt(ai.language)}` },
      { role: 'user', content: `Resume estas notas:\n\n${text.slice(0, 14000)}` },
    ],
  });
}

export async function aiEditNotes(ai: Settings['ai'], text: string) {
  return chat({
    ai,
    maxTokens: 1600,
    messages: [
      {
        role: 'system',
        content:
          'Corrige la ortografía, la gramática y mejora la claridad manteniendo el significado y el idioma original. Devuelve solo el texto corregido, sin comentarios.',
      },
      { role: 'user', content: text.slice(0, 14000) },
    ],
  });
}

export async function aiTranslateNotes(ai: Settings['ai'], text: string, language: string) {
  return chat({
    ai,
    maxTokens: 1800,
    messages: [
      { role: 'system', content: `Traduce al ${language}. Devuelve solo la traducción.` },
      { role: 'user', content: text.slice(0, 14000) },
    ],
  });
}
