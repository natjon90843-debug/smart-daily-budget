/**
 * Smart Daily Budget — Secure Gemini API Proxy
 * ─────────────────────────────────────────────
 * Deploy on Railway.app (free):
 *   1. Push this folder to a GitHub repo
 *   2. Go to railway.app → New Project → Deploy from GitHub
 *   3. Add environment variable: GEMINI_API_KEY = your key
 *   4. Railway gives you a URL like: https://smart-proxy.up.railway.app
 *   5. Put that URL in your app (no API key in the app ever)
 *
 * Your Gemini API key NEVER leaves this server.
 * The mobile app sends requests here → this server calls Gemini → returns reply.
 */

import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { GoogleGenAI } from '@google/genai';

const app = express();
const PORT = process.env.PORT || 3000;

// ── Gemini client — key loaded from environment variable, never hardcoded ──
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(express.json());

// CORS — allow requests from your Capacitor Android WebView
app.use(cors({
  origin: '*', // tighten this to your app's domain in production if needed
  methods: ['POST', 'GET', 'OPTIONS'],
  allowedHeaders: ['Content-Type'],
}));

// ── Rate limiting — protect against abuse ─────────────────────────────────
// Max 30 requests per user per 10 minutes
const limiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a few minutes.' },
});
app.use('/api/', limiter);

// ── Health check ───────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    status: 'Smart Daily Budget Proxy running',
    version: '1.0.0',
  });
});

// ── Main AI chat endpoint ──────────────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
  const { userPrompt, financialContext } = req.body;

  // Validate input
  if (!userPrompt || typeof userPrompt !== 'string') {
    return res.status(400).json({ error: 'userPrompt is required' });
  }
  if (userPrompt.length > 1000) {
    return res.status(400).json({ error: 'Message too long' });
  }

  // Build the full prompt with financial context
  const fullPrompt = `You are a friendly, expert personal finance advisor in the Smart Daily Budget mobile app.

${financialContext || ''}

User question: ${userPrompt}

Give concise, personalized, actionable financial advice. Be encouraging and warm. Keep it under 150 words. Use 1-2 emojis max. Reference their actual numbers when helpful.`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',   // best free model for fast mobile chat
      contents: fullPrompt,
    });

    return res.json({ reply: response.text });

  } catch (error) {
    console.error('[Gemini Error]', error.message);

    // Return helpful error without exposing internals
    if (error.message?.includes('API_KEY')) {
      return res.status(500).json({ error: 'Server configuration error. Contact support.' });
    }
    if (error.message?.includes('QUOTA')) {
      return res.status(429).json({ error: 'AI quota exceeded. Please try again tomorrow.' });
    }
    return res.status(500).json({ error: 'Failed to get AI response. Please try again.' });
  }
});

// ── Start server ───────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ Smart Daily Budget Proxy running on port ${PORT}`);
  console.log(`   Gemini key configured: ${process.env.GEMINI_API_KEY ? 'YES' : 'NO ⚠️'}`);
});
