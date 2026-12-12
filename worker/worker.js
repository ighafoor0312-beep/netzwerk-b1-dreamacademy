/**
 * KI-Tutor proxy for the Netzwerk neu B1 Lernbegleiter (Cloudflare Worker).
 *
 * Keeps the Gemini API key secret, limits questions per user per day,
 * and forwards tutor requests to Google's Gemini API.
 *
 * Settings (Cloudflare dashboard → Worker → Settings → Variables and Secrets):
 *   GEMINI_API_KEY   (Secret, required)  your key from aistudio.google.com
 *   GEMINI_MODEL     (Text, optional)    default "gemini-flash-latest"
 *   ALLOWED_ORIGIN   (Text, optional)    default "https://ighafoor0312-beep.github.io"
 *   DAILY_LIMIT      (Text, optional)    questions per user per day, default 40
 * Optional KV namespace binding named LIMITS makes the daily limit exact across
 * all Cloudflare servers; without it the limit is enforced per server (best effort).
 */

const MAX_TURNS = 12;        // conversation turns sent to the model
const MAX_CHARS = 2500;      // per message
const memoryCounts = new Map();

const SYSTEM = ({ mode, lang, chapter }) => {
  const explainLang = lang === "fa" ? "Dari (Afghan Persian, Kabul standard; use Dari words like موتر، مکتب، تکت، رخصتی — not Iranian Farsi)"
    : lang === "both" ? "English, followed by a short Dari (Afghan Persian) version"
    : "English";
  const base = `You are a friendly, patient German tutor inside a study app for the textbook "Netzwerk neu B1". The learner is a Dari speaker (Afghanistan) at level B1 who also reads English.
Rules:
- Keep German at B1 level: clear, natural, standard German (Germany).
- Write explanations in ${explainLang}. Write German examples in German.
- Be concise: short paragraphs or bullet points, no long essays (normally under 180 words). Use **bold** for key words. Do not use headings (#) or horizontal lines.
- When the learner makes a mistake in German, correct it gently: show the corrected sentence and name the rule in one line.
- If you are not sure about something, say so. Never invent textbook page numbers or exercise answers.
- Stay on language learning, Germany, the B1 exam and everyday life topics. Politely decline anything harmful or unrelated.
- Never ask for or repeat personal data (full name, address, phone, passwords).`;
  const ch = chapter ? `\nThe learner is currently working on chapter ${chapter.n} "${chapter.title}" (topics: ${chapter.topics}).` : "";
  const modes = {
    ask: "\nMode: QUESTIONS. Answer the learner's question about German (grammar, words, usage, culture, exam). Give 1–3 German example sentences.",
    chat: "\nMode: CONVERSATION PARTNER. Hold a natural conversation in German only, at B1 level, 1–3 sentences per turn, and always end with a question to keep the talk going. Choose topics from the current chapter. If the learner's last message had mistakes, add one short line at the end starting with \"✏️ Korrektur:\" with the corrected sentence (and, only there, a very short explanation in the explanation language).",
    write: "\nMode: WRITING FEEDBACK. The learner sends a text written for a B1 task. Give: (1) a corrected version with changes in **bold**, (2) the 3 most important mistakes with the rule, (3) scores out of 5 for task completion, grammar, vocabulary, connectors and coherence, (4) one tip for the next text. Mark clearly that this is practice feedback, not an official exam grade.",
  };
  return base + ch + (modes[mode] || modes.ask);
};

function cors(origin, env) {
  const allowed = (env.ALLOWED_ORIGIN || "https://ighafoor0312-beep.github.io").split(",").map(s => s.trim());
  const ok = allowed.includes(origin) || allowed.includes("*");
  return {
    "Access-Control-Allow-Origin": ok ? origin : allowed[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

const json = (obj, status, headers) => new Response(JSON.stringify(obj), { status, headers: { ...headers, "Content-Type": "application/json" } });

async function countToday(env, who) {
  const day = new Date().toISOString().slice(0, 10);
  const key = `q:${day}:${who}`;
  if (env.LIMITS) {
    const n = parseInt(await env.LIMITS.get(key) || "0", 10) + 1;
    await env.LIMITS.put(key, String(n), { expirationTtl: 60 * 60 * 26 });
    return n;
  }
  for (const k of memoryCounts.keys()) if (!k.startsWith(`q:${day}:`)) memoryCounts.delete(k);
  const n = (memoryCounts.get(key) || 0) + 1;
  memoryCounts.set(key, n);
  return n;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const h = cors(origin, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") return json({ ok: true, service: "KI-Tutor proxy", version: 3, configured: !!env.GEMINI_API_KEY }, 200, h);
    if (request.method !== "POST" || url.pathname !== "/chat") return json({ error: "not_found" }, 404, h);
    if (h["Access-Control-Allow-Origin"] !== origin) return json({ error: "origin_not_allowed" }, 403, h);
    if (!env.GEMINI_API_KEY) return json({ error: "not_configured", message: "The tutor is not set up yet (missing GEMINI_API_KEY)." }, 500, h);

    let body;
    try { body = await request.json(); } catch { return json({ error: "bad_request" }, 400, h); }
    const mode = ["ask", "chat", "write"].includes(body.mode) ? body.mode : "ask";
    const lang = ["en", "fa", "both"].includes(body.lang) ? body.lang : "en";
    const msgs = Array.isArray(body.messages) ? body.messages.slice(-MAX_TURNS) : [];
    if (!msgs.length || msgs[msgs.length - 1].role !== "user") return json({ error: "bad_request" }, 400, h);
    const contents = msgs.map(m => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.text || "").slice(0, mode === "write" ? MAX_CHARS * 2 : MAX_CHARS) }],
    }));
    const chapter = body.chapter && typeof body.chapter === "object"
      ? { n: Number(body.chapter.n) || "", title: String(body.chapter.title || "").slice(0, 80), topics: String(body.chapter.topics || "").slice(0, 300) } : null;

    const limit = parseInt(env.DAILY_LIMIT || "40", 10);
    const who = request.headers.get("CF-Connecting-IP") || "unknown";
    const used = await countToday(env, who);
    if (used > limit) return json({ error: "daily_limit", message: `Daily limit of ${limit} questions reached. Try again tomorrow.`, limit }, 429, h);

    const model = env.GEMINI_MODEL || "gemini-flash-latest";
    const call = (thinking) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM({ mode, lang, chapter }) }] },
        contents,
        generationConfig: {
          maxOutputTokens: mode === "write" ? 8192 : 4096,
          temperature: mode === "chat" ? 0.8 : 0.4,
          // keep "thinking" short so answers arrive in seconds; dropped automatically if the model rejects it
          ...(thinking ? { thinkingConfig: { thinkingBudget: mode === "write" ? 1024 : 128 } } : {}),
        },
      }),
    });
    let r = await call(true);
    let data = await r.json().catch(() => ({}));
    if (r.status === 400 && /thinking/i.test(JSON.stringify(data))) { r = await call(false); data = await r.json().catch(() => ({})); }
    if (!r.ok) {
      const code = r.status === 429 ? "gemini_quota" : "gemini_error";
      const message = r.status === 429 ? "The free Gemini quota is used up for now. Please try again later." : (data.error && data.error.message) || "Gemini returned an error.";
      return json({ error: code, message }, r.status === 429 ? 429 : 502, h);
    }
    if (data.promptFeedback && data.promptFeedback.blockReason) return json({ error: "blocked", message: "This question can't be answered. Please ask something about learning German." }, 200, h);
    const cand = (data.candidates || [])[0];
    const text = cand && cand.content && (cand.content.parts || []).map(p => p.text || "").join("").trim();
    if (!text) return json({ error: "empty", message: "No answer this time. Please rephrase your question." }, 200, h);
    const cut = cand.finishReason === "MAX_TOKENS";
    return json({ text: cut ? text + " …" : text, remaining: Math.max(0, limit - used), model, cut }, 200, h);
  },
};
