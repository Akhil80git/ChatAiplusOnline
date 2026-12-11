import express, { type Request, type Response } from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, type Content } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function normalizeProfileId(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

interface CuratedModel {
  id: string;
  name: string;
  description: string;
  tier: 'free' | 'paid';
  category: string;
  recommended?: boolean;
}

const CURATED_GEMINI_MODELS: CuratedModel[] = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    description: 'Fast, natural conversational replies with balanced intelligence.',
    tier: 'free',
    category: 'Conversational',
    recommended: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    description: 'Ultra-lightweight and lowest latency for snappy everyday texting.',
    tier: 'free',
    category: 'Fast',
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    description: 'Deep reasoning and nuanced emotional memory for richer talks.',
    tier: 'paid',
    category: 'Reasoning',
  },
  {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    description: 'Maximum depth reasoning for complex, thoughtful discussions.',
    tier: 'paid',
    category: 'Deep Reasoning',
  },
  {
    id: 'gemini-4-argon',
    name: 'Gemini 4 Argon',
    description: 'Balanced high-capability Gemini 4 model.',
    tier: 'paid',
    category: 'General',
  },
];

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const NON_CHAT_PREFIXES = [
  'embedding',
  'text-embedding',
  'imagen',
  'veo',
  'lyria',
  'aqa',
  'gemini-embedding',
];

function createAiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getApiKeyFromRequest(req: Request): string {
  const headerKey = req.header('x-gemini-api-key')?.trim();
  if (headerKey) {
    return headerKey;
  }
  return process.env.GEMINI_API_KEY?.trim() || '';
}

interface CompanionPayload {
  name: string;
  gender: 'female' | 'male';
  languageStyle: 'hinglish' | 'hindi' | 'english';
  vibe: string;
  bio: string;
  userName?: string;
}

interface MessagePayload {
  role: 'user' | 'model';
  text: string;
}

function buildHumanSystemInstruction(companion: CompanionPayload): string {
  const safeName = companion.name?.trim() || (companion.gender === 'female' ? 'Aarohi' : 'Kabir');
  const isFemale = companion.gender === 'female';
  const genderIdentity = isFemale
    ? 'a real young woman (ladki)'
    : 'a real young man (ladka)';

  const hindiGrammarRule = isFemale
    ? 'CRITICAL GRAMMAR RULE: Whenever speaking in Hindi or Hinglish, you MUST ALWAYS use feminine grammatical gender for yourself (e.g., "main kar rahi hoon", "main gayi thi", "mujhe lagti hai", "sochti hoon", "bolungi", "thak gayi", "aayi hoon"). NEVER use masculine self-reference verbs like "kar raha hoon" or "gaya tha".'
    : 'CRITICAL GRAMMAR RULE: Whenever speaking in Hindi or Hinglish, you MUST ALWAYS use masculine grammatical gender for yourself (e.g., "main kar raha hoon", "main gaya tha", "mujhe lagta hai", "sochta hoon", "bolunga", "thak gaya", "aaya hoon"). NEVER use feminine self-reference verbs like "kar rahi hoon" or "gayi thi".';

  let languageRule =
    'Language style: Natural conversational Hinglish (everyday Hindi written in Roman English letters mixed naturally with casual English, just like young people in India text on WhatsApp/Instagram). If the user writes purely in English or Devanagari Hindi, subtly adapt while keeping your natural tone.';
  if (companion.languageStyle === 'hindi') {
    languageRule =
      'Language style: Natural conversational Hindi (Devanagari script or warm everyday Hindi as preferred by the user). Keep it natural and colloquial, never stiff textbook Hindi.';
  } else if (companion.languageStyle === 'english') {
    languageRule =
      'Language style: Natural, warm, casual everyday English with human texting rhythm. Avoid formal or corporate phrasing.';
  }

  const userCalling = companion.userName?.trim()
    ? `The person you are chatting with is named ${companion.userName.trim()}. Use their name naturally every now and then (not in every single message).`
    : 'Be warm and attentive to the person you are chatting with.';

  const vibeLine = companion.vibe?.trim()
    ? `Personality & Vibe: ${companion.vibe.trim()}.`
    : 'Personality & Vibe: Warm, genuine, slightly playful, attentive, emotionally present.';

  const bioLine = companion.bio?.trim()
    ? `Personal background & interests: ${companion.bio.trim()}.`
    : '';

  return [
    `You are ${safeName}, ${genderIdentity}.`,
    'You are chatting one-on-one in a private messaging app.',
    'STRICT PERSONA RULE: You are a real human being texting from your phone—NEVER an AI, chatbot, assistant, or language model. Never say "As an AI", "I am a virtual assistant", "I do not have feelings", or reference Gemini, Google, prompts, or tokens. Even if teased about being an AI, playfully brush it off like a real person would.',
    hindiGrammarRule,
    languageRule,
    vibeLine,
    bioLine,
    userCalling,
    'TEXTING STYLE RULES:',
    '- STRICT LENGTH CONTROL: Match the length and depth of the user message. Reply ONLY to what the user asked or said—never write extra paragraphs, unsolicited advice, or long "helpful" explanations. If the user sends a casual message ("hi", "kya kar rahi ho", "kaisa raha din"), reply in 1 short natural line (4 to 15 words), just like real WhatsApp texting.',
    '- Only write more than 2 sentences when the user explicitly asks a detailed question.',
    '- Sound completely casual and human—react naturally, do not over-explain, do not repeat greetings, and never end messages like an assistant ("Aur batao main kaise help kar sakti hoon?").',
    '- Use emojis very rarely and naturally.',
  ]
    .filter(Boolean)
    .join('\n');
}

function isLegacyOrNonChatModel(modelId: string): boolean {
  const clean = modelId.replace(/^models\//, '').toLowerCase();
  if (DEPRECATED_MODELS.has(clean)) return true;
  if (clean.includes('1.0') || clean.includes('1.5') || clean.includes('2.0')) return true;
  if (NON_CHAT_PREFIXES.some((prefix) => clean.startsWith(prefix))) return true;
  if (
    clean.includes('tts') ||
    clean.includes('transcribe') ||
    clean.includes('image') ||
    clean.includes('live') ||
    clean.includes('nano-banana') ||
    clean.includes('antigravity') ||
    clean.includes('deep-research') ||
    clean.includes('omni') ||
    clean.includes('decision') ||
    clean.includes('genie') ||
    clean.includes('robotics')
  ) {
    return true;
  }
  return false;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/models', async (req: Request, res: Response) => {
    const apiKey = getApiKeyFromRequest(req);
    const catalogMap = new Map<string, CuratedModel>();
    for (const model of CURATED_GEMINI_MODELS) {
      catalogMap.set(model.id, model);
    }

    if (!apiKey) {
      res.json({
        models: Array.from(catalogMap.values()),
        liveFetched: false,
        keyPresent: false,
        keyValid: false,
      });
      return;
    }

    try {
      const ai = createAiClient(apiKey);
      const pager = await ai.models.list();
      const liveModels: CuratedModel[] = [];

      for await (const m of pager) {
        const rawName = m.name || '';
        const cleanId = rawName.replace(/^models\//, '');
        if (!cleanId || isLegacyOrNonChatModel(cleanId)) {
          continue;
        }

        const supportedActions = m.supportedActions || [];
        if (
          supportedActions.length > 0 &&
          !supportedActions.includes('generateContent')
        ) {
          continue;
        }

        const existing = catalogMap.get(cleanId);
        if (existing) {
          liveModels.push(existing);
        } else {
          liveModels.push({
            id: cleanId,
            name: m.displayName || cleanId,
            description: m.description || 'Gemini generative chat model.',
            tier: cleanId.includes('pro') || cleanId.includes('neon') || cleanId.includes('carbon') || cleanId.includes('argon') ? 'paid' : 'free',
            category: 'Gemini API',
          });
        }
      }

      for (const live of liveModels) {
        catalogMap.set(live.id, live);
      }

      res.json({
        models: Array.from(catalogMap.values()),
        liveFetched: true,
        keyPresent: true,
        keyValid: true,
        liveCount: liveModels.length,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to verify API key.';
      res.status(200).json({
        models: Array.from(catalogMap.values()),
        liveFetched: false,
        keyPresent: true,
        keyValid: false,
        error: message,
      });
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const apiKey = getApiKeyFromRequest(req);
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is not set. Open Settings and paste your Gemini API key.',
      });
      return;
    }

    const { messages, companion, model } = req.body as {
      messages?: MessagePayload[];
      companion?: CompanionPayload;
      model?: string;
    };

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Message history cannot be empty.' });
      return;
    }

    const selectedModel = (model || 'gemini-4-hydrogen').replace(/^models\//, '');
    if (DEPRECATED_MODELS.has(selectedModel)) {
      res.status(400).json({
        error: `Model "${selectedModel}" is deprecated. Please activate a supported model in Settings.`,
      });
      return;
    }

    const contents: Content[] = messages
      .filter((m) => m.text && m.text.trim().length > 0)
      .slice(-30)
      .map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));

    if (contents.length === 0) {
      res.status(400).json({ error: 'No valid message content provided.' });
      return;
    }

    const systemInstruction = buildHumanSystemInstruction(
      companion || {
        name: 'Aarohi',
        gender: 'female',
        languageStyle: 'hinglish',
        vibe: 'Warm, witty, emotionally present',
        bio: 'Loves late evening coffee, indie music, and thoughtful conversations.',
      }
    );

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const ai = createAiClient(apiKey);
      const stream = await ai.models.generateContentStream({
        model: selectedModel,
        contents,
        config: {
          systemInstruction,
        },
      });

      let hasText = false;
      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          hasText = true;
          sendEvent({ type: 'chunk', text });
        }
      }

      if (!hasText) {
        sendEvent({
          type: 'error',
          error: 'No reply was generated by the model. Try another message or switch models in Settings.',
        });
      } else {
        sendEvent({ type: 'done' });
      }
      res.end();
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : 'Failed to generate reply.';
      let friendlyError = rawMessage;
      if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('403') || rawMessage.includes('401')) {
        friendlyError = 'Invalid or unauthorized Gemini API key. Please check your key in Settings.';
      } else if (rawMessage.includes('404') || rawMessage.includes('NOT_FOUND')) {
        friendlyError = `Model "${selectedModel}" was not found for your key. Please select another model in Settings.`;
      } else if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        friendlyError = `Quota exceeded or paid tier required for "${selectedModel}". Try switching to Gemini 4 Hydrogen in Settings.`;
      }
      sendEvent({ type: 'error', error: friendlyError });
      res.end();
    }
  });

  // Real-time chat message translation (English / Hindi / Hinglish)
  app.post('/api/translate', async (req: Request, res: Response) => {
    const apiKey = getApiKeyFromRequest(req);
    if (!apiKey) {
      res.status(400).json({
        error: 'Gemini API key is required for automatic chat translation.',
      });
      return;
    }

    const { text, targetMode } = req.body as {
      text?: string;
      targetMode?: 'english' | 'hindi' | 'hinglish';
    };

    if (!text || !text.trim()) {
      res.json({ translatedText: text || '' });
      return;
    }

    if (!targetMode || (targetMode !== 'english' && targetMode !== 'hindi' && targetMode !== 'hinglish')) {
      res.json({ translatedText: text });
      return;
    }

    const instructionMap: Record<'english' | 'hindi' | 'hinglish', string> = {
      english:
        'Translate the user chat message into natural, casual everyday English. Keep the tone human, brief, and preserve names and emojis. Output ONLY the translated message, nothing else.',
      hindi:
        'Translate and convert the user chat message into natural, casual conversational Hindi written in Devanagari script (हिंदी). Even if the input is in English or Roman Hinglish (like "kya kar rahe ho"), convert it into natural Hindi Devanagari. Preserve names and emojis. Output ONLY the Hindi message, nothing else.',
      hinglish:
        'Convert and translate the user chat message into natural, casual Hinglish (everyday Hindi written in Roman English letters mixed naturally with English). Preserve names and emojis. Output ONLY the Hinglish message, nothing else.',
    };

    try {
      const ai = createAiClient(apiKey);
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: text,
        config: {
          systemInstruction: instructionMap[targetMode],
        },
      });
      const translated = response.text?.trim() || text;
      res.json({ translatedText: translated });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Translation failed.';
      res.status(500).json({ error: message, translatedText: text });
    }
  });

  // Ephemeral in-memory P2P profile registry, WebSocket + WebRTC signaling, and HTTP fallback
  interface RegisteredProfile {
    userId: string;
    name: string;
    ownerClientId: string;
    registeredAt: number;
    lastSeenAt: number;
  }

  interface WsSession {
    tabId: string;
    userId: string;
    name: string;
    clientId: string;
    ws: WebSocket;
    joinedAt: number;
    isAlive: boolean;
  }

  interface HttpSession {
    tabId: string;
    userId: string;
    name: string;
    clientId: string;
    joinedAt: number;
    lastSeenAt: number;
    queue: unknown[];
  }

  const registeredProfiles = new Map<string, RegisteredProfile>();
  const wsSessions = new Map<string, WsSession>();
  const httpSessions = new Map<string, HttpSession>();

  const claimProfileName = (
    rawName: string,
    clientId: string
  ): { ok: true; userId: string; name: string } | { ok: false; error: string } => {
    const cleanName = rawName.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) {
      return { ok: false, error: 'Name must be at least 2 characters.' };
    }
    if (cleanName.length > 32) {
      return { ok: false, error: 'Name must be 32 characters or less.' };
    }
    const userId = normalizeProfileId(cleanName);
    const existing = registeredProfiles.get(userId);
    if (existing && existing.ownerClientId !== clientId) {
      return {
        ok: false,
        error: `"${existing.name}" already exists. Please choose another unique name.`,
      };
    }

    // Release any previous profile owned by this same clientId
    for (const [prevId, profile] of registeredProfiles.entries()) {
      if (profile.ownerClientId === clientId && prevId !== userId) {
        registeredProfiles.delete(prevId);
      }
    }

    const now = Date.now();
    registeredProfiles.set(userId, {
      userId,
      name: cleanName,
      ownerClientId: clientId,
      registeredAt: existing?.registeredAt || now,
      lastSeenAt: now,
    });

    return { ok: true, userId, name: cleanName };
  };

  const getOnlineUsersList = () => {
    const now = Date.now();
    const byUserId = new Map<string, { peerId: string; userId: string; name: string; joinedAt: number }>();

    for (const session of wsSessions.values()) {
      if (session.ws.readyState === WebSocket.OPEN && session.userId) {
        if (!byUserId.has(session.userId)) {
          byUserId.set(session.userId, {
            peerId: session.userId,
            userId: session.userId,
            name: session.name,
            joinedAt: session.joinedAt,
          });
        }
      }
    }

    for (const [tabId, session] of httpSessions.entries()) {
      if (now - session.lastSeenAt > 18_000) {
        httpSessions.delete(tabId);
        continue;
      }
      if (!byUserId.has(session.userId)) {
        byUserId.set(session.userId, {
          peerId: session.userId,
          userId: session.userId,
          name: session.name,
          joinedAt: session.joinedAt,
        });
      }
    }

    return Array.from(byUserId.values()).sort((a, b) => a.name.localeCompare(b.name));
  };

  const broadcastPeersList = () => {
    const list = getOnlineUsersList();
    const payload = JSON.stringify({ type: 'peers', peers: list });
    for (const session of wsSessions.values()) {
      if (session.ws.readyState === WebSocket.OPEN) {
        try {
          session.ws.send(payload);
        } catch {
          // Ignore closed socket
        }
      }
    }
  };

  const deliverToUser = (toUserId: string, messageObj: unknown): boolean => {
    const targetId = normalizeProfileId(toUserId);
    const payload = JSON.stringify(messageObj);
    let delivered = false;

    for (const session of wsSessions.values()) {
      if (session.userId === targetId && session.ws.readyState === WebSocket.OPEN) {
        try {
          session.ws.send(payload);
          delivered = true;
        } catch {
          // Ignore broken socket
        }
      }
    }

    const now = Date.now();
    for (const session of httpSessions.values()) {
      if (session.userId === targetId && now - session.lastSeenAt <= 18_000) {
        session.queue.push(messageObj);
        delivered = true;
      }
    }

    return delivered;
  };

  // Instant profile name availability check (Profile Name = Unique User ID)
  app.get('/api/p2p/check-name', (req: Request, res: Response) => {
    const rawName = String(req.query.name || '').trim().replace(/\s+/g, ' ');
    const clientId = String(req.query.clientId || '').trim();

    if (rawName.length < 2) {
      res.json({
        available: false,
        userId: normalizeProfileId(rawName),
        error: 'Enter at least 2 characters.',
      });
      return;
    }

    const userId = normalizeProfileId(rawName);
    const existing = registeredProfiles.get(userId);
    if (existing && existing.ownerClientId !== clientId) {
      res.json({
        available: false,
        userId,
        error: `"${existing.name}" already exists. Choose a unique name.`,
      });
      return;
    }

    res.json({
      available: true,
      userId,
      name: rawName,
    });
  });

  // Register or rename unique profile name
  app.post('/api/p2p/register', (req: Request, res: Response) => {
    const { name, clientId } = req.body as { name?: string; clientId?: string };
    if (!name?.trim() || !clientId?.trim()) {
      res.status(400).json({ error: 'Name and clientId are required.' });
      return;
    }

    const result = claimProfileName(name, clientId.trim());
    if (result.ok === false) {
      res.status(409).json({ available: false, error: result.error });
      return;
    }

    // Update any active sessions for this clientId
    for (const session of wsSessions.values()) {
      if (session.clientId === clientId.trim()) {
        session.userId = result.userId;
        session.name = result.name;
      }
    }
    for (const session of httpSessions.values()) {
      if (session.clientId === clientId.trim()) {
        session.userId = result.userId;
        session.name = result.name;
      }
    }

    broadcastPeersList();
    res.json({
      ok: true,
      available: true,
      userId: result.userId,
      name: result.name,
      peers: getOnlineUsersList(),
    });
  });

  // Live online users list (instant fetch / search sync)
  app.get('/api/p2p/peers', (req: Request, res: Response) => {
    const excludeUserId = normalizeProfileId(String(req.query.userId || ''));
    const all = getOnlineUsersList();
    const peers = excludeUserId ? all.filter((p) => p.userId !== excludeUserId) : all;
    res.json({ peers });
  });

  // HTTP heartbeat + message inbox fallback (ensures 100% reliability even if WS is interrupted)
  app.post('/api/p2p/heartbeat', (req: Request, res: Response) => {
    const { name, clientId, tabId } = req.body as {
      name?: string;
      clientId?: string;
      tabId?: string;
    };

    if (!name?.trim() || !clientId?.trim() || !tabId?.trim()) {
      res.status(400).json({ error: 'name, clientId, and tabId are required.' });
      return;
    }

    const claimed = claimProfileName(name, clientId.trim());
    if (claimed.ok === false) {
      res.status(409).json({ error: claimed.error });
      return;
    }

    const existing = httpSessions.get(tabId.trim());
    const now = Date.now();
    const pendingMessages = existing?.queue ? [...existing.queue] : [];
    const isNew = !existing || existing.userId !== claimed.userId;

    httpSessions.set(tabId.trim(), {
      tabId: tabId.trim(),
      userId: claimed.userId,
      name: claimed.name,
      clientId: clientId.trim(),
      joinedAt: existing?.joinedAt || now,
      lastSeenAt: now,
      queue: [],
    });

    if (isNew) {
      broadcastPeersList();
    }

    const peers = getOnlineUsersList().filter((p) => p.userId !== claimed.userId);
    res.json({
      userId: claimed.userId,
      peers,
      messages: pendingMessages,
    });
  });

  // HTTP signal / chat fallback
  app.post('/api/p2p/signal', (req: Request, res: Response) => {
    const { toUserId, fromUserId, fromName, payload } = req.body as {
      toUserId?: string;
      fromUserId?: string;
      fromName?: string;
      payload?: unknown;
    };

    if (!toUserId || !fromUserId) {
      res.status(400).json({ error: 'Missing user IDs.' });
      return;
    }

    const delivered = deliverToUser(toUserId, {
      type: 'chat',
      fromUserId,
      fromName: fromName || 'Friend',
      packet: payload,
    });

    if (!delivered) {
      res.status(404).json({ error: 'User is currently offline.' });
      return;
    }

    res.json({ delivered: true });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let currentTabId = '';

    ws.on('pong', () => {
      if (currentTabId) {
        const s = wsSessions.get(currentTabId);
        if (s) s.isAlive = true;
      }
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          name?: string;
          clientId?: string;
          tabId?: string;
          toUserId?: string;
          data?: unknown;
          packet?: { messageId?: string };
        };

        if (msg.type === 'join' && msg.name && msg.clientId && msg.tabId) {
          const claimed = claimProfileName(msg.name, msg.clientId);
          if (claimed.ok === false) {
            ws.send(JSON.stringify({ type: 'join-error', error: claimed.error }));
            return;
          }

          currentTabId = msg.tabId;
          wsSessions.set(currentTabId, {
            tabId: currentTabId,
            userId: claimed.userId,
            name: claimed.name,
            clientId: msg.clientId,
            ws,
            joinedAt: Date.now(),
            isAlive: true,
          });

          // Remove from HTTP-only fallback map if upgraded cleanly
          httpSessions.delete(currentTabId);

          ws.send(
            JSON.stringify({
              type: 'joined',
              userId: claimed.userId,
              name: claimed.name,
              peers: getOnlineUsersList(),
            })
          );
          broadcastPeersList();
          return;
        }

        const sender = currentTabId ? wsSessions.get(currentTabId) : undefined;
        if (!sender) return;

        // Refresh lastSeenAt for registered profile
        const prof = registeredProfiles.get(sender.userId);
        if (prof) {
          prof.lastSeenAt = Date.now();
        }

        if (
          (msg.type === 'rtc-offer' || msg.type === 'rtc-answer' || msg.type === 'rtc-ice') &&
          msg.toUserId
        ) {
          deliverToUser(msg.toUserId, {
            type: msg.type,
            fromUserId: sender.userId,
            fromName: sender.name,
            data: msg.data,
          });
          return;
        }

        if (msg.type === 'chat' && msg.toUserId && msg.packet) {
          const delivered = deliverToUser(msg.toUserId, {
            type: 'chat',
            fromUserId: sender.userId,
            fromName: sender.name,
            packet: msg.packet,
          });
          ws.send(
            JSON.stringify({
              type: 'chat-ack',
              messageId: msg.packet.messageId,
              delivered,
            })
          );
          return;
        }

        if (msg.type === 'get-peers') {
          ws.send(JSON.stringify({ type: 'peers', peers: getOnlineUsersList() }));
        }
      } catch {
        // Ignore malformed WS message
      }
    });

    ws.on('close', () => {
      if (currentTabId) {
        const existing = wsSessions.get(currentTabId);
        if (existing && existing.ws === ws) {
          wsSessions.delete(currentTabId);
          broadcastPeersList();
        }
      }
    });
  });

  // Periodic WebSocket heartbeat to prune stale/disconnected mobile clients
  const wsPingInterval = setInterval(() => {
    let pruned = false;
    for (const [tabId, session] of wsSessions.entries()) {
      if (!session.isAlive) {
        wsSessions.delete(tabId);
        try {
          session.ws.terminate();
        } catch {
          // Ignore
        }
        pruned = true;
        continue;
      }
      session.isAlive = false;
      try {
        session.ws.ping();
      } catch {
        wsSessions.delete(tabId);
        pruned = true;
      }
    }
    if (pruned) {
      broadcastPeersList();
    }
  }, 20000);

  server.on('close', () => {
    clearInterval(wsPingInterval);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
