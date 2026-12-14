/**
 * Bring-your-own-key AI client.
 * Supports OpenAI, Anthropic, Google Gemini, OpenRouter and any OpenAI-compatible
 * endpoint (Ollama, LM Studio, Groq, DeepSeek, Mistral...).
 */
import type { AIProvider, Settings } from '../types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  ai: Settings['ai'];
  messages: ChatMessage[];
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
}

export const PROVIDER_INFO: Record<AIProvider, { label: string; models: string[]; needsBaseUrl?: boolean; keyHint: string }> = {
  openai: {
    label: 'OpenAI',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
    keyHint: 'sk-...',
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    models: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-1', 'claude-3-5-sonnet-latest'],
    keyHint: 'sk-ant-...',
  },
  google: {
    label: 'Google Gemini',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    keyHint: 'AIza...',
  },
  openrouter: {
    label: 'OpenRouter',
    models: ['openai/gpt-4o-mini', 'anthropic/claude-sonnet-4.5', 'google/gemini-2.5-flash', 'meta-llama/llama-3.3-70b-instruct'],
    keyHint: 'sk-or-...',
  },
  custom: {
    label: 'Compatible OpenAI (Ollama, LM Studio, Groq...)',
    models: ['llama3.2', 'qwen2.5', 'mistral'],
    needsBaseUrl: true,
    keyHint: 'opcional',
  },
};

const DEFAULT_BASE: Record<Exclude<AIProvider, 'custom'>, string> = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta',
  openrouter: 'https://openrouter.ai/api/v1',
};

export function defaultSystemPrompt(language: 'es' | 'en') {
  return language === 'es'
    ? 'Eres el asistente de IA integrado en BestNotes, una app de notas y apuntes. Responde en español, de forma clara, útil y concisa. Cuando el usuario pida resumir, organizar o explicar sus notas, usa el contexto proporcionado. Usa Markdown cuando ayude a la legibilidad.'
    : 'You are the AI assistant built into BestNotes, a notes app. Answer clearly, helpfully and concisely. Use the provided note context when asked to summarize, organize or explain notes. Use Markdown when it improves readability.';
}

async function parseSSE(res: Response, onDelta: (chunk: string) => void, extract: (json: any) => string | undefined) {
  if (!res.body) throw new Error('Respuesta vacía del servidor');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const json = JSON.parse(data);
        const delta = extract(json);
        if (delta) {
          full += delta;
          onDelta(delta);
        }
      } catch {
        /* partial json — ignore */
      }
    }
  }
  return full;
}

export async function chat({ ai, messages, signal, maxTokens = 1200, temperature = 0.7 }: ChatOptions, onDelta?: (text: string) => void): Promise<string> {
  if (!ai.apiKey && ai.provider !== 'custom') {
    throw new Error('Añade tu API key en Ajustes → IA');
  }
  const stream = Boolean(onDelta);
  const base = (ai.baseUrl || (ai.provider !== 'custom' ? DEFAULT_BASE[ai.provider] : '')).replace(/\/+$/, '');
  if (!base) throw new Error('Configura la URL base del proveedor');

  if (ai.provider === 'anthropic') {
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const res = await fetch(`${base}/messages`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ai.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: ai.model,
        max_tokens: maxTokens,
        temperature,
        system: system || undefined,
        stream,
        messages: messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role, content: m.content })),
      }),
    });
    if (!res.ok) throw new Error(await errorText(res));
    if (!stream) {
      const json = await res.json();
      return (json.content ?? []).map((c: any) => c.text ?? '').join('');
    }
    return parseSSE(res, onDelta!, (j) => (j.type === 'content_block_delta' ? j.delta?.text : undefined));
  }

  if (ai.provider === 'google') {
    const url = `${base}/models/${encodeURIComponent(ai.model)}:${stream ? 'streamGenerateContent?alt=sse&' : 'generateContent?'}key=${encodeURIComponent(ai.apiKey)}`;
    const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const res = await fetch(url, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        contents: messages
          .filter((m) => m.role !== 'system')
          .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { temperature, maxOutputTokens: maxTokens },
      }),
    });
    if (!res.ok) throw new Error(await errorText(res));
    const extract = (j: any) => j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('');
    if (!stream) {
      const json = await res.json();
      return extract(json) ?? '';
    }
    return parseSSE(res, onDelta!, extract);
  }

  // OpenAI-compatible (OpenAI, OpenRouter, custom)
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(ai.apiKey ? { Authorization: `Bearer ${ai.apiKey}` } : {}),
      ...(ai.provider === 'openrouter' ? { 'HTTP-Referer': 'https://bestnotes.app', 'X-Title': 'BestNotes' } : {}),
    },
    body: JSON.stringify({
      model: ai.model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream,
    }),
  });
  if (!res.ok) throw new Error(await errorText(res));
  if (!stream) {
    const json = await res.json();
    return json.choices?.[0]?.message?.content ?? '';
  }
  return parseSSE(res, onDelta!, (j) => j.choices?.[0]?.delta?.content);
}

async function errorText(res: Response) {
  try {
    const data = await res.json();
    return data?.error?.message ?? data?.message ?? `Error ${res.status}`;
  } catch {
    return `Error ${res.status} ${res.statusText}`;
  }
}

export async function testConnection(ai: Settings['ai']): Promise<string> {
  const reply = await chat({
    ai,
    messages: [
      { role: 'system', content: 'Responde solo con la palabra OK.' },
      { role: 'user', content: 'ping' },
    ],
    maxTokens: 10,
  });
  return reply.trim() || 'OK';
}
