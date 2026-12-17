/**
 * Rayfin serverless function for FinIn AI (/api/v1/ai/chat).
 * Reads GEMINI_API_KEY and GEMINI_MODEL from environment variables.
 */
export interface ChatRequest {
  message: string;
  history?: { role: 'user' | 'assistant'; text: string }[];
}

export async function handler(req: ChatRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  if (!apiKey || apiKey === 'your-gemini-api-key-here') {
    return {
      text: 'FinIn AI is not configured. Set GEMINI_API_KEY in .env on the Rayfin backend.',
      visuals: [],
      sources: [],
      follow_ups: [],
    };
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          ...(req.history ?? []).slice(-6).map((h) => ({
            role: h.role === 'user' ? 'user' : 'model',
            parts: [{ text: h.text }],
          })),
          { role: 'user', parts: [{ text: req.message }] },
        ],
      }),
    },
  );

  if (!res.ok) {
    return {
      text: `Gemini request failed (${res.status}). Check GEMINI_API_KEY and GEMINI_MODEL.`,
      visuals: [],
      sources: [],
      follow_ups: [],
    };
  }

  const data = (await res.json()) as any;
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'No response from Gemini.';
  return { text, visuals: [], sources: ['Fabric SQL (Rayfin)'], follow_ups: [] };
}
