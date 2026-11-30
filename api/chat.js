export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { contents, systemInstruction } = req.body;
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();

    if (!apiKey) {
      return res.status(400).json({ error: 'GEMINI_API_KEY is missing in Vercel Environment Variables.' });
    }

    const activePrompt = systemInstruction || "You are HAD AI, a fast and helpful personal assistant.";
    
    // Current active models for AQ. keys: 3.5 Flash-Lite (fastest) with 4 Hydrogen fallback
    const models = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
    let lastErrorDetails = null;

    for (const model of models) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents,
            systemInstruction: { parts: [{ text: activePrompt }] },
            generationConfig: {
              thinkingConfig: { thinkingLevel: "low" }
            }
          })
        });

        const data = await response.json();

        if (response.ok && data.candidates) {
          return res.status(200).json(data);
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
