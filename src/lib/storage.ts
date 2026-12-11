import type {
  AvatarPreset,
  ChatBgTheme,
  ChatMessage,
  ChatTextSize,
  ChatTextStyle,
  Companion,
  GeminiModelOption,
  ThemeMode,
  TranslationMode,
} from '../types';

const STORAGE_KEYS = {
  API_KEY: 'noor_gemini_api_key',
  ACTIVE_MODEL: 'noor_active_gemini_model',
  COMPANIONS: 'noor_companions_v1',
  ACTIVE_COMPANION_ID: 'noor_active_companion_id',
  MESSAGES_PREFIX: 'noor_messages_v1_',
  USER_NAME: 'noor_user_name',
  PEER_ID: 'noor_p2p_peer_id',
  THEME: 'noor_theme_mode',
  CHAT_BG_THEME: 'noor_chat_bg_theme',
  CHAT_TEXT_SIZE: 'noor_chat_text_size',
  CHAT_TEXT_STYLE: 'noor_chat_text_style',
  TRANSLATION_MODE: 'noor_translation_mode',
  CHAT_TRANSLATION_OVERRIDES: 'noor_chat_translation_overrides_v1',
} as const;

export const CHAT_BG_THEMES: {
  id: ChatBgTheme;
  label: string;
  bgClass: string;
}[] = [
  { id: 'aurora', label: 'Aurora', bgClass: 'chat-bg-aurora' },
  { id: 'sunset', label: 'Sunset', bgClass: 'chat-bg-sunset' },
  { id: 'doodle', label: 'Pattern', bgClass: 'chat-bg-doodle' },
  { id: 'ocean', label: 'Ocean', bgClass: 'chat-bg-ocean' },
  { id: 'rose', label: 'Rose', bgClass: 'chat-bg-rose' },
  { id: 'emerald', label: 'Forest', bgClass: 'chat-bg-emerald' },
  { id: 'lavender', label: 'Lilac', bgClass: 'chat-bg-lavender' },
  { id: 'starlight', label: 'Stars', bgClass: 'chat-bg-starlight' },
  { id: 'amber', label: 'Honey', bgClass: 'chat-bg-amber' },
  { id: 'clean', label: 'Clean', bgClass: 'chat-bg-clean' },
];

export const CHAT_TEXT_STYLES: {
  id: ChatTextStyle;
  label: string;
  sample: string;
  className: string;
}[] = [
  { id: 'modern', label: 'Modern', sample: 'Abc', className: 'font-sans' },
  { id: 'italic', label: 'Italic', sample: 'Abc', className: 'font-sans italic' },
  { id: 'cursive', label: 'Cursive', sample: 'Abc', className: 'font-cursive-chat' },
  { id: 'classic', label: 'Classic', sample: 'Abc', className: 'font-serif-chat' },
  { id: 'mono', label: 'Mono', sample: 'Abc', className: 'font-mono' },
];

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'aarohi',
    label: 'Cafe Morning',
    gender: 'female',
    url: '/src/assets/images/avatar_girl_aarohi_1796953213078.jpg',
  },
  {
    id: 'meera',
    label: 'Golden Hour',
    gender: 'female',
    url: '/src/assets/images/avatar_girl_meera_1796953214943.jpg',
  },
  {
    id: 'kabir',
    label: 'Coffee Shop',
    gender: 'male',
    url: '/src/assets/images/avatar_boy_kabir_1796953213656.jpg',
  },
  {
    id: 'rohan',
    label: 'Evening Street',
    gender: 'male',
    url: '/src/assets/images/avatar_boy_rohan_1796953213784.jpg',
  },
];

export const DEFAULT_MODELS: GeminiModelOption[] = [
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

export const DEFAULT_COMPANIONS: Companion[] = [
  {
    id: 'companion-aarohi',
    name: 'Aarohi',
    gender: 'female',
    languageStyle: 'hinglish',
    vibe: 'Warm, witty, caring, expressive',
    bio: 'Chai & late-evening playlists, loves hearing about your day and sharing random thoughts.',
    avatarUrl: AVATAR_PRESETS[0].url,
    createdAt: Date.now() - 1000 * 60 * 60,
  },
  {
    id: 'companion-kabir',
    name: 'Kabir',
    gender: 'male',
    languageStyle: 'hinglish',
    vibe: 'Chill, honest, grounded best friend',
    bio: 'Weekend road trips, cricket debates, good coffee, and honest late-night chats.',
    avatarUrl: AVATAR_PRESETS[2].url,
    createdAt: Date.now() - 1000 * 60 * 30,
  },
];

export function getInitialMessagesForCompanion(companion: Companion): ChatMessage[] {
  if (companion.id === 'companion-aarohi') {
    return [
      {
        id: 'welcome-aarohi-1',
        role: 'model',
        text: 'Hey! Kya haal hain aaj? Main bas abhi chai bana ke baithi hi thi... batao kaisa chal raha hai sab?',
        timestamp: Date.now() - 1000 * 60 * 2,
      },
    ];
  }
  if (companion.id === 'companion-kabir') {
    return [
      {
        id: 'welcome-kabir-1',
        role: 'model',
        text: 'Arre bhai, kya scene hai aaj? Sab badhiya?',
        timestamp: Date.now() - 1000 * 60 * 2,
      },
    ];
  }
  const greeting =
    companion.gender === 'female'
      ? companion.languageStyle === 'english'
        ? `Hey! I'm ${companion.name}. Good to finally talk to you—how's your day going?`
        : `Hey! Main ${companion.name} hoon. Batao kya haal chaal hain aaj?`
      : companion.languageStyle === 'english'
        ? `Hey! I'm ${companion.name}. What's up, how's your day going?`
        : `Hey! Main ${companion.name} hoon. Batao kya haal hain aaj?`;

  return [
    {
      id: `welcome-${companion.id}`,
      role: 'model',
      text: greeting,
      timestamp: Date.now(),
    },
  ];
}

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.API_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEYS.API_KEY, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEYS.API_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredActiveModel(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.ACTIVE_MODEL) || 'gemini-4-hydrogen';
  } catch {
    return 'gemini-4-hydrogen';
  }
}

export function setStoredActiveModel(modelId: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_MODEL, modelId);
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredUserName(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.USER_NAME) || '';
  } catch {
    return '';
  }
}

export function setStoredUserName(name: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.USER_NAME, name.trim());
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    if (saved === 'dark' || saved === 'light') return saved;
    return 'light';
  } catch {
    return 'light';
  }
}

export function setStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredChatBgTheme(): ChatBgTheme {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CHAT_BG_THEME);
    if (CHAT_BG_THEMES.some((t) => t.id === saved)) {
      return saved as ChatBgTheme;
    }
    return 'aurora';
  } catch {
    return 'aurora';
  }
}

export function setStoredChatBgTheme(bgTheme: ChatBgTheme): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CHAT_BG_THEME, bgTheme);
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredChatTextSize(): ChatTextSize {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CHAT_TEXT_SIZE);
    if (saved === 'sm' || saved === 'md' || saved === 'lg') {
      return saved;
    }
    return 'md';
  } catch {
    return 'md';
  }
}

export function setStoredChatTextSize(size: ChatTextSize): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CHAT_TEXT_SIZE, size);
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredChatTextStyle(): ChatTextStyle {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.CHAT_TEXT_STYLE);
    if (CHAT_TEXT_STYLES.some((s) => s.id === saved)) {
      return saved as ChatTextStyle;
    }
    return 'modern';
  } catch {
    return 'modern';
  }
}

export function setStoredChatTextStyle(style: ChatTextStyle): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CHAT_TEXT_STYLE, style);
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredTranslationMode(): TranslationMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.TRANSLATION_MODE);
    if (saved === 'off' || saved === 'english' || saved === 'hindi' || saved === 'hinglish') {
      return saved;
    }
    return 'off';
  } catch {
    return 'off';
  }
}

export function setStoredTranslationMode(mode: TranslationMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TRANSLATION_MODE, mode);
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredChatTranslationOverrides(): Record<string, TranslationMode> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CHAT_TRANSLATION_OVERRIDES);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, TranslationMode> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v === 'off' || v === 'english' || v === 'hindi' || v === 'hinglish') {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveStoredChatTranslationOverrides(
  overrides: Record<string, TranslationMode>
): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CHAT_TRANSLATION_OVERRIDES, JSON.stringify(overrides));
  } catch {
    // Ignore storage quota errors
  }
}

export function normalizeProfileId(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getOrCreateLocalPeerId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.PEER_ID);
    if (existing) return existing;
    const generated = `client-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
    localStorage.setItem(STORAGE_KEYS.PEER_ID, generated);
    return generated;
  } catch {
    return `client-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function rotateLocalPeerId(): string {
  const generated = `client-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
  try {
    localStorage.setItem(STORAGE_KEYS.PEER_ID, generated);
  } catch {
    // Ignore storage quota errors
  }
  return generated;
}

export function getOrCreateSessionTabId(): string {
  try {
    const key = 'noor_p2p_tab_id';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `tab-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
    sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `tab-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getStoredCompanions(): Companion[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.COMPANIONS);
    if (!raw) {
      localStorage.setItem(STORAGE_KEYS.COMPANIONS, JSON.stringify(DEFAULT_COMPANIONS));
      return DEFAULT_COMPANIONS;
    }
    const parsed = JSON.parse(raw) as Companion[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_COMPANIONS;
  } catch {
    return DEFAULT_COMPANIONS;
  }
}

export function saveStoredCompanions(companions: Companion[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.COMPANIONS, JSON.stringify(companions));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredActiveCompanionId(companions: Companion[]): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_COMPANION_ID);
    if (saved && companions.some((c) => c.id === saved)) {
      return saved;
    }
    return companions[0]?.id || DEFAULT_COMPANIONS[0].id;
  } catch {
    return companions[0]?.id || DEFAULT_COMPANIONS[0].id;
  }
}

export function setStoredActiveCompanionId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ACTIVE_COMPANION_ID, id);
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredMessages(companion: Companion): ChatMessage[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEYS.MESSAGES_PREFIX}${companion.id}`);
    if (!raw) {
      const initial = getInitialMessagesForCompanion(companion);
      localStorage.setItem(
        `${STORAGE_KEYS.MESSAGES_PREFIX}${companion.id}`,
        JSON.stringify(initial)
      );
      return initial;
    }
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredMessages(companionId: string, messages: ChatMessage[]): void {
  try {
    localStorage.setItem(
      `${STORAGE_KEYS.MESSAGES_PREFIX}${companionId}`,
      JSON.stringify(messages)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function removeStoredMessages(companionId: string): void {
  try {
    localStorage.removeItem(`${STORAGE_KEYS.MESSAGES_PREFIX}${companionId}`);
  } catch {
    // Ignore storage quota errors
  }
}
