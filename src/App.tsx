import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  KeyRound,
  Languages,
  MessageSquare,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
  Search,
  SendHorizontal,
  Settings,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChatBgTheme,
  ChatMessage,
  ChatTextSize,
  ChatTextStyle,
  Companion,
  GeminiModelOption,
  OnlinePeer,
  ThemeMode,
  TranslationMode,
} from './types';
import {
  CHAT_BG_THEMES,
  CHAT_TEXT_STYLES,
  DEFAULT_MODELS,
  getInitialMessagesForCompanion,
  getOrCreateLocalPeerId,
  getOrCreateSessionTabId,
  getStoredActiveCompanionId,
  getStoredActiveModel,
  getStoredApiKey,
  getStoredChatBgTheme,
  getStoredChatTextSize,
  getStoredChatTextStyle,
  getStoredChatTranslationOverrides,
  getStoredCompanions,
  getStoredMessages,
  getStoredTheme,
  getStoredTranslationMode,
  getStoredUserName,
  normalizeProfileId,
  removeStoredMessages,
  rotateLocalPeerId,
  saveStoredChatTranslationOverrides,
  saveStoredCompanions,
  saveStoredMessages,
  setStoredActiveCompanionId,
  setStoredActiveModel,
  setStoredApiKey,
  setStoredChatBgTheme,
  setStoredChatTextSize,
  setStoredChatTextStyle,
  setStoredTheme,
  setStoredTranslationMode,
  setStoredUserName,
} from './lib/storage';
import {
  checkProfileNameAvailability,
  ensureGlobalDirectoryConnected,
  P2PMeshSession,
  registerProfileName,
  translateMessageText,
  type P2PChatPacket,
} from './lib/p2p';
import { Avatar } from './components/Avatar';
import { SettingsModal } from './components/SettingsModal';
import { CompanionModal } from './components/CompanionModal';

function formatTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(ts);
  } catch {
    return '';
  }
}

const STARTER_CHIPS: Record<'hinglish' | 'hindi' | 'english', string[]> = {
  hinglish: [
    'Aaj ka din kaisa raha?',
    'Thoda bore ho raha hoon, baatein karein?',
    'Chai ya coffee, kya pasand hai?',
  ],
  hindi: [
    'आज का दिन कैसा रहा?',
    'थोड़ी बात करते हैं, क्या कर रहे हो?',
    'चाय या कॉफ़ी, क्या पसंद है?',
  ],
  english: [
    'How has your day been so far?',
    'Feeling bored, tell me something interesting',
    'Coffee or tea person?',
  ],
};

type MobileView = 'list' | 'chat';

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [chatBgTheme, setChatBgTheme] = useState<ChatBgTheme>(() => getStoredChatBgTheme());
  const [chatTextSize, setChatTextSize] = useState<ChatTextSize>(() => getStoredChatTextSize());
  const [chatTextStyle, setChatTextStyle] = useState<ChatTextStyle>(() => getStoredChatTextStyle());
  const [translationMode, setTranslationMode] = useState<TranslationMode>(() =>
    getStoredTranslationMode()
  );
  const [chatTranslationOverrides, setChatTranslationOverrides] = useState<
    Record<string, TranslationMode>
  >(() => getStoredChatTranslationOverrides());
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [activeModel, setActiveModel] = useState<string>(() => getStoredActiveModel());
  const [userName, setUserName] = useState<string>(() => getStoredUserName());
  const [clientId, setClientId] = useState<string>(() => getOrCreateLocalPeerId());
  const [tabId] = useState<string>(() => getOrCreateSessionTabId());

  const [companions, setCompanions] = useState<Companion[]>(() => getStoredCompanions());
  const [activeCompanionId, setActiveCompanionId] = useState<string>(() =>
    getStoredActiveCompanionId(getStoredCompanions())
  );
  const [draftPeer, setDraftPeer] = useState<OnlinePeer | null>(null);

  const [messagesByCompanion, setMessagesByCompanion] = useState<Record<string, ChatMessage[]>>(
    () => {
      const initial: Record<string, ChatMessage[]> = {};
      for (const c of getStoredCompanions()) {
        initial[c.id] = getStoredMessages(c);
      }
      return initial;
    }
  );
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

  // WhatsApp-style mobile navigation state ('list' = full-width chats screen, 'chat' = conversation)
  const [mobileView, setMobileView] = useState<MobileView>('list');
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [isSwipingBack, setIsSwipingBack] = useState(false);

  const [sidebarTab, setSidebarTab] = useState<'chats' | 'online'>('chats');
  const [chatsSearch, setChatsSearch] = useState('');
  const [onlinePeers, setOnlinePeers] = useState<OnlinePeer[]>([]);
  const [directoryPeers, setDirectoryPeers] = useState<OnlinePeer[]>([]);
  const [onlineSearch, setOnlineSearch] = useState('');

  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileNameInput, setProfileNameInput] = useState('');
  const [profileNameCheck, setProfileNameCheck] = useState<{
    status: 'idle' | 'checking' | 'available' | 'taken';
    text?: string;
  }>({ status: 'idle' });
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !getStoredUserName().trim());
  const [onboardingName, setOnboardingName] = useState('');
  const [onboardingCheck, setOnboardingCheck] = useState<{
    status: 'idle' | 'checking' | 'available' | 'taken';
    text?: string;
  }>({ status: 'idle' });
  const [isRegisteringOnboarding, setIsRegisteringOnboarding] = useState(false);

  const [models, setModels] = useState<GeminiModelOption[]>(DEFAULT_MODELS);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{
    checked: boolean;
    valid: boolean;
    liveCount?: number;
    error?: string;
  }>({ checked: false, valid: false });

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTranslatingOutgoing, setIsTranslatingOutgoing] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isCompanionModalOpen, setIsCompanionModalOpen] = useState(false);
  const [editingCompanion, setEditingCompanion] = useState<Companion | null>(null);
  const [isChatMenuOpen, setIsChatMenuOpen] = useState(false);
  const [confirmClearChat, setConfirmClearChat] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatMenuRef = useRef<HTMLDivElement | null>(null);
  const p2pRef = useRef<P2PMeshSession | null>(null);

  const translationModeRef = useRef(translationMode);
  const chatTranslationOverridesRef = useRef(chatTranslationOverrides);
  const companionsRef = useRef(companions);
  const activeChatIdRef = useRef('');
  const mobileViewRef = useRef<MobileView>(mobileView);

  // Touch gesture tracking for swipe-right to go back on mobile
  const swipeStartRef = useRef<{
    x: number;
    y: number;
    active: boolean;
    lockedHorizontal: boolean;
  }>({ x: 0, y: 0, active: false, lockedHorizontal: false });

  useEffect(() => {
    translationModeRef.current = translationMode;
    setStoredTranslationMode(translationMode);
  }, [translationMode]);

  useEffect(() => {
    chatTranslationOverridesRef.current = chatTranslationOverrides;
    saveStoredChatTranslationOverrides(chatTranslationOverrides);
  }, [chatTranslationOverrides]);

  useEffect(() => {
    companionsRef.current = companions;
  }, [companions]);

  useEffect(() => {
    mobileViewRef.current = mobileView;
  }, [mobileView]);

  const activeCompanion: Companion = useMemo(() => {
    if (draftPeer) {
      const existing = companions.find(
        (c) => c.kind === 'p2p' && c.peerId === draftPeer.peerId
      );
      if (existing) return existing;
      return {
        id: `p2p-${draftPeer.peerId}`,
        name: draftPeer.name,
        gender: 'female',
        languageStyle: 'hinglish',
        vibe: 'Peer chat',
        bio: '',
        avatarUrl: '',
        createdAt: Date.now(),
        kind: 'p2p',
        peerId: draftPeer.peerId,
      };
    }
    return companions.find((c) => c.id === activeCompanionId) || companions[0];
  }, [companions, activeCompanionId, draftPeer]);

  useEffect(() => {
    activeChatIdRef.current = activeCompanion.id;
  }, [activeCompanion.id]);

  const currentMessages = messagesByCompanion[activeCompanion.id] || [];

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    setStoredTheme(theme);
  }, [theme]);

  useEffect(() => {
    setStoredChatBgTheme(chatBgTheme);
  }, [chatBgTheme]);

  useEffect(() => {
    setStoredChatTextSize(chatTextSize);
  }, [chatTextSize]);

  useEffect(() => {
    setStoredChatTextStyle(chatTextStyle);
  }, [chatTextStyle]);

  // Native mobile browser history / system back button & gesture integration
  useEffect(() => {
    const currentState = window.history.state as { mobileView?: MobileView; modal?: string } | null;
    if (!currentState?.mobileView) {
      window.history.replaceState({ mobileView: 'list' }, '');
    }

    const handlePopState = (event: PopStateEvent) => {
      const nextState = (event.state || {}) as { mobileView?: MobileView; modal?: string };

      if (!nextState.modal) {
        setIsSettingsOpen(false);
        setIsProfileModalOpen(false);
        setIsCompanionModalOpen(false);
        setIsChatMenuOpen(false);
      }

      setSwipeOffsetX(0);
      setIsSwipingBack(false);
      setMobileView(nextState.mobileView === 'chat' ? 'chat' : 'list');
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const pendingBackAfterModalRef = useRef(false);

  const enterMobileChatView = useCallback((chatId: string) => {
    setSwipeOffsetX(0);
    setIsSwipingBack(false);
    setMobileView('chat');
    setUnreadCounts((prev) => {
      if (!prev[chatId]) return prev;
      const next = { ...prev };
      delete next[chatId];
      return next;
    });

    if (window.innerWidth < 1024) {
      const cur = window.history.state as { mobileView?: MobileView } | null;
      if (cur?.mobileView !== 'chat') {
        window.history.pushState({ mobileView: 'chat', chatId }, '');
      } else {
        window.history.replaceState({ mobileView: 'chat', chatId }, '');
      }
    }
  }, []);

  const triggerBackToList = useCallback(() => {
    setIsChatMenuOpen(false);
    setConfirmClearChat(false);
    setSwipeOffsetX(0);
    setIsSwipingBack(false);

    const cur = window.history.state as { mobileView?: MobileView; modal?: string } | null;
    if (cur?.mobileView === 'chat' || cur?.modal) {
      window.history.back();
    } else {
      setMobileView('list');
    }
  }, []);

  const openModalWithHistory = useCallback(
    (modalName: 'settings' | 'profile' | 'companion') => {
      if (window.innerWidth >= 1024) return;
      const cur = window.history.state as { mobileView?: MobileView; modal?: string } | null;
      if (cur?.modal !== modalName) {
        window.history.pushState(
          { mobileView: mobileViewRef.current, modal: modalName },
          ''
        );
      }
    },
    []
  );

  const closeModalCleanly = useCallback(
    (modalName: 'settings' | 'profile' | 'companion', closeFn: () => void) => {
      closeFn();
      const shouldAlsoBack = pendingBackAfterModalRef.current;
      pendingBackAfterModalRef.current = false;

      const cur = window.history.state as { mobileView?: MobileView; modal?: string } | null;
      if (cur?.modal === modalName) {
        if (shouldAlsoBack && cur.mobileView === 'chat') {
          window.history.go(-2);
        } else {
          window.history.back();
        }
      } else if (shouldAlsoBack && mobileViewRef.current === 'chat') {
        triggerBackToList();
      }
    },
    [triggerBackToList]
  );

  const upsertP2PCompanion = useCallback((peerUserId: string, peerName: string): Companion => {
    const cleanPeerId = normalizeProfileId(peerUserId || peerName);
    const targetId = `p2p-${cleanPeerId}`;
    const existing = companionsRef.current.find(
      (c) => c.id === targetId || (c.kind === 'p2p' && c.peerId === cleanPeerId)
    );
    if (existing) {
      if (peerName && existing.name !== peerName) {
        const updated = companionsRef.current.map((c) =>
          c.id === existing.id ? { ...c, name: peerName } : c
        );
        companionsRef.current = updated;
        setCompanions(updated);
        saveStoredCompanions(updated);
        return { ...existing, name: peerName };
      }
      return existing;
    }

    const created: Companion = {
      id: targetId,
      name: peerName || 'Friend',
      gender: 'female',
      languageStyle: 'hinglish',
      vibe: 'Direct chat',
      bio: '',
      avatarUrl: '',
      createdAt: Date.now(),
      kind: 'p2p',
      peerId: cleanPeerId,
    };
    const nextList = [created, ...companionsRef.current];
    companionsRef.current = nextList;
    setCompanions(nextList);
    saveStoredCompanions(nextList);
    return created;
  }, []);

  const handleIncomingP2PPacket = useCallback(
    async (packet: P2PChatPacket) => {
      const sender = upsertP2PCompanion(packet.fromUserId, packet.fromName);
      const mode =
        chatTranslationOverridesRef.current[sender.id] ?? translationModeRef.current;
      let displayText = packet.text;

      if (mode !== 'off') {
        const result = await translateMessageText(packet.text, mode);
        displayText = result.text;
      }

      const incomingMsg: ChatMessage = {
        id: packet.messageId,
        role: 'model',
        text: displayText,
        originalText: displayText !== packet.text ? packet.text : undefined,
        timestamp: packet.timestamp || Date.now(),
      };

      let addedNew = false;
      setMessagesByCompanion((prev) => {
        const existingMsgs = prev[sender.id] || [];
        if (existingMsgs.some((m) => m.id === incomingMsg.id)) {
          return prev;
        }
        addedNew = true;
        const nextMsgs = [...existingMsgs, incomingMsg];
        saveStoredMessages(sender.id, nextMsgs);
        return { ...prev, [sender.id]: nextMsgs };
      });

      // Track unread badge if user is on mobile list screen or looking at a different chat
      const isViewingThisChatNow =
        activeChatIdRef.current === sender.id &&
        (window.innerWidth >= 1024 || mobileViewRef.current === 'chat');

      if (!isViewingThisChatNow) {
        setUnreadCounts((prev) => ({
          ...prev,
          [sender.id]: (prev[sender.id] || 0) + (addedNew ? 1 : 0) || 1,
        }));
      }
    },
    [upsertP2PCompanion]
  );

  // Live uniqueness check for onboarding profile name
  useEffect(() => {
    if (!showOnboarding) return;
    const trimmed = onboardingName.trim();
    if (!trimmed) {
      setOnboardingCheck({ status: 'idle' });
      return;
    }
    if (trimmed.length < 2) {
      setOnboardingCheck({ status: 'taken', text: 'Enter at least 2 characters.' });
      return;
    }
    setOnboardingCheck({ status: 'checking', text: 'Checking availability...' });
    const timer = window.setTimeout(() => {
      void checkProfileNameAvailability(trimmed, clientId).then((res) => {
        if (res.available) {
          setOnboardingCheck({ status: 'available', text: 'Available — this will be your unique ID' });
        } else {
          setOnboardingCheck({
            status: 'taken',
            text: res.error || 'Already exists! Please choose another unique name.',
          });
        }
      });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [showOnboarding, onboardingName, clientId]);

  // Live uniqueness check for Edit Profile modal
  useEffect(() => {
    if (!isProfileModalOpen) return;
    const trimmed = profileNameInput.trim();
    if (!trimmed || normalizeProfileId(trimmed) === normalizeProfileId(userName)) {
      setProfileNameCheck({ status: 'idle' });
      return;
    }
    if (trimmed.length < 2) {
      setProfileNameCheck({ status: 'taken', text: 'Enter at least 2 characters.' });
      return;
    }
    setProfileNameCheck({ status: 'checking', text: 'Checking availability...' });
    const timer = window.setTimeout(() => {
      void checkProfileNameAvailability(trimmed, clientId).then((res) => {
        if (res.available) {
          setProfileNameCheck({ status: 'available', text: 'Available — unique ID' });
        } else {
          setProfileNameCheck({
            status: 'taken',
            text: res.error || 'Already exists! Please choose another unique name.',
          });
        }
      });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [isProfileModalOpen, profileNameInput, userName, clientId]);

  // Connect global directory immediately on mount
  useEffect(() => {
    ensureGlobalDirectoryConnected();
  }, []);

  // Initialize WebSocket + MQTT + WebRTC P2P mesh when userName is present
  useEffect(() => {
    if (!userName.trim()) {
      if (p2pRef.current) {
        p2pRef.current.destroy();
        p2pRef.current = null;
      }
      setOnlinePeers([]);
      setDirectoryPeers([]);
      return;
    }

    if (p2pRef.current) {
      p2pRef.current.updateName(userName.trim());
      return;
    }

    const session = new P2PMeshSession({
      clientId,
      tabId,
      userName: userName.trim(),
      onOnlinePeersChange: (peers) => {
        setOnlinePeers(peers);
        for (const p of peers) {
          const match = companionsRef.current.find(
            (c) => c.kind === 'p2p' && c.peerId === (p.userId || p.peerId) && c.name !== p.name
          );
          if (match) {
            const updated = companionsRef.current.map((c) =>
              c.id === match.id ? { ...c, name: p.name } : c
            );
            companionsRef.current = updated;
            setCompanions(updated);
            saveStoredCompanions(updated);
          }
        }
      },
      onDirectoryPeersChange: (peers) => {
        setDirectoryPeers(peers);
      },
      onIncomingMessage: (packet) => {
        void handleIncomingP2PPacket(packet);
      },
      onNameConflict: (errorMsg) => {
        setOnboardingName(userName);
        setOnboardingCheck({ status: 'taken', text: errorMsg });
        setUserName('');
        setStoredUserName('');
        setShowOnboarding(true);
      },
    });
    p2pRef.current = session;

    return () => {
      session.destroy();
      if (p2pRef.current === session) {
        p2pRef.current = null;
      }
    };
  }, [clientId, tabId, userName, handleIncomingP2PPacket]);

  const fetchModels = useCallback(
    async (overrideKey?: string) => {
      const keyToUse = overrideKey !== undefined ? overrideKey : apiKey;
      setIsLoadingModels(true);
      try {
        const res = await fetch('/api/models', {
          headers: keyToUse ? { 'x-gemini-api-key': keyToUse } : {},
        });
        const data = (await res.json()) as {
          models?: GeminiModelOption[];
          keyPresent?: boolean;
          keyValid?: boolean;
          liveCount?: number;
          error?: string;
        };
        if (Array.isArray(data.models) && data.models.length > 0) {
          setModels(data.models);
        }
        setKeyStatus({
          checked: Boolean(keyToUse || data.keyPresent),
          valid: Boolean(data.keyValid),
          liveCount: data.liveCount,
          error: data.error,
        });
      } catch {
        setKeyStatus({
          checked: Boolean(keyToUse),
          valid: false,
          error: 'Could not reach server to verify models.',
        });
      } finally {
        setIsLoadingModels(false);
      }
    },
    [apiKey]
  );

  useEffect(() => {
    fetchModels();
  }, [fetchModels]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentMessages.length, isStreaming, activeCompanion.id, mobileView]);

  useEffect(() => {
    setConfirmClearChat(false);
    setIsChatMenuOpen(false);
  }, [activeCompanion.id]);

  useEffect(() => {
    if (!isChatMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (chatMenuRef.current && !chatMenuRef.current.contains(event.target as Node)) {
        setIsChatMenuOpen(false);
        setConfirmClearChat(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsChatMenuOpen(false);
        setConfirmClearChat(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isChatMenuOpen]);

  const handleSaveApiKey = (nextKey: string) => {
    setApiKey(nextKey);
    setStoredApiKey(nextKey);
  };

  const handleSelectModel = (modelId: string) => {
    setActiveModel(modelId);
    setStoredActiveModel(modelId);
  };

  const handleSaveUserName = async (
    nextName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const trimmed = nextName.trim().replace(/\s+/g, ' ');
    if (!trimmed) return { ok: false, error: 'Name cannot be empty.' };
    const reg = await registerProfileName(trimmed, clientId);
    if (!reg.ok) {
      return { ok: false, error: reg.error || 'This name already exists.' };
    }
    const finalName = reg.name || trimmed;
    setUserName(finalName);
    setStoredUserName(finalName);
    return { ok: true };
  };

  const handleSaveProfileModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = profileNameInput.trim().replace(/\s+/g, ' ');
    if (!trimmed || isSavingProfile) return;
    if (normalizeProfileId(trimmed) === normalizeProfileId(userName)) {
      setUserName(trimmed);
      setStoredUserName(trimmed);
      closeModalCleanly('profile', () => setIsProfileModalOpen(false));
      return;
    }
    setIsSavingProfile(true);
    const res = await handleSaveUserName(trimmed);
    setIsSavingProfile(false);
    if (!res.ok) {
      setProfileNameCheck({
        status: 'taken',
        text: res.error || 'Already exists! Please choose another unique name.',
      });
      return;
    }
    closeModalCleanly('profile', () => setIsProfileModalOpen(false));
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = onboardingName.trim().replace(/\s+/g, ' ');
    if (!trimmed || isRegisteringOnboarding) return;
    setIsRegisteringOnboarding(true);
    const res = await handleSaveUserName(trimmed);
    setIsRegisteringOnboarding(false);
    if (!res.ok) {
      setOnboardingCheck({
        status: 'taken',
        text: res.error || 'Already exists! Please choose another unique name.',
      });
      return;
    }
    setShowOnboarding(false);
    setSidebarTab('online');
    setMobileView('list');
  };

  const handleSwitchCompanion = (id: string) => {
    setDraftPeer(null);
    setActiveCompanionId(id);
    setStoredActiveCompanionId(id);
    enterMobileChatView(id);
  };

  const handleOpenOnlinePeer = (peer: OnlinePeer) => {
    const peerUserId = peer.userId || peer.peerId;
    p2pRef.current?.preconnectPeer(peerUserId);
    const existing = companions.find(
      (c) => c.kind === 'p2p' && c.peerId === peerUserId
    );
    if (existing) {
      setDraftPeer(null);
      setActiveCompanionId(existing.id);
      setStoredActiveCompanionId(existing.id);
      enterMobileChatView(existing.id);
    } else {
      const nextPeer = { ...peer, peerId: peerUserId, userId: peerUserId };
      setDraftPeer(nextPeer);
      enterMobileChatView(`p2p-${peerUserId}`);
    }
  };

  const handleSaveCompanion = (
    data: Omit<Companion, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      const updated = companions.map((c) =>
        c.id === existingId ? { ...c, ...data } : c
      );
      setCompanions(updated);
      saveStoredCompanions(updated);
    } else {
      const created: Companion = {
        ...data,
        id: `companion-${Date.now()}`,
        createdAt: Date.now(),
        kind: 'ai',
      };
      const updated = [created, ...companions];
      const initialMsgs = getInitialMessagesForCompanion(created);
      setDraftPeer(null);
      setCompanions(updated);
      saveStoredCompanions(updated);
      setMessagesByCompanion((prev) => ({
        ...prev,
        [created.id]: initialMsgs,
      }));
      saveStoredMessages(created.id, initialMsgs);
      setActiveCompanionId(created.id);
      setStoredActiveCompanionId(created.id);
      enterMobileChatView(created.id);
    }
  };

  const handleDeleteCompanion = (id: string) => {
    if (companions.length <= 1) return;
    const updated = companions.filter((c) => c.id !== id);
    setCompanions(updated);
    saveStoredCompanions(updated);
    removeStoredMessages(id);
    setMessagesByCompanion((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (activeCompanionId === id && updated[0]) {
      setActiveCompanionId(updated[0].id);
      setStoredActiveCompanionId(updated[0].id);
    }
    if (mobileView === 'chat') {
      pendingBackAfterModalRef.current = true;
    }
  };

  const handleClearCurrentChat = () => {
    if (activeCompanion.kind === 'p2p') {
      setMessagesByCompanion((prev) => ({
        ...prev,
        [activeCompanion.id]: [],
      }));
      saveStoredMessages(activeCompanion.id, []);
    } else {
      const fresh = getInitialMessagesForCompanion(activeCompanion);
      setMessagesByCompanion((prev) => ({
        ...prev,
        [activeCompanion.id]: fresh,
      }));
      saveStoredMessages(activeCompanion.id, fresh);
    }
    setConfirmClearChat(false);
  };

  const sendMessageText = async (rawText: string) => {
    const raw = rawText.trim();
    if (!raw || isStreaming || isTranslatingOutgoing) return;

    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const chatId = activeCompanion.id;
    const activeMode =
      chatTranslationOverridesRef.current[chatId] ?? translationModeRef.current;

    let outgoingText = raw;
    let originalText: string | undefined;

    if (activeMode !== 'off') {
      setIsTranslatingOutgoing(true);
      const result = await translateMessageText(raw, activeMode);
      setIsTranslatingOutgoing(false);
      if (result.translated) {
        outgoingText = result.text;
        originalText = raw;
      }
    }

    // Handle P2P Peer Message
    if (activeCompanion.kind === 'p2p' && activeCompanion.peerId) {
      const targetUserId = normalizeProfileId(activeCompanion.peerId || activeCompanion.name);
      const promoted = upsertP2PCompanion(targetUserId, activeCompanion.name);
      setDraftPeer(null);
      setActiveCompanionId(promoted.id);
      setStoredActiveCompanionId(promoted.id);

      const myUserId = normalizeProfileId(userName) || clientId;
      const messageId = `p2p-${myUserId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const now = Date.now();
      const userMsg: ChatMessage = {
        id: messageId,
        role: 'user',
        text: outgoingText,
        originalText,
        timestamp: now,
      };

      const existing = messagesByCompanion[promoted.id] || [];
      const nextWithUser = [...existing, userMsg];
      setMessagesByCompanion((prev) => ({
        ...prev,
        [promoted.id]: nextWithUser,
      }));
      saveStoredMessages(promoted.id, nextWithUser);

      const packet: P2PChatPacket = {
        kind: 'chat',
        messageId,
        fromUserId: myUserId,
        fromName: userName.trim() || 'Friend',
        text: outgoingText,
        timestamp: now,
      };

      const delivered = await p2pRef.current?.sendMessage(targetUserId, packet);
      if (!delivered) {
        const offlineNote: ChatMessage = {
          id: `err-${Date.now()}`,
          role: 'model',
          text: `${activeCompanion.name} is currently offline. They will receive messages when both are online.`,
          timestamp: Date.now(),
          isError: true,
        };
        const withNote = [...nextWithUser, offlineNote];
        setMessagesByCompanion((prev) => ({
          ...prev,
          [promoted.id]: withNote,
        }));
        saveStoredMessages(promoted.id, withNote);
      }
      return;
    }

    // Handle AI Companion Message
    const companionId = activeCompanion.id;
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: outgoingText,
      originalText,
      timestamp: Date.now(),
    };

    const existing = messagesByCompanion[companionId] || [];
    const nextWithUser = [...existing.filter((m) => !m.isError), userMsg];

    setMessagesByCompanion((prev) => ({
      ...prev,
      [companionId]: nextWithUser,
    }));
    saveStoredMessages(companionId, nextWithUser);

    const effectiveLanguageStyle =
      activeMode === 'hindi'
        ? 'hindi'
        : activeMode === 'english'
          ? 'english'
          : activeMode === 'hinglish'
            ? 'hinglish'
            : activeCompanion.languageStyle;

    const assistantMsgId = `model-${Date.now()}`;
    setIsStreaming(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'x-gemini-api-key': apiKey } : {}),
        },
        body: JSON.stringify({
          messages: nextWithUser.map((m) => ({ role: m.role, text: m.text })),
          companion: {
            name: activeCompanion.name,
            gender: activeCompanion.gender,
            languageStyle: effectiveLanguageStyle,
            vibe: activeCompanion.vibe,
            bio: activeCompanion.bio,
            userName,
          },
          model: activeModel,
        }),
      });

      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Could not get a response from Gemini.');
      }

      if (!response.body) {
        throw new Error('Empty response stream.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payloadStr = trimmed.slice(5).trim();
          if (!payloadStr) continue;

          try {
            const event = JSON.parse(payloadStr) as {
              type: 'chunk' | 'done' | 'error';
              text?: string;
              error?: string;
            };

            if (event.type === 'chunk' && event.text) {
              accumulatedText += event.text;
              const updatedMsgs: ChatMessage[] = [
                ...nextWithUser,
                {
                  id: assistantMsgId,
                  role: 'model',
                  text: accumulatedText,
                  timestamp: Date.now(),
                },
              ];
              setMessagesByCompanion((prev) => ({
                ...prev,
                [companionId]: updatedMsgs,
              }));
            } else if (event.type === 'error') {
              throw new Error(event.error || 'Failed to generate reply.');
            }
          } catch (innerErr) {
            if (innerErr instanceof SyntaxError) {
              continue;
            }
            throw innerErr;
          }
        }
      }

      if (accumulatedText.trim()) {
        let finalReply = accumulatedText.trim();
        if (activeMode !== 'off') {
          const tr = await translateMessageText(finalReply, activeMode);
          finalReply = tr.text;
        }
        const finalMsgs: ChatMessage[] = [
          ...nextWithUser,
          {
            id: assistantMsgId,
            role: 'model',
            text: finalReply,
            timestamp: Date.now(),
          },
        ];
        setMessagesByCompanion((prev) => ({
          ...prev,
          [companionId]: finalMsgs,
        }));
        saveStoredMessages(companionId, finalMsgs);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Something went wrong while chatting.';
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'model',
        text: errorMessage,
        timestamp: Date.now(),
        isError: true,
      };
      const withErr = [...nextWithUser, errMsg];
      setMessagesByCompanion((prev) => ({
        ...prev,
        [companionId]: withErr,
      }));
      saveStoredMessages(companionId, withErr);
    } finally {
      setIsStreaming(false);
    }
  };

  const handleRetryLast = () => {
    const lastUser = [...currentMessages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    const withoutError = currentMessages.filter((m) => !m.isError && m.id !== lastUser.id);
    setMessagesByCompanion((prev) => ({
      ...prev,
      [activeCompanion.id]: withoutError,
    }));
    saveStoredMessages(activeCompanion.id, withoutError);
    void sendMessageText(lastUser.originalText || lastUser.text);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessageText(input);
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  };

  // Finger edge-swipe right on mobile chat screen to return to main Chats list (WhatsApp gesture)
  const handleChatTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (window.innerWidth >= 1024 || mobileView !== 'chat') return;
    const touch = e.touches[0];
    if (!touch) return;
    // Trigger edge swipe when starting within left 44px edge (or let inner vertical scroll work freely)
    if (touch.clientX <= 44) {
      swipeStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        active: true,
        lockedHorizontal: false,
      };
    } else {
      swipeStartRef.current.active = false;
    }
  };

  const handleChatTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (!swipeStartRef.current.active) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - swipeStartRef.current.x;
    const dy = touch.clientY - swipeStartRef.current.y;

    if (!swipeStartRef.current.lockedHorizontal) {
      if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
        swipeStartRef.current.active = false;
        setSwipeOffsetX(0);
        setIsSwipingBack(false);
        return;
      }
      if (dx > 12) {
        swipeStartRef.current.lockedHorizontal = true;
        setIsSwipingBack(true);
      }
    }

    if (swipeStartRef.current.lockedHorizontal) {
      setSwipeOffsetX(Math.max(0, dx));
    }
  };

  const handleChatTouchEnd = () => {
    if (!swipeStartRef.current.active) return;
    const shouldGoBack = swipeStartRef.current.lockedHorizontal && swipeOffsetX > 76;
    swipeStartRef.current.active = false;
    swipeStartRef.current.lockedHorizontal = false;
    setIsSwipingBack(false);
    setSwipeOffsetX(0);
    if (shouldGoBack) {
      triggerBackToList();
    }
  };

  const isP2PChat = activeCompanion.kind === 'p2p';
  const isPeerCurrentlyOnline =
    isP2PChat &&
    onlinePeers.some((p) => (p.userId || p.peerId) === activeCompanion.peerId);

  const headerSubtitle = isStreaming
    ? 'typing...'
    : isP2PChat
      ? isPeerCurrentlyOnline
        ? 'Online'
        : 'Offline'
      : activeCompanion.gender === 'female'
        ? 'Girl'
        : 'Boy';

  const activeBgClass =
    CHAT_BG_THEMES.find((t) => t.id === chatBgTheme)?.bgClass || 'chat-bg-aurora';
  const activeTextStyleClass =
    CHAT_TEXT_STYLES.find((s) => s.id === chatTextStyle)?.className || 'font-sans';

  const filteredChats = useMemo(() => {
    const q = chatsSearch.trim().toLowerCase();
    const sorted = [...companions].sort((a, b) => {
      const msgsA = messagesByCompanion[a.id] || [];
      const msgsB = messagesByCompanion[b.id] || [];
      const tsA = msgsA[msgsA.length - 1]?.timestamp ?? a.createdAt;
      const tsB = msgsB[msgsB.length - 1]?.timestamp ?? b.createdAt;
      return tsB - tsA;
    });
    if (!q) return sorted;
    return sorted.filter((c) => {
      const last = messagesByCompanion[c.id]?.slice(-1)[0]?.text || '';
      return c.name.toLowerCase().includes(q) || last.toLowerCase().includes(q);
    });
  }, [companions, messagesByCompanion, chatsSearch]);

  const visibleOnlineDirectory = useMemo(() => {
    const q = onlineSearch.trim().toLowerCase();
    if (!q) {
      return onlinePeers;
    }
    const source = directoryPeers.length > 0 ? directoryPeers : onlinePeers;
    return source.filter(
      (peer) =>
        peer.name.toLowerCase().includes(q) ||
        (peer.userId || peer.peerId).toLowerCase().includes(q)
    );
  }, [onlineSearch, onlinePeers, directoryPeers]);

  const activeChatTranslationMode =
    chatTranslationOverrides[activeCompanion.id] ?? translationMode;

  const placeholderModeHint =
    activeChatTranslationMode === 'hindi'
      ? ' (Hindi)'
      : activeChatTranslationMode === 'english'
        ? ' (English)'
        : activeChatTranslationMode === 'hinglish'
          ? ' (Hinglish)'
          : '';

  const totalUnread = useMemo(
    () => Object.values(unreadCounts).reduce((sum, n) => sum + n, 0),
    [unreadCounts]
  );

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#0B0F14] dark:text-slate-100">
      {/* Main Chats & Directory Screen (Full-Width Home Screen on Mobile, Left Pane on Desktop) */}
      <aside className="fixed inset-0 z-10 flex w-full flex-col bg-white lg:static lg:w-96 lg:shrink-0 lg:border-r lg:border-slate-200 dark:bg-[#121821] lg:dark:border-slate-800">
        {/* Top App Bar: User's Profile + Quick Actions */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setProfileNameInput(userName);
              setIsProfileModalOpen(true);
              openModalWithHistory('profile');
            }}
            className="flex min-w-0 items-center gap-2.5 rounded-xl py-1 pr-2 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
            title="Edit your profile"
          >
            <Avatar name={userName || 'You'} size="sm" />
            <div className="min-w-0">
              <div className="truncate font-display text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {userName.trim() || 'Your Profile'}
              </div>
              <div className="text-[11px] leading-tight text-teal-700 dark:text-teal-400">
                {userName.trim() ? 'Online' : 'Tap to set name'}
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Toggle light or dark theme"
            >
              {theme === 'light' ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingCompanion(null);
                setIsCompanionModalOpen(true);
                openModalWithHistory('companion');
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Plus className="h-3.5 w-3.5" />
              New Chat
            </button>
          </div>
        </header>

        {/* Desktop Switch Tabs (Mobile uses Thumb-Zone Bottom Tab Bar below) */}
        <div className="hidden border-b border-slate-200/80 px-3 py-2 lg:block dark:border-slate-800">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setSidebarTab('chats')}
              className={`flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors ${
                sidebarTab === 'chats'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chats
            </button>
            <button
              type="button"
              onClick={() => {
                setSidebarTab('online');
                void p2pRef.current?.refreshPeers();
              }}
              className={`flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors ${
                sidebarTab === 'online'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Radio className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
              Online ({onlinePeers.length})
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="px-3.5 pt-2.5 pb-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            {sidebarTab === 'chats' ? (
              <input
                type="text"
                value={chatsSearch}
                onChange={(e) => setChatsSearch(e.target.value)}
                placeholder="Search chats..."
                className="h-10 w-full rounded-full border border-slate-200/80 bg-slate-100/80 pl-9.5 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
            ) : (
              <input
                type="text"
                value={onlineSearch}
                onChange={(e) => setOnlineSearch(e.target.value)}
                placeholder="Search online people by name..."
                className="h-10 w-full rounded-full border border-slate-200/80 bg-slate-100/80 pl-9.5 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
            )}
          </div>
        </div>

        {/* Main Scrollable List: Chats OR Online Directory */}
        {sidebarTab === 'chats' ? (
          <div className="chat-scroll flex-1 overflow-y-auto px-2 pb-2">
            {filteredChats.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No chats match "{chatsSearch}"
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Switch to Online tab to find people live.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredChats.map((person) => {
                  const isSelectedOnDesktop =
                    !draftPeer && person.id === activeCompanion.id;
                  const msgs = messagesByCompanion[person.id] || [];
                  const lastMsg = msgs[msgs.length - 1];
                  const isPersonP2P = person.kind === 'p2p';
                  const isPersonOnline =
                    isPersonP2P &&
                    onlinePeers.some((p) => (p.userId || p.peerId) === person.peerId);
                  const unread = unreadCounts[person.id] || 0;

                  const subFallback = isPersonP2P
                    ? isPersonOnline
                      ? 'Online · Direct chat'
                      : 'Direct chat'
                    : `${person.gender === 'female' ? 'Girl' : 'Boy'} · ${person.vibe}`;

                  const previewText = lastMsg
                    ? lastMsg.role === 'user'
                      ? `You: ${lastMsg.text}`
                      : lastMsg.text
                    : subFallback;

                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => handleSwitchCompanion(person.id)}
                      className={`flex min-h-[70px] w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors active:bg-slate-100 dark:active:bg-slate-800/80 ${
                        isSelectedOnDesktop
                          ? 'lg:bg-slate-100 lg:dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <Avatar src={person.avatarUrl} name={person.name} size="md" />
                        {isPersonOnline && (
                          <span
                            className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#121821]"
                            aria-label="Online"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-display text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                            {person.name}
                          </span>
                          {lastMsg && (
                            <span
                              className={`tabular-nums shrink-0 text-[11px] ${
                                unread > 0
                                  ? 'font-semibold text-teal-700 dark:text-teal-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {formatTime(lastMsg.timestamp)}
                            </span>
                          )}
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p
                            className={`truncate text-[13px] ${
                              unread > 0
                                ? 'font-medium text-slate-800 dark:text-slate-200'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {previewText}
                          </p>
                          {unread > 0 && (
                            <span className="tabular-nums flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-teal-600 px-1.5 text-[11px] font-semibold text-white">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* Online Users Directory */
          <div className="chat-scroll flex-1 overflow-y-auto px-2 pb-2">
            {!userName.trim() ? (
              <div className="px-4 py-10 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Set your profile name to see online users and chat live.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setProfileNameInput('');
                    setProfileNameCheck({ status: 'idle' });
                    setIsProfileModalOpen(true);
                    openModalWithHistory('profile');
                  }}
                  className="min-h-[42px] rounded-xl bg-teal-700 px-4 text-xs font-medium text-white hover:bg-teal-800 dark:bg-teal-600"
                >
                  Set Your Name
                </button>
              </div>
            ) : visibleOnlineDirectory.length === 0 ? (
              <div className="px-4 py-10 text-center space-y-1.5">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {onlineSearch
                    ? `No user found matching "${onlineSearch}"`
                    : 'No other users online right now'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Anyone who opens this app and sets a name appears here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {visibleOnlineDirectory.map((peer) => {
                  const peerOnline = peer.isOnline !== false;
                  return (
                    <button
                      key={peer.peerId}
                      type="button"
                      onClick={() => handleOpenOnlinePeer(peer)}
                      className="flex min-h-[68px] w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 dark:hover:bg-slate-800/40 dark:active:bg-slate-800/80"
                    >
                      <div className="relative shrink-0">
                        <Avatar name={peer.name} size="md" />
                        {peerOnline && (
                          <span
                            className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#121821]"
                            aria-label="Online"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-display text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                          {peer.name}
                        </div>
                        <div
                          className={`mt-0.5 text-xs ${
                            peerOnline
                              ? 'text-teal-700 dark:text-teal-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {peerOnline ? 'Online · Tap to message' : 'Registered · Tap to message'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Mobile Thumb-Zone Bottom Tab Bar (Chats · Online · Settings) */}
        <nav
          aria-label="Main navigation"
          className="grid h-14 shrink-0 grid-cols-3 border-t border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-[#121821]/95"
        >
          <button
            type="button"
            onClick={() => setSidebarTab('chats')}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              sidebarTab === 'chats'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <MessageSquare className="h-5 w-5" />
              {totalUnread > 0 && (
                <span className="tabular-nums absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-teal-600 px-1 text-[10px] font-semibold text-white">
                  {totalUnread}
                </span>
              )}
            </div>
            <span>Chats</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarTab('online');
              void p2pRef.current?.refreshPeers();
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              sidebarTab === 'online'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Radio className="h-5 w-5" />
            <span className="tabular-nums">Online ({onlinePeers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsSettingsOpen(true);
              openModalWithHistory('settings');
            }}
            className="relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <div className="relative">
              <Settings className="h-5 w-5" />
              {!apiKey && (
                <KeyRound className="absolute -top-1 -right-2 h-3 w-3 text-amber-600 dark:text-amber-400" />
              )}
            </div>
            <span>Settings</span>
          </button>
        </nav>

        {/* Desktop Sidebar Footer: Settings */}
        <div className="hidden border-t border-slate-200 p-3 space-y-2 lg:block dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setIsSettingsOpen(true);
              openModalWithHistory('settings');
            }}
            className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left transition-colors hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-900/60 dark:hover:bg-slate-800"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Settings className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Settings
              </span>
            </div>
            {!apiKey && (
              <KeyRound className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
          </button>
          <p className="px-1 text-xs text-slate-500 dark:text-slate-400">
            All chats saved locally
          </p>
        </div>
      </aside>

      {/* Main Chat Conversation Screen (Slides Full-Width over List on Mobile; Right Pane on Desktop) */}
      <main
        onTouchStart={handleChatTouchStart}
        onTouchMove={handleChatTouchMove}
        onTouchEnd={handleChatTouchEnd}
        onTouchCancel={handleChatTouchEnd}
        style={
          mobileView === 'chat' && swipeOffsetX > 0
            ? { transform: `translate3d(${swipeOffsetX}px, 0, 0)` }
            : undefined
        }
        className={`fixed inset-0 z-20 flex min-w-0 flex-col lg:static lg:flex-1 lg:translate-x-0 ${activeBgClass} ${
          isSwipingBack ? '' : 'transition-transform duration-200 ease-out'
        } ${
          mobileView === 'chat'
            ? 'translate-x-0 shadow-2xl lg:shadow-none'
            : 'translate-x-full pointer-events-none lg:pointer-events-auto'
        }`}
      >
        {/* Chat Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-2.5 backdrop-blur-md sm:px-5 dark:border-slate-800 dark:bg-[#121821]/95">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <button
              type="button"
              onClick={triggerBackToList}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-100 active:bg-slate-200 lg:hidden dark:text-slate-200 dark:hover:bg-slate-800 dark:active:bg-slate-700"
              aria-label="Back to chats"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2.5 py-1">
              <Avatar src={activeCompanion.avatarUrl} name={activeCompanion.name} size="sm" />
              <div className="min-w-0">
                <h1 className="truncate font-display text-[15px] font-semibold leading-tight text-slate-900 dark:text-slate-100">
                  {activeCompanion.name}
                </h1>
                <p className="truncate text-xs leading-tight text-slate-500 dark:text-slate-400">
                  {isStreaming ? (
                    <span className="font-medium text-teal-700 dark:text-teal-400">
                      typing...
                    </span>
                  ) : (
                    <span
                      className={
                        isPeerCurrentlyOnline ? 'font-medium text-teal-700 dark:text-teal-400' : ''
                      }
                    >
                      {headerSubtitle}
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="relative shrink-0" ref={chatMenuRef}>
            <button
              type="button"
              onClick={() => {
                setIsChatMenuOpen((prev) => !prev);
                setConfirmClearChat(false);
              }}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Chat options"
              aria-expanded={isChatMenuOpen}
            >
              <MoreVertical className="h-5 w-5" />
            </button>

            {isChatMenuOpen && (
              <div className="absolute right-0 top-12 z-40 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-slate-700 dark:bg-[#171F2B]">
                <div className="px-3.5 pb-1.5 pt-1">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    <Languages className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                    Chat Language
                  </div>
                  <div className="space-y-0.5">
                    {(
                      [
                        { id: 'off', label: 'Off', sub: 'As typed' },
                        { id: 'hindi', label: 'Hindi to Hindi', sub: 'सब हिंदी में' },
                        { id: 'english', label: 'English to English', sub: 'All in English' },
                        { id: 'hinglish', label: 'Hinglish Mix', sub: 'Roman Hindi' },
                      ] as const
                    ).map((opt) => {
                      const selected = activeChatTranslationMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setChatTranslationOverrides((prev) => ({
                              ...prev,
                              [activeCompanion.id]: opt.id,
                            }));
                            setIsChatMenuOpen(false);
                          }}
                          className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors ${
                            selected
                              ? 'bg-teal-700/10 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium leading-tight">{opt.label}</div>
                            <div className="text-[10px] opacity-70">{opt.sub}</div>
                          </div>
                          {selected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                {!isP2PChat && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsChatMenuOpen(false);
                      setEditingCompanion(activeCompanion);
                      setIsCompanionModalOpen(true);
                      openModalWithHistory('companion');
                    }}
                    className="flex min-h-[42px] w-full items-center gap-3 px-4 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    Edit Profile
                  </button>
                )}

                {confirmClearChat ? (
                  <div className="border-t border-slate-100 px-3 py-2 dark:border-slate-800">
                    <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
                      Clear all messages?
                    </p>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          handleClearCurrentChat();
                          setIsChatMenuOpen(false);
                        }}
                        className="min-h-[36px] flex-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearChat(false)}
                        className="min-h-[36px] flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearChat(true)}
                    className="flex min-h-[42px] w-full items-center gap-3 px-4 py-2 text-left text-sm text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Chat
                  </button>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Messages Thread */}
        <div className="chat-scroll flex-1 overflow-y-auto px-3 py-3.5 sm:px-6">
          <div className="mx-auto flex max-w-3xl flex-col space-y-2">
            {currentMessages.length === 0 && isP2PChat && (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Say hi to {activeCompanion.name} to start chatting.
              </p>
            )}

            {currentMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const textSizeClass =
                chatTextSize === 'sm'
                  ? 'text-[13px] leading-snug'
                  : chatTextSize === 'lg'
                    ? 'text-base leading-relaxed'
                    : 'text-[14.5px] leading-normal';

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <Avatar
                      src={activeCompanion.avatarUrl}
                      name={activeCompanion.name}
                      size="sm"
                      className="mb-0.5 hidden sm:flex"
                    />
                  )}

                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-1.5 sm:max-w-[62%] ${textSizeClass} ${
                      msg.isError
                        ? 'border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                        : isUser
                          ? 'rounded-tr-xs bg-teal-700 text-white shadow-xs dark:bg-teal-600'
                          : 'rounded-tl-xs border border-slate-200/80 bg-white/95 text-slate-800 shadow-xs backdrop-blur-xs dark:border-slate-800 dark:bg-[#171F2B]/95 dark:text-slate-100'
                    }`}
                  >
                    <p className={`whitespace-pre-wrap break-words ${activeTextStyleClass}`}>
                      {msg.text}
                    </p>

                    {msg.isError && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleRetryLast}
                          className="inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retry
                        </button>
                      </div>
                    )}

                    <div
                      className={`tabular-nums mt-0.5 text-right text-[10px] leading-none ${
                        msg.isError
                          ? 'text-rose-500 dark:text-rose-300'
                          : isUser
                            ? 'text-teal-100/80'
                            : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {formatTime(msg.timestamp)}
                    </div>
                  </div>
                </div>
              );
            })}

            {isStreaming && currentMessages[currentMessages.length - 1]?.role === 'user' && (
              <div className="flex items-end gap-2 justify-start">
                <Avatar
                  src={activeCompanion.avatarUrl}
                  name={activeCompanion.name}
                  size="sm"
                  className="mb-0.5 hidden sm:flex"
                />
                <div className="rounded-2xl rounded-tl-xs border border-slate-200/80 bg-white px-3.5 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#171F2B] dark:text-slate-400">
                  {activeCompanion.name} is typing...
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Message Composer (WhatsApp-style Bottom Input Bar) */}
        <footer className="shrink-0 border-t border-slate-200/80 bg-white/95 px-3 py-2.5 backdrop-blur-md sm:px-6 dark:border-slate-800 dark:bg-[#121821]/95">
          <div className="mx-auto max-w-3xl space-y-2">
            {!isP2PChat && currentMessages.length <= 1 && !isStreaming && (
              <div className="flex flex-wrap gap-1.5">
                {STARTER_CHIPS[activeCompanion.languageStyle].map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => void sendMessageText(starter)}
                    className="min-h-[34px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessageText(input);
              }}
              className="flex items-end gap-2"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={handleTextareaChange}
                onKeyDown={handleComposerKeyDown}
                placeholder={`Message ${activeCompanion.name}${placeholderModeHint}...`}
                className={`chat-scroll max-h-36 min-h-[44px] flex-1 resize-none rounded-3xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900 ${activeTextStyleClass}`}
              />
              <button
                type="submit"
                disabled={!input.trim() || isStreaming || isTranslatingOutgoing}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-700 text-white shadow-xs transition-colors hover:bg-teal-800 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-teal-600 dark:hover:bg-teal-500"
                aria-label="Send message"
              >
                <SendHorizontal className="h-5 w-5" />
              </button>
            </form>
          </div>
        </footer>
      </main>

      {/* Modals */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => closeModalCleanly('settings', () => setIsSettingsOpen(false))}
        apiKey={apiKey}
        onSaveApiKey={handleSaveApiKey}
        activeModel={activeModel}
        onSelectModel={handleSelectModel}
        models={models}
        isLoadingModels={isLoadingModels}
        keyStatus={keyStatus}
        onRefreshModels={fetchModels}
        userName={userName}
        clientId={clientId}
        onSaveUserName={handleSaveUserName}
        theme={theme}
        onToggleTheme={setTheme}
        chatBgTheme={chatBgTheme}
        onChangeChatBgTheme={setChatBgTheme}
        chatTextSize={chatTextSize}
        onChangeChatTextSize={setChatTextSize}
        chatTextStyle={chatTextStyle}
        onChangeChatTextStyle={setChatTextStyle}
        translationMode={translationMode}
        onChangeTranslationMode={(nextMode) => {
          setTranslationMode(nextMode);
          setChatTranslationOverrides({});
        }}
      />

      <CompanionModal
        isOpen={isCompanionModalOpen}
        onClose={() => closeModalCleanly('companion', () => setIsCompanionModalOpen(false))}
        editingCompanion={editingCompanion}
        onSave={handleSaveCompanion}
        onDelete={handleDeleteCompanion}
        canDelete={companions.length > 1}
      />

      {isProfileModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
          onClick={() => closeModalCleanly('profile', () => setIsProfileModalOpen(false))}
        >
          <form
            onSubmit={handleSaveProfileModal}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#121821]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={profileNameInput.trim() || userName || 'You'} size="md" />
                <div>
                  <h2
                    id="edit-profile-title"
                    className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Your Profile
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Your unique profile name works as your ID
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeModalCleanly('profile', () => setIsProfileModalOpen(false))}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                aria-label="Close profile editor"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-profile-name-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Unique Profile Name
              </label>
              <input
                id="edit-profile-name-input"
                type="text"
                autoFocus
                value={profileNameInput}
                onChange={(e) => setProfileNameInput(e.target.value)}
                placeholder="Apna unique naam daalein..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
              />
              {profileNameCheck.status !== 'idle' && (
                <p
                  className={`text-xs font-medium ${
                    profileNameCheck.status === 'taken'
                      ? 'text-rose-600 dark:text-rose-400'
                      : profileNameCheck.status === 'checking'
                        ? 'text-slate-500 dark:text-slate-400'
                        : 'text-teal-700 dark:text-teal-400'
                  }`}
                >
                  {profileNameCheck.text}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => closeModalCleanly('profile', () => setIsProfileModalOpen(false))}
                className="min-h-[44px] flex-1 whitespace-nowrap rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  isSavingProfile ||
                  profileNameInput.trim().length < 2 ||
                  profileNameCheck.status === 'taken' ||
                  profileNameCheck.status === 'checking'
                }
                className="min-h-[44px] flex-1 whitespace-nowrap rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {isSavingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>

            <div className="border-t border-slate-100 pt-3 text-center dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const nextCid = rotateLocalPeerId();
                  setClientId(nextCid);
                  setUserName('');
                  setStoredUserName('');
                  setOnboardingName('');
                  setOnboardingCheck({ status: 'idle' });
                  closeModalCleanly('profile', () => setIsProfileModalOpen(false));
                  setShowOnboarding(true);
                }}
                className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
              >
                Create / Switch to a New Account
              </button>
            </div>
          </form>
        </div>
      )}

      {showOnboarding && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-title"
        >
          <form
            onSubmit={handleCompleteOnboarding}
            className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#121821]"
          >
            <div>
              <h2
                id="onboarding-title"
                className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                Create Your Profile
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Choose a unique name. It acts as your ID so anyone online can find and chat with you.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="onboarding-name-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Unique Profile Name
              </label>
              <input
                id="onboarding-name-input"
                type="text"
                autoFocus
                value={onboardingName}
                onChange={(e) => setOnboardingName(e.target.value)}
                placeholder="Apna unique naam daalein..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500 dark:focus:bg-slate-900"
              />
              {onboardingCheck.status !== 'idle' && (
                <p
                  className={`text-xs font-medium ${
                    onboardingCheck.status === 'taken'
                      ? 'text-rose-600 dark:text-rose-400'
                      : onboardingCheck.status === 'checking'
                        ? 'text-slate-500 dark:text-slate-400'
                        : 'text-teal-700 dark:text-teal-400'
                  }`}
                >
                  {onboardingCheck.text}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={
                isRegisteringOnboarding ||
                onboardingName.trim().length < 2 ||
                onboardingCheck.status === 'taken' ||
                onboardingCheck.status === 'checking'
              }
              className="min-h-[44px] w-full whitespace-nowrap rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {isRegisteringOnboarding ? 'Creating Profile...' : 'Continue'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
