import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Companion, CompanionGender, LanguageStyle } from '../types';
import { AVATAR_PRESETS } from '../lib/storage';
import { Avatar } from './Avatar';

interface CompanionModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCompanion: Companion | null;
  onSave: (data: Omit<Companion, 'id' | 'createdAt'>, existingId?: string) => void;
  onDelete?: (id: string) => void;
  canDelete: boolean;
}

const VIBE_SUGGESTIONS = [
  'Warm, caring & playful',
  'Witty, teasing & expressive',
  'Calm, thoughtful & good listener',
  'Chill best friend vibe',
];

export function CompanionModal({
  isOpen,
  onClose,
  editingCompanion,
  onSave,
  onDelete,
  canDelete,
}: CompanionModalProps) {
  const [name, setName] = useState('');
  const [gender, setGender] = useState<CompanionGender>('female');
  const [languageStyle, setLanguageStyle] = useState<LanguageStyle>('hinglish');
  const [vibe, setVibe] = useState('Warm, caring & playful');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(AVATAR_PRESETS[0].url);
  const [nameError, setNameError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingCompanion) {
      setName(editingCompanion.name);
      setGender(editingCompanion.gender);
      setLanguageStyle(editingCompanion.languageStyle);
      setVibe(editingCompanion.vibe);
      setBio(editingCompanion.bio);
      setAvatarUrl(editingCompanion.avatarUrl);
    } else {
      setName('');
      setGender('female');
      setLanguageStyle('hinglish');
      setVibe('Warm, caring & playful');
      setBio('');
      setAvatarUrl(AVATAR_PRESETS[0].url);
    }
    setNameError('');
  }, [isOpen, editingCompanion]);

  if (!isOpen) return null;

  const handleGenderChange = (nextGender: CompanionGender) => {
    setGender(nextGender);
    if (!editingCompanion) {
      const match = AVATAR_PRESETS.find((preset) => preset.gender === nextGender);
      if (match) {
        setAvatarUrl(match.url);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Please enter a name.');
      return;
    }
    onSave(
      {
        name: trimmedName,
        gender,
        languageStyle,
        vibe: vibe.trim() || 'Warm, natural & attentive',
        bio: bio.trim(),
        avatarUrl,
      },
      editingCompanion?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="companion-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl dark:border-slate-800 dark:bg-[#121821]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6 dark:border-slate-800">
          <h2
            id="companion-modal-title"
            className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            {editingCompanion ? `Edit ${editingCompanion.name}` : 'Create New Person'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="chat-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Name Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="companion-name-input"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              Name
            </label>
            <input
              id="companion-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError('');
              }}
              placeholder={gender === 'female' ? 'e.g., Ananya, Zara, Riya...' : 'e.g., Aarav, Kabir, Dev...'}
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
            />
            {nameError && <p className="text-xs text-rose-600 dark:text-rose-400">{nameError}</p>}
          </div>

          {/* Gender Toggle (Ladki / Ladka) */}
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Gender (Ladki / Ladka)
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => handleGenderChange('female')}
                className={`min-h-[44px] whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${
                  gender === 'female'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Ladki (Female)
              </button>
              <button
                type="button"
                onClick={() => handleGenderChange('male')}
                className={`min-h-[44px] whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${
                  gender === 'male'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Ladka (Male)
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grammar, tone, and conversation style automatically match your selection.
            </p>
          </div>

          {/* Language Style */}
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Chat Language
            </span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
              {(
                [
                  { id: 'hinglish', label: 'Hinglish' },
                  { id: 'hindi', label: 'Hindi' },
                  { id: 'english', label: 'English' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLanguageStyle(opt.id)}
                  className={`min-h-[40px] whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors ${
                    languageStyle === opt.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Avatar Picker */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Profile Photo
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {AVATAR_PRESETS.map((preset) => {
                const selected = avatarUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAvatarUrl(preset.url)}
                    className={`rounded-full p-0.5 transition-transform active:scale-95 ${
                      selected
                        ? 'ring-2 ring-teal-700 ring-offset-2 ring-offset-white dark:ring-teal-500 dark:ring-offset-[#121821]'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    title={preset.label}
                  >
                    <Avatar src={preset.url} name={preset.label} size="md" />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setAvatarUrl('')}
                className={`rounded-full p-0.5 transition-transform active:scale-95 ${
                  avatarUrl === ''
                    ? 'ring-2 ring-teal-700 ring-offset-2 ring-offset-white dark:ring-teal-500 dark:ring-offset-[#121821]'
                    : 'opacity-75 hover:opacity-100'
                }`}
                title="Initials only"
              >
                <Avatar name={name || 'N'} size="md" />
              </button>
            </div>
          </div>

          {/* Vibe */}
          <div className="space-y-1.5">
            <label
              htmlFor="companion-vibe-input"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              Personality & Vibe
            </label>
            <input
              id="companion-vibe-input"
              type="text"
              value={vibe}
              onChange={(e) => setVibe(e.target.value)}
              placeholder="e.g., Warm, witty, caring..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {VIBE_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setVibe(suggestion)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>

          {/* Bio / Backstory */}
          <div className="space-y-1.5">
            <label
              htmlFor="companion-bio-input"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              About Them (Optional)
            </label>
            <textarea
              id="companion-bio-input"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g., Loves late-night music, coffee, and teasing you gently."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            {editingCompanion && canDelete && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingCompanion.id);
                  onClose();
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] whitespace-nowrap rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] whitespace-nowrap rounded-xl bg-teal-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {editingCompanion ? 'Save Changes' : 'Start Chat'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
