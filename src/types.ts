export type CompanionGender = 'female' | 'male';
export type LanguageStyle = 'hinglish' | 'hindi' | 'english';
export type ThemeMode = 'light' | 'dark';
export type ChatBgTheme =
  | 'clean'
  | 'aurora'
  | 'sunset'
  | 'doodle'
  | 'ocean'
  | 'rose'
  | 'emerald'
  | 'lavender'
  | 'starlight'
  | 'amber';
export type ChatTextSize = 'sm' | 'md' | 'lg';
export type ChatTextStyle = 'modern' | 'italic' | 'cursive' | 'classic' | 'mono';
export type TranslationMode = 'off' | 'english' | 'hindi' | 'hinglish';

export interface Companion {
  id: string;
  name: string;
  gender: CompanionGender;
  languageStyle: LanguageStyle;
  vibe: string;
  bio: string;
  avatarUrl: string;
  createdAt: number;
  kind?: 'ai' | 'p2p';
  peerId?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  originalText?: string;
  timestamp: number;
  isError?: boolean;
}

export interface OnlinePeer {
  peerId: string;
  userId: string;
  name: string;
  joinedAt: number;
  isOnline?: boolean;
}

export interface GeminiModelOption {
  id: string;
  name: string;
  description: string;
  tier: 'free' | 'paid';
  category: string;
  recommended?: boolean;
}

export interface AvatarPreset {
  id: string;
  label: string;
  gender: CompanionGender;
  url: string;
}
