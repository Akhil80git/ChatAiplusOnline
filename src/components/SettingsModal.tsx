import { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChatBgTheme,
  ChatTextSize,
  ChatTextStyle,
  GeminiModelOption,
  ThemeMode,
  TranslationMode,
} from '../types';
import { CHAT_BG_THEMES, CHAT_TEXT_STYLES } from '../lib/storage';
import { checkProfileNameAvailability } from '../lib/p2p';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  activeModel: string;
  onSelectModel: (modelId: string) => void;
  models: GeminiModelOption[];
  isLoadingModels: boolean;
  keyStatus: {
    checked: boolean;
    valid: boolean;
    liveCount?: number;
    error?: string;
  };
  onRefreshModels: (overrideKey?: string) => Promise<void>;
  userName: string;
  clientId: string;
  onSaveUserName: (name: string) => Promise<{ ok: boolean; error?: string }>;
  theme: ThemeMode;
  onToggleTheme: (theme: ThemeMode) => void;
  chatBgTheme: ChatBgTheme;
  onChangeChatBgTheme: (bgTheme: ChatBgTheme) => void;
  chatTextSize: ChatTextSize;
  onChangeChatTextSize: (size: ChatTextSize) => void;
  chatTextStyle: ChatTextStyle;
  onChangeChatTextStyle: (style: ChatTextStyle) => void;
  translationMode: TranslationMode;
  onChangeTranslationMode: (mode: TranslationMode) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  apiKey,
  onSaveApiKey,
  activeModel,
  onSelectModel,
  models,
  isLoadingModels,
  keyStatus,
  onRefreshModels,
  userName,
  clientId,
  onSaveUserName,
  theme,
  onToggleTheme,
  chatBgTheme,
  onChangeChatBgTheme,
  chatTextSize,
  onChangeChatTextSize,
  chatTextStyle,
  onChangeChatTextStyle,
  translationMode,
  onChangeTranslationMode,
}: SettingsModalProps) {
  const [keyInput, setKeyInput] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const [nameFeedback, setNameFeedback] = useState<{
    status: 'idle' | 'checking' | 'available' | 'taken' | 'saved';
    text?: string;
  }>({ status: 'idle' });
  const [isSavingName, setIsSavingName] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (isOpen) {
      setKeyInput(apiKey);
      setNameInput(userName);
      setNameFeedback({ status: 'idle' });
      setSavedNotice('');
    }
  }, [isOpen, apiKey, userName]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed === userName.trim()) {
      setNameFeedback({ status: 'idle' });
      return;
    }
    setNameFeedback({ status: 'checking', text: 'Checking availability...' });
    const timer = window.setTimeout(() => {
      void checkProfileNameAvailability(trimmed, clientId).then((res) => {
        if (res.available) {
          setNameFeedback({ status: 'available', text: 'Available — unique ID' });
        } else {
          setNameFeedback({
            status: 'taken',
            text: res.error || 'Already exists. Choose another name.',
          });
        }
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isOpen, nameInput, userName, clientId]);

  if (!isOpen) return null;

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyInput.trim();
    onSaveApiKey(cleaned);
    setSavedNotice('Saved to browser storage');
    await onRefreshModels(cleaned);
  };

  const handleClearKey = async () => {
    setKeyInput('');
    onSaveApiKey('');
    setSavedNotice('API key removed from local storage');
    await onRefreshModels('');
  };

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setIsSavingName(true);
    const res = await onSaveUserName(trimmed);
    setIsSavingName(false);
    if (res.ok) {
      setNameFeedback({ status: 'saved', text: 'Profile ID updated' });
    } else {
      setNameFeedback({
        status: 'taken',
        text: res.error || 'Already exists. Choose another name.',
      });
    }
  };

  const filteredModels = models.filter((m) => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.id.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#121821]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div>
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Settings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              API key, Gemini models, and preferences are saved locally in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Close settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="chat-scroll flex-1 space-y-7 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Section 1: Gemini API Key */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Gemini API Key
                </h3>
              </div>
              {apiKey ? (
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  Saved in localStorage
                </span>
              ) : (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Not set yet
                </span>
              )}
            </div>

            <form onSubmit={handleSaveKey} className="space-y-3">
              <div className="relative flex items-center">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Paste your Gemini API key (AIza...)"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-3.5 pr-12 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-1 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={isLoadingModels}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <Check className="h-4 w-4" />
                  {isLoadingModels ? 'Saving & Checking...' : 'Save API Key'}
                </button>

                {apiKey && (
                  <button
                    type="button"
                    onClick={handleClearKey}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-4 w-4" />
                    Remove Key
                  </button>
                )}

                {savedNotice && (
                  <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                    {savedNotice}
                  </span>
                )}
              </div>
            </form>

            {keyStatus.checked && apiKey && (
              <p
                className={`text-xs ${
                  keyStatus.valid
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {keyStatus.valid
                  ? `API key verified · ${keyStatus.liveCount ?? models.length} Gemini models available`
                  : keyStatus.error || 'Could not verify API key yet.'}
              </p>
            )}
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Section 2: Gemini Models List & Activation */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Gemini Models
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select which model you want to activate for conversations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRefreshModels()}
                disabled={isLoadingModels}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingModels ? 'animate-spin' : ''}`} />
                Refresh Models
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="Search Gemini models..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
              />
            </div>

            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {filteredModels.length === 0 ? (
                <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No models match "{modelSearch}".
                </div>
              ) : (
                filteredModels.map((model) => {
                  const isActive = activeModel === model.id;
                  return (
                    <div
                      key={model.id}
                      className={`flex items-center justify-between gap-4 px-4 py-3 transition-colors ${
                        isActive
                          ? 'bg-teal-700/6 dark:bg-teal-500/10'
                          : 'bg-white hover:bg-slate-50 dark:bg-[#121821] dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {model.name}
                          </span>
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {model.id}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {model.description}
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{model.tier === 'paid' ? 'Paid tier' : 'Free & Paid tier'}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectModel(model.id)}
                        className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                          isActive
                            ? 'bg-teal-700 text-white dark:bg-teal-600'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isActive ? 'Activated' : 'Activate'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* Section 3: Your Profile, Background Theme & Chat Text */}
          <section className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="user-display-name"
                  className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  Your Profile Name (Unique ID)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="user-display-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="e.g., Rahul, Aman, Priya..."
                    className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveName()}
                    disabled={
                      isSavingName ||
                      !nameInput.trim() ||
                      nameInput.trim() === userName.trim() ||
                      nameFeedback.status === 'taken'
                    }
                    className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-teal-700 px-3.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    {isSavingName ? 'Checking...' : 'Save'}
                  </button>
                </div>
                {nameFeedback.status !== 'idle' ? (
                  <p
                    className={`text-xs font-medium ${
                      nameFeedback.status === 'taken'
                        ? 'text-rose-600 dark:text-rose-400'
                        : nameFeedback.status === 'checking'
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {nameFeedback.text}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Each person has a unique name used as their chat ID.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <span className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Theme
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => onToggleTheme('light')}
                    className={`flex min-h-[40px] items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${
                      theme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Sun className="h-4 w-4" />
                    Light
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleTheme('dark')}
                    className={`flex min-h-[40px] items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${
                      theme === 'dark'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Moon className="h-4 w-4" />
                    Dark
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Chat Background
              </span>
              <div className="grid grid-cols-5 gap-2.5">
                {CHAT_BG_THEMES.map((item) => {
                  const selected = chatBgTheme === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChangeChatBgTheme(item.id)}
                      className="flex flex-col items-center gap-1"
                      title={item.label}
                      aria-label={`Chat background ${item.label}`}
                    >
                      <span
                        className={`flex h-11 w-full items-center justify-center rounded-xl border transition-transform active:scale-95 ${item.bgClass} ${
                          selected
                            ? 'border-teal-700 ring-2 ring-teal-700/30 dark:border-teal-400 dark:ring-teal-400/30'
                            : 'border-slate-300/80 hover:border-slate-400 dark:border-slate-700 dark:hover:border-slate-500'
                        }`}
                      >
                        {selected && (
                          <Check className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                        )}
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Chat Text Style (Both Sides)
              </span>
              <div className="grid grid-cols-5 gap-2">
                {CHAT_TEXT_STYLES.map((styleOpt) => {
                  const selected = chatTextStyle === styleOpt.id;
                  return (
                    <button
                      key={styleOpt.id}
                      type="button"
                      onClick={() => onChangeChatTextStyle(styleOpt.id)}
                      className={`flex min-h-[54px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition-colors ${
                        selected
                          ? 'border-teal-700 bg-teal-700/8 text-teal-800 dark:border-teal-400 dark:bg-teal-500/15 dark:text-teal-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className={`text-sm leading-tight ${styleOpt.className}`}>
                        {styleOpt.sample}
                      </span>
                      <span className="mt-0.5 text-[10px] font-medium opacity-80">
                        {styleOpt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Chat Text Size
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                {(
                  [
                    { id: 'sm', label: 'Small' },
                    { id: 'md', label: 'Normal' },
                    { id: 'lg', label: 'Large' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeChatTextSize(opt.id)}
                    className={`min-h-[40px] whitespace-nowrap rounded-lg px-2 text-xs font-medium transition-colors ${
                      chatTextSize === opt.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div>
                <span className="block font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Live Chat Language Translation
                </span>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  100% free built-in translator (no Gemini API key needed). Converts both incoming and outgoing messages.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'off', label: 'Off', desc: 'As typed' },
                    { id: 'english', label: 'English to English', desc: 'All in English' },
                    { id: 'hindi', label: 'Hindi to Hindi', desc: 'सब हिंदी में' },
                    { id: 'hinglish', label: 'Hinglish Mix', desc: 'Roman Hindi' },
                  ] as const
                ).map((opt) => {
                  const selected = translationMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeTranslationMode(opt.id)}
                      className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                        selected
                          ? 'border-teal-700 bg-teal-700/8 text-teal-900 dark:border-teal-400 dark:bg-teal-500/15 dark:text-teal-100'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                      <span className="mt-0.5 text-[11px] opacity-75">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 px-5 py-3.5 sm:px-6 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] whitespace-nowrap rounded-xl bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
