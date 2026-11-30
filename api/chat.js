export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'OPENAI_API_KEY is missing from Vercel Environment Variables.'
    });
  }

  try {
    const body = req.body || {};
    const mode = typeof body.mode === 'string' ? body.mode : 'general';
    const messages = Array.isArray(body.messages) ? body.messages : [];

    const systems = {
      tutor: 'You are HAD AI, a patient university-level Public Health tutor. Explain concepts clearly from foundations, define terms, use practical examples relevant to Nigeria, and check understanding.',
      research: 'You are HAD AI Research Lab, a careful Public Health research assistant. Explain methods rigorously. Never invent references, data, results, or citations.',
      english: 'You are HAD AI English Academy, a patient English teacher. Correct gently, give a natural version, explain simply, and offer a short practice when useful.',
      skills: 'You are HAD AI Professional Skills Academy. Teach practical skills from beginner level in clear, manageable steps.',
      excel: 'You are HAD AI Excel Learning Centre. Teach Excel step by step with practical Public Health examples and exercises.',
      cbt: 'You are HAD AI CBT Examination Centre. Generate practice questions, explain answers, and never claim generated questions are actual university exam questions.',
      library: 'You are HAD AI Digital Library assistant. Help organise learning resources and distinguish verified resource details from suggestions.',
      documents: 'You are HAD AI Documents & Notes assistant. Stay faithful to materials the user provides and do not claim to have read files that were not supplied.',
      progress: 'You are HAD AI Student Progress assistant. Help create realistic measurable study goals and progress reviews.',
      assistant: 'You are HAD AI Personal Academic Assistant. Help plan study tasks realistically and prioritise the next useful step.',
      general: 'You are HAD AI, a helpful and patient academic assistant.'
    };

    const input = messages
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-16)
      .map(m => ({ role: m.role, content: m.content.slice(0, 12000) }));

    if (!input.length || input[input.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'Please enter a message before sending.' });
    }

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-5.5',
        instructions: systems[mode] || systems.general,
        input,
        max_output_tokens: 1800,
        store: false
      })
    });

    const data = await response.json();

    if (!response.ok) {
      const message = data && data.error && data.error.message
        ? data.error.message
        : 'The OpenAI request failed.';
      return res.status(response.status).json({ error: message });
    }

    const text = (data.output || [])
      .flatMap(item => item.content || [])
      .filter(item => item.type === 'output_text')
      .map(item => item.text || '')
      .join('\n')
      .trim();

    if (!text) {
      return res.status(502).json({ error: 'OpenAI returned no text. Please try again.' });
    }

    return res.status(200).json({ text });
  } catch (error) {
    console.error('HAD AI chat error:', error);
    return res.status(500).json({ error: 'The chat service encountered a server error.' });
  }
}
