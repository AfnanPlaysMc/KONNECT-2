import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import * as webpush from 'web-push';

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

// Load Firebase web config cleanly to verify ID tokens via Identity Toolkit REST API
let firebaseApiKey = '';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
  firebaseApiKey = raw.apiKey || '';
} catch (err) {
  console.warn('Could not load firebase-applet-config.json on server:', err);
}

// Configure Web Push VAPID keys strictly on the server (100% free & keyless)
let vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
let vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';
if (!vapidPublicKey || !vapidPrivateKey) {
  const generated = webpush.generateVAPIDKeys();
  vapidPublicKey = generated.publicKey;
  vapidPrivateKey = generated.privateKey;
}
webpush.setVapidDetails(
  'mailto:support@oxastudios.app',
  vapidPublicKey,
  vapidPrivateKey
);

async function verifyFirebaseIdToken(authHeader?: string): Promise<{ uid: string; email?: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseApiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: Array<{ localId?: string; email?: string }> };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return { uid: user.localId, email: user.email };
  } catch {
    return null;
  }
}

function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    const allowedSuffixes = [
      'fcm.googleapis.com',
      'android.googleapis.com',
      'updates.push.services.mozilla.com',
      'push.services.mozilla.com',
      'push.apple.com',
      'notify.windows.com',
    ];
    return allowedSuffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

// ==========================================
// Safe Recursive-Descent Arithmetic Evaluator (no eval)
// ==========================================
function evaluateMathExpression(raw: string): number | null {
  const cleaned = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\^/g, '**')
    .trim();

  if (!/^[0-9+\-*/().\s*%]+$/.test(cleaned)) return null;
  if (!/\d/.test(cleaned)) return null;

  let pos = 0;
  const expr = cleaned.replace(/\s+/g, '');

  const parseExpression = (): number => {
    let val = parseTerm();
    while (pos < expr.length && (expr[pos] === '+' || expr[pos] === '-')) {
      const op = expr[pos++];
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (pos < expr.length && (expr[pos] === '*' || expr[pos] === '/' || expr[pos] === '%')) {
      if (expr[pos] === '*' && expr[pos + 1] === '*') break;
      const op = expr[pos++];
      const right = parsePower();
      if (op === '*') val *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        val /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero');
        val %= right;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    let base = parseUnary();
    if (expr[pos] === '*' && expr[pos + 1] === '*') {
      pos += 2;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (expr[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (expr[pos] === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (expr[pos] === '(') {
      pos++;
      const val = parseExpression();
      if (expr[pos] !== ')') throw new Error('Unmatched parenthesis');
      pos++;
      return val;
    }
    const start = pos;
    while (pos < expr.length && /[0-9.]/.test(expr[pos])) {
      pos++;
    }
    if (start === pos) throw new Error('Invalid token');
    const num = Number(expr.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  };

  try {
    const result = parseExpression();
    if (pos !== expr.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

// ==========================================
// Free Keyless Neurox AI Engine (Zero API Keys)
// ==========================================
async function fetchFreeWeather(cityQuery: string): Promise<string | null> {
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) return null;
    const geoData = (await geoRes.json()) as {
      results?: Array<{ name: string; country?: string; admin1?: string; latitude: number; longitude: number }>;
    };
    const place = geoData.results?.[0];
    if (!place) return null;

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&temperature_unit=celsius&wind_speed_unit=kmh`
    );
    if (!wxRes.ok) return null;
    const wxData = (await wxRes.json()) as {
      current?: {
        temperature_2m: number;
        relative_humidity_2m: number;
        apparent_temperature: number;
        weather_code: number;
        wind_speed_10m: number;
      };
    };
    const c = wxData.current;
    if (!c) return null;

    const codeLabels: Record<number, string> = {
      0: 'Clear sky',
      1: 'Mainly clear',
      2: 'Partly cloudy',
      3: 'Overcast',
      45: 'Foggy',
      48: 'Rime fog',
      51: 'Light drizzle',
      53: 'Moderate drizzle',
      55: 'Dense drizzle',
      61: 'Slight rain',
      63: 'Moderate rain',
      65: 'Heavy rain',
      71: 'Light snow',
      73: 'Moderate snow',
      75: 'Heavy snow',
      80: 'Rain showers',
      81: 'Moderate showers',
      82: 'Heavy showers',
      95: 'Thunderstorm',
    };

    const tempF = Math.round((c.temperature_2m * 9) / 5 + 32);
    const label = codeLabels[c.weather_code] || 'Current conditions';
    const location = [place.name, place.admin1, place.country].filter(Boolean).join(', ');
    return `Weather in ${location}: ${label}, ${Math.round(c.temperature_2m)}°C (${tempF}°F), feels like ${Math.round(
      c.apparent_temperature
    )}°C. Humidity ${c.relative_humidity_2m}%, Wind ${Math.round(c.wind_speed_10m)} km/h.`;
  } catch {
    return null;
  }
}

async function fetchFreeDictionary(word: string): Promise<string | null> {
  try {
    const clean = word.trim().toLowerCase().replace(/[^a-z-]/g, '');
    if (!clean) return null;
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{
      word: string;
      phonetic?: string;
      meanings?: Array<{
        partOfSpeech?: string;
        definitions?: Array<{ definition?: string; example?: string }>;
      }>;
    }>;
    const entry = data?.[0];
    const meaning = entry?.meanings?.[0];
    const def = meaning?.definitions?.[0];
    if (!def?.definition) return null;
    const pos = meaning?.partOfSpeech ? `(${meaning.partOfSpeech}) ` : '';
    const ex = def.example ? `\nExample: "${def.example}"` : '';
    return `${entry.word}${entry.phonetic ? ` ${entry.phonetic}` : ''} — ${pos}${def.definition}${ex}`;
  } catch {
    return null;
  }
}

async function fetchFreeWikipediaSummary(topic: string): Promise<string | null> {
  try {
    const searchRes = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topic)}&srlimit=1&format=json`
    );
    if (!searchRes.ok) return null;
    const searchData = (await searchRes.json()) as {
      query?: { search?: Array<{ title: string }> };
    };
    const title = searchData?.query?.search?.[0]?.title;
    if (!title) return null;

    const sumRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
    );
    if (!sumRes.ok) return null;
    const sumData = (await sumRes.json()) as { extract?: string; title?: string };
    if (!sumData?.extract) return null;
    const short = sumData.extract.length > 520 ? `${sumData.extract.slice(0, 517)}...` : sumData.extract;
    return `${sumData.title || title}: ${short}`;
  } catch {
    return null;
  }
}

async function generateFreeNeuroxReply(prompt: string): Promise<string> {
  const clean = prompt.trim();
  const lower = clean.toLowerCase();

  // 1. Identity & Konnect help
  if (/^(hi|hello|hey|yo|hola|salam|assalam|good morning|good evening)\b/i.test(lower)) {
    return 'Hey! I am Neurox AI, built right into Konnect — powered by & made in SPARK™ ENGINE By Oxa Studios (founded by Afnan Wazir). Ask me about weather, word definitions, math, unit conversions, message drafts, summaries, or general knowledge — 100% free with zero API keys needed.';
  }

  if (/who (built|made|created|founded) (you|konnect|oxa|spark)|about neurox|about oxa|about spark/i.test(lower)) {
    return 'Konnect is powered by & made in SPARK™ ENGINE By Oxa Studios (founded by Afnan Wazir), with Neurox AI built right in. Everything runs smoothly without paid APIs.';
  }

  if (/what can (you|konnect) do|help|features|how to use konnect/i.test(lower)) {
    return [
      'Here is what you can do in Konnect by Oxa Studios:',
      '1. Chat in real time with reply quotes, message edits, reactions, voice notes, and drag-and-drop photos.',
      '2. Place free voice and video calls (with native Konnect Voice UI and clean Video mode).',
      '3. Share 24-hour text or photo Stories with Konnections, Close Konnections, or Custom lists.',
      '4. Sign in with Google and sync your Kontacts.',
      '5. Ask Neurox AI for math, weather ("weather in Tokyo"), definitions ("define resilience"), drafts, summaries, or switch to Wikipedia mode anytime.',
    ].join('\n');
  }

  // 2. Date / Time
  if (/^(what('s| is) the )?(date|today('s)? date|day is it|time)/i.test(lower)) {
    const now = new Date();
    return `Current server UTC date & time: ${now.toUTCString()}.`;
  }

  // 3. Percentages ("15% of 240")
  const pctMatch = lower.match(/^(\d+(?:\.\d+)?)\s*%\s*of\s*(\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const total = Number(pctMatch[2]);
    const val = (pct / 100) * total;
    return `${pct}% of ${total} = ${Number(val.toFixed(6))}`;
  }

  // 4. Unit Conversions
  const unitMatch = lower.match(/^(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*(km|kilometers?|mi|miles?|kg|lbs?|pounds?|c|celsius|f|fahrenheit|cm|in|inches|m|ft|feet)\s+(?:to|in)\s+(km|kilometers?|mi|miles?|kg|lbs?|pounds?|c|celsius|f|fahrenheit|cm|in|inches|m|ft|feet)$/i);
  if (unitMatch) {
    const n = Number(unitMatch[1]);
    const from = unitMatch[2].toLowerCase();
    const to = unitMatch[3].toLowerCase();
    const norm = (u: string) => {
      if (u.startsWith('km') || u.startsWith('kilo')) return 'km';
      if (u === 'mi' || u.startsWith('mile')) return 'mi';
      if (u === 'kg') return 'kg';
      if (u.startsWith('lb') || u.startsWith('pound')) return 'lb';
      if (u === 'c' || u.startsWith('cel')) return 'c';
      if (u === 'f' || u.startsWith('fah')) return 'f';
      if (u === 'cm') return 'cm';
      if (u === 'in' || u.startsWith('inch')) return 'in';
      if (u === 'm') return 'm';
      if (u === 'ft' || u === 'feet') return 'ft';
      return u;
    };
    const u1 = norm(from);
    const u2 = norm(to);
    const conversions: Record<string, number> = {
      'km->mi': n * 0.621371,
      'mi->km': n / 0.621371,
      'kg->lb': n * 2.20462,
      'lb->kg': n / 2.20462,
      'c->f': (n * 9) / 5 + 32,
      'f->c': ((n - 32) * 5) / 9,
      'cm->in': n / 2.54,
      'in->cm': n * 2.54,
      'm->ft': n * 3.28084,
      'ft->m': n / 3.28084,
    };
    const converted = conversions[`${u1}->${u2}`];
    if (converted !== undefined) {
      return `${n} ${u1} = ${Number(converted.toFixed(4))} ${u2}`;
    }
  }

  // 5. Math Expressions
  const strippedMath = clean.replace(/^(calculate|compute|what is|solve)\s+/i, '').replace(/\?$/, '');
  const mathResult = evaluateMathExpression(strippedMath);
  if (mathResult !== null) {
    return `${strippedMath} = ${Number(mathResult.toFixed(8))}`;
  }

  // 6. Live Weather (Open-Meteo keyless)
  const wxMatch = clean.match(/(?:weather|forecast|temperature)(?:\s+(?:in|for|at))?\s+([a-zA-Z\s,.-]{2,40})/i);
  if (wxMatch) {
    const city = wxMatch[1].replace(/[?!.]+$/, '').trim();
    const wxReply = await fetchFreeWeather(city);
    if (wxReply) return wxReply;
  }

  // 7. Dictionary Definition (Free Dictionary API)
  const defMatch = clean.match(/^(?:define|meaning of|definition of|what does)\s+([a-zA-Z-]+)(?:\s+mean)?\??$/i);
  if (defMatch) {
    const defReply = await fetchFreeDictionary(defMatch[1]);
    if (defReply) return defReply;
  }

  // 8. Summarize helper
  if (/^(summarize|tl;dr|tldr)\b[:\s-]*/i.test(lower)) {
    const body = clean.replace(/^(summarize|tl;dr|tldr)\b[:\s-]*/i, '').trim();
    if (!body) {
      return 'Paste a paragraph after "Summarize:" and I will condense the key points for you.';
    }
    const sentences = body.split(/(?<=[.!?])\s+/).filter(Boolean);
    if (sentences.length <= 2) return `Summary: ${body}`;
    return `Key Summary:\n• ${sentences[0]}\n• ${sentences[Math.floor(sentences.length / 2)]}\n• ${sentences[sentences.length - 1]}`;
  }

  // 9. Message / Email drafting helper
  if (/^(draft|write)\s+(a|an)?\s*(short\s+)?(message|reply|email|note|bio)/i.test(lower)) {
    const topic = clean.replace(/^(draft|write)\s+(a|an)?\s*(short\s+)?(message|reply|email|note|bio)\s*(about|for|to)?\s*/i, '').trim();
    return [
      `Here is a clean draft${topic ? ` regarding "${topic}"` : ''}:`,
      '',
      `Hi there — just reaching out${topic ? ` about ${topic}` : ''}. Let me know when you have a quick minute to connect here on Konnect so we can align on next steps. Thanks!`,
    ].join('\n');
  }

  // 10. General Knowledge Auto-Lookup via Wikipedia
  const wikiTopic = clean
    .replace(/^(who is|who was|what is|what are|tell me about|explain|history of|search)\s+/i, '')
    .replace(/[?!.]+$/, '')
    .trim();

  if (wikiTopic.length >= 2) {
    const wikiSummary = await fetchFreeWikipediaSummary(wikiTopic);
    if (wikiSummary) return wikiSummary;
  }

  return `I analyzed "${clean}". Try asking for live weather (e.g. "Weather in Tokyo"), a word definition ("Define resilience"), quick math ("(240 * 15) / 100"), unit conversion ("12 km to miles"), a draft ("Draft a message about meeting tomorrow"), or switch to Wikipedia mode for deep topic cards.`;
}

// ==========================================
// 1. Web Push Routes (VAPID stays on server)
// ==========================================
app.get('/api/push/public-key', (_req: Request, res: Response) => {
  res.json({ publicKey: vapidPublicKey });
});

app.post('/api/push/send', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseIdToken(req.headers.authorization);
  if (!caller) {
    res.status(401).json({ error: 'Unauthorized push dispatch' });
    return;
  }

  const subscriptions = Array.isArray(req.body?.subscriptions) ? req.body.subscriptions.slice(0, 10) : [];
  const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 120) : 'Konnect by Oxa Studios';
  const body = typeof req.body?.body === 'string' ? req.body.body.slice(0, 240) : 'New activity';
  const type = req.body?.type === 'call' ? 'call' : 'message';
  const chatId = typeof req.body?.chatId === 'string' ? req.body.chatId.slice(0, 128) : undefined;

  const payload = JSON.stringify({ title, body, type, chatId });
  let sentCount = 0;
  const expiredEndpoints: string[] = [];

  await Promise.all(
    subscriptions.map(async (sub: any) => {
      if (!sub || typeof sub.endpoint !== 'string' || !isAllowedPushEndpoint(sub.endpoint)) {
        return;
      }
      try {
        await webpush.sendNotification(sub, payload, {
          TTL: 60,
          urgency: 'high',
        });
        sentCount += 1;
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        }
        console.warn('Web push subscription delivery failed:', err?.statusCode || err);
      }
    })
  );

  res.json({ ok: true, sentCount, expiredEndpoints });
});

// ==========================================
// 2. Neurox AI Server Route (100% Free & Keyless)
// ==========================================
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseIdToken(req.headers.authorization);
  if (!caller) {
    res.status(401).json({ error: 'Please sign in to chat with Neurox AI.' });
    return;
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt || prompt.length > 4000) {
    res.status(400).json({ error: 'Enter a valid message under 4000 characters.' });
    return;
  }

  try {
    const text = await generateFreeNeuroxReply(prompt);
    res.json({ text });
  } catch (err: any) {
    console.error('Neurox AI error:', err);
    res.json({
      text: 'Neurox AI hit a temporary snag processing that request. Please try rephrasing your question.',
    });
  }
});

// ==========================================
// 3. Vite Dev Middleware / Production SPA
// ==========================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Konnect by Oxa Studios server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
