export function getModelPool() {
  return ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
}

export function extractTextFromResponse(data) {
  return (data?.candidates ?? [])
    .flatMap((candidate) => candidate?.content?.parts ?? [])
    .filter((part) => typeof part?.text === 'string')
    .map((part) => part.text)
    .join('\n')
    .trim() || '';
}

export function normalizeContents(contents, messages) {
  if (Array.isArray(contents)) {
    return contents.flatMap((content) => {
      if (typeof content === 'string') {
        return content.trim() ? [{ role: 'user', parts: [{ text: content }] }] : [];
      }
      if (!content || typeof content !== 'object') return [];
      if (Array.isArray(content.parts) && content.parts.length > 0) {
        const role = content.role === 'model' ? 'model' : 'user';
        const parts = content.parts.filter((part) => (
          typeof part === 'string'
            ? part.trim()
            : typeof part?.text === 'string'
              ? part.text.trim()
              : typeof part?.inlineData?.mimeType === 'string' && typeof part.inlineData?.data === 'string'
        )).map((part) => typeof part === 'string' ? { text: part } : part);
        return parts.length ? [{ ...content, role, parts }] : [];
      }
      if (typeof content.text === 'string' && content.text.trim()) {
        return [{ role: content.role === 'model' ? 'model' : 'user', parts: [{ text: content.text }] }];
      }
      return [];
    });
  }

  if (!Array.isArray(messages)) return [];
  return messages.flatMap((message) => {
    const text = typeof message?.content === 'string'
      ? message.content
      : typeof message?.text === 'string'
        ? message.text
        : '';
    if (!text.trim()) return [];
    const role = message.role === 'assistant' || message.role === 'model' ? 'model' : 'user';
    return [{ role, parts: [{ text }] }];
  });
}

export function normalizeSystemInstruction(systemInstruction, fallbackPrompt = 'You are HAD AI, a fast and helpful personal assistant.') {
  if (typeof systemInstruction === 'string') {
    return { parts: [{ text: systemInstruction.trim() || fallbackPrompt }] };
  }
  if (systemInstruction == null) return { parts: [{ text: fallbackPrompt }] };
  if (Array.isArray(systemInstruction)) {
    const parts = systemInstruction
      .filter((part) => part != null)
      .map((part) => typeof part === 'string' ? { text: part } : part)
      .filter((part) => typeof part?.text !== 'string' || part.text.trim());
    return { parts: parts.length ? parts : [{ text: fallbackPrompt }] };
  }
  if (typeof systemInstruction === 'object') {
    if (Array.isArray(systemInstruction.parts) && systemInstruction.parts.length) return systemInstruction;
    if (typeof systemInstruction.text === 'string') {
      return { parts: [{ text: systemInstruction.text.trim() || fallbackPrompt }] };
    }
  }
  return { parts: [{ text: fallbackPrompt }] };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { contents, messages, systemInstruction } = req.body ?? {};
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();

    if (!apiKey) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is missing in Vercel Environment Variables.' });
    }

    const normalizedContents = normalizeContents(contents, messages);
    if (!normalizedContents.length) {
      return res.status(400).json({ error: 'Request body must include messages or a non-empty contents array.' });
    }

    const activePrompt = normalizeSystemInstruction(systemInstruction);
    const models = getModelPool();
    let lastErrorDetails = null;

    for (const model of models) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: normalizedContents,
            systemInstruction: activePrompt,
            generationConfig: {
              thinkingConfig: { thinkingLevel: "low" }
            }
          })
        });

        let data = {};
        try {
          data = await response.json();
        } catch {
          data = {};
        }

        if (response.ok && data.candidates) {
          const text = extractTextFromResponse(data);
          if (text) return res.status(200).json({ text, raw: data });
        }

        lastErrorDetails = data.error?.message || JSON.stringify(data);
      } catch (err) {
        lastErrorDetails = err.message;
      }
    }

    return res.status(500).json({ error: `Gemini API Error: ${lastErrorDetails}` });
  } catch (err) {
    return res.status(500).json({ error: 'Server Exception: ' + err.message });
  }
}
