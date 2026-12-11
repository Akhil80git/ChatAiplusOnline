import mqtt, { type MqttClient } from 'mqtt';
import type { OnlinePeer, TranslationMode } from '../types';
import { normalizeProfileId } from './storage';

const MQTT_BROKER_URL = 'wss://broker.hivemq.com:8884/mqtt';
const TOPIC_ROOT = 'noor/mesh/47967ac75fb9';
const PROFILE_PREFIX = `${TOPIC_ROOT}/profiles/`;
const ONLINE_PREFIX = `${TOPIC_ROOT}/online/`;
const INBOX_PREFIX = `${TOPIC_ROOT}/inbox/`;

export interface P2PChatPacket {
  kind: 'chat';
  messageId: string;
  fromUserId: string;
  fromName: string;
  text: string;
  timestamp: number;
}

interface GlobalProfileRecord {
  userId: string;
  name: string;
  ownerClientId: string;
  createdAt: number;
}

interface GlobalOnlineRecord {
  userId: string;
  name: string;
  clientId: string;
  tabId: string;
  joinedAt: number;
  lastSeen: number;
}

// Shared module-level global directory synced across ALL origins/devices (ais-dev, ais-pre, mobile, incognito)
const globalProfiles = new Map<string, GlobalProfileRecord>();
const globalOnlineTabs = new Map<string, GlobalOnlineRecord>();
let directoryClient: MqttClient | null = null;
const directoryListeners = new Set<() => void>();

function notifyDirectoryListeners() {
  for (const listener of directoryListeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

export function ensureGlobalDirectoryConnected() {
  if (directoryClient) return;
  try {
    const cid = `noor_dir_${Math.random().toString(16).slice(2, 10)}`;
    const client = mqtt.connect(MQTT_BROKER_URL, {
      clientId: cid,
      clean: true,
      connectTimeout: 6000,
      reconnectPeriod: 3000,
      keepalive: 30,
    });
    directoryClient = client;

    client.on('connect', () => {
      client.subscribe(`${PROFILE_PREFIX}#`, { qos: 0 });
      client.subscribe(`${ONLINE_PREFIX}#`, { qos: 0 });
    });

    client.on('message', (topic, payloadBuf) => {
      const raw = payloadBuf.toString();
      if (topic.startsWith(PROFILE_PREFIX)) {
        const userId = topic.slice(PROFILE_PREFIX.length);
        if (!raw) {
          globalProfiles.delete(userId);
        } else {
          try {
            const rec = JSON.parse(raw) as GlobalProfileRecord;
            if (rec?.userId && rec?.name) {
              globalProfiles.set(rec.userId, rec);
            }
          } catch {
            // Ignore malformed record
          }
        }
        notifyDirectoryListeners();
      } else if (topic.startsWith(ONLINE_PREFIX)) {
        const key = topic.slice(ONLINE_PREFIX.length);
        if (!raw) {
          globalOnlineTabs.delete(key);
        } else {
          try {
            const rec = JSON.parse(raw) as GlobalOnlineRecord;
            if (rec?.userId && rec?.name) {
              globalOnlineTabs.set(key, rec);
            }
          } catch {
            // Ignore malformed record
          }
        }
        notifyDirectoryListeners();
      }
    });
  } catch {
    // Local server fallback still works if external WSS is blocked
  }
}

function getGlobalOnlineList(excludeUserId?: string): OnlinePeer[] {
  const now = Date.now();
  const byUser = new Map<string, OnlinePeer>();
  for (const [key, rec] of globalOnlineTabs.entries()) {
    if (now - rec.lastSeen > 80_000) {
      globalOnlineTabs.delete(key);
      continue;
    }
    const uid = normalizeProfileId(rec.userId || rec.name);
    if (excludeUserId && uid === excludeUserId) continue;
    if (!byUser.has(uid)) {
      byUser.set(uid, {
        peerId: uid,
        userId: uid,
        name: rec.name,
        joinedAt: rec.joinedAt || now,
        isOnline: true,
      });
    }
  }
  return Array.from(byUser.values());
}

function getGlobalDirectoryList(excludeUserId?: string): OnlinePeer[] {
  const onlineList = getGlobalOnlineList(excludeUserId);
  const onlineMap = new Map(onlineList.map((p) => [p.userId, p]));
  const combined = new Map<string, OnlinePeer>(onlineMap);

  for (const rec of globalProfiles.values()) {
    const uid = normalizeProfileId(rec.userId || rec.name);
    if (excludeUserId && uid === excludeUserId) continue;
    if (!combined.has(uid)) {
      combined.set(uid, {
        peerId: uid,
        userId: uid,
        name: rec.name,
        joinedAt: rec.createdAt || Date.now(),
        isOnline: false,
      });
    }
  }

  return Array.from(combined.values()).sort((a, b) => {
    if (Boolean(a.isOnline) !== Boolean(b.isOnline)) {
      return a.isOnline ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

export async function checkProfileNameAvailability(
  name: string,
  clientId: string
): Promise<{ available: boolean; userId?: string; error?: string }> {
  ensureGlobalDirectoryConnected();
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { available: false, error: 'Enter at least 2 characters.' };
  }
  const userId = normalizeProfileId(trimmed);

  // 1. Check global cross-device MQTT directory
  const globalMatch = globalProfiles.get(userId);
  if (globalMatch && globalMatch.ownerClientId !== clientId) {
    return {
      available: false,
      userId,
      error: `"${globalMatch.name}" already exists. Choose a unique name.`,
    };
  }

  // Also check active online tabs in case profile topic hasn't settled yet
  for (const rec of globalOnlineTabs.values()) {
    if (
      Date.now() - rec.lastSeen <= 80_000 &&
      normalizeProfileId(rec.userId || rec.name) === userId &&
      rec.clientId !== clientId
    ) {
      return {
        available: false,
        userId,
        error: `"${rec.name}" is already online. Choose a unique name.`,
      };
    }
  }

  // 2. Check local server registry
  try {
    const params = new URLSearchParams({ name: trimmed, clientId });
    const res = await fetch(`/api/p2p/check-name?${params.toString()}`);
    const data = (await res.json()) as {
      available?: boolean;
      userId?: string;
      error?: string;
    };
    return {
      available: Boolean(data.available),
      userId: data.userId || userId,
      error: data.error,
    };
  } catch {
    return { available: true, userId };
  }
}

export async function registerProfileName(
  name: string,
  clientId: string
): Promise<{ ok: boolean; userId?: string; name?: string; error?: string }> {
  ensureGlobalDirectoryConnected();
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { ok: false, error: 'Name must be at least 2 characters.' };
  }
  const userId = normalizeProfileId(trimmed);

  // Check global directory first
  const globalMatch = globalProfiles.get(userId);
  if (globalMatch && globalMatch.ownerClientId !== clientId) {
    return {
      ok: false,
      error: `"${globalMatch.name}" already exists. Choose another unique name.`,
    };
  }

  // Register on local server
  try {
    const res = await fetch('/api/p2p/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: trimmed, clientId }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      userId?: string;
      name?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'This profile name already exists.',
      };
    }
  } catch {
    // Continue with global registration if local server unreachable
  }

  // Release any previous profile owned by this clientId on global directory
  if (directoryClient?.connected) {
    for (const [prevId, rec] of globalProfiles.entries()) {
      if (rec.ownerClientId === clientId && prevId !== userId) {
        globalProfiles.delete(prevId);
        directoryClient.publish(`${PROFILE_PREFIX}${prevId}`, '', { retain: true });
      }
    }
    const nextRecord: GlobalProfileRecord = {
      userId,
      name: trimmed,
      ownerClientId: clientId,
      createdAt: globalMatch?.createdAt || Date.now(),
    };
    globalProfiles.set(userId, nextRecord);
    directoryClient.publish(`${PROFILE_PREFIX}${userId}`, JSON.stringify(nextRecord), {
      retain: true,
      qos: 1,
    });
  }

  return { ok: true, userId, name: trimmed };
}

export async function translateMessageText(
  text: string,
  targetMode: TranslationMode,
  apiKey: string
): Promise<{ text: string; translated: boolean; error?: string }> {
  if (!text.trim() || targetMode === 'off') {
    return { text, translated: false };
  }

  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'x-gemini-api-key': apiKey } : {}),
      },
      body: JSON.stringify({ text, targetMode }),
    });
    const data = (await res.json()) as { translatedText?: string; error?: string };
    if (!res.ok || !data.translatedText) {
      return { text, translated: false, error: data.error };
    }
    return {
      text: data.translatedText,
      translated: data.translatedText.trim() !== text.trim(),
    };
  } catch {
    return { text, translated: false, error: 'Translation network error' };
  }
}

interface CreateP2PSessionOptions {
  clientId: string;
  tabId: string;
  userName: string;
  onOnlinePeersChange: (peers: OnlinePeer[]) => void;
  onDirectoryPeersChange?: (peers: OnlinePeer[]) => void;
  onIncomingMessage: (packet: P2PChatPacket) => void;
  onNameConflict?: (error: string) => void;
}

interface RtcPeerSlot {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  pendingIce: RTCIceCandidateInit[];
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class P2PMeshSession {
  private clientId: string;
  private tabId: string;
  private userName: string;
  private userId: string;
  private ws: WebSocket | null = null;
  private mqttClient: MqttClient | null = null;
  private localPeers = new Map<string, OnlinePeer>();
  private rtcPeers = new Map<string, RtcPeerSlot>();
  private seenMessageIds = new Set<string>();
  private pendingAcks = new Map<string, (delivered: boolean) => void>();
  private onOnlinePeersChange: (peers: OnlinePeer[]) => void;
  private onDirectoryPeersChange?: (peers: OnlinePeer[]) => void;
  private onIncomingMessage: (packet: P2PChatPacket) => void;
  private onNameConflict?: (error: string) => void;
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private fallbackPollTimer: number | null = null;
  private mqttPresenceTimer: number | null = null;
  private directoryListener: () => void;
  private unloadHandler: () => void;

  constructor(options: CreateP2PSessionOptions) {
    this.clientId = options.clientId;
    this.tabId = options.tabId;
    this.userName = options.userName.trim().replace(/\s+/g, ' ');
    this.userId = normalizeProfileId(this.userName);
    this.onOnlinePeersChange = options.onOnlinePeersChange;
    this.onDirectoryPeersChange = options.onDirectoryPeersChange;
    this.onIncomingMessage = options.onIncomingMessage;
    this.onNameConflict = options.onNameConflict;

    this.directoryListener = () => {
      this.emitMergedPeers();
    };
    directoryListeners.add(this.directoryListener);

    this.unloadHandler = () => {
      this.clearMyOnlinePresence();
    };
    window.addEventListener('beforeunload', this.unloadHandler);

    this.init();
  }

  private init() {
    if (this.destroyed || !this.userName) return;
    ensureGlobalDirectoryConnected();
    this.connectGlobalMqtt();
    this.connectWebSocket();
    void this.sendHttpHeartbeat();
    this.startPeriodicSync();
  }

  private connectGlobalMqtt() {
    if (this.destroyed || !this.userName) return;
    if (this.mqttClient) {
      try {
        this.mqttClient.end(true);
      } catch {
        // Ignore
      }
      this.mqttClient = null;
    }

    const onlineTopic = `${ONLINE_PREFIX}${this.userId}/${this.tabId}`;
    const inboxTopic = `${INBOX_PREFIX}${this.userId}`;
    const profileTopic = `${PROFILE_PREFIX}${this.userId}`;

    try {
      const client = mqtt.connect(MQTT_BROKER_URL, {
        clientId: `noor_u_${this.tabId}_${Math.random().toString(16).slice(2, 6)}`,
        clean: true,
        connectTimeout: 6000,
        reconnectPeriod: 3000,
        keepalive: 25,
        will: {
          topic: onlineTopic,
          payload: '' as unknown as Buffer,
          qos: 1,
          retain: true,
        },
      });
      this.mqttClient = client;

      client.on('connect', () => {
        if (this.destroyed || this.mqttClient !== client) return;
        client.subscribe(inboxTopic, { qos: 1 });
        client.subscribe(`${PROFILE_PREFIX}#`, { qos: 0 });
        client.subscribe(`${ONLINE_PREFIX}#`, { qos: 0 });

        // Ensure profile record exists globally
        const existingProf = globalProfiles.get(this.userId);
        if (!existingProf || existingProf.ownerClientId === this.clientId) {
          const profRec: GlobalProfileRecord = {
            userId: this.userId,
            name: this.userName,
            ownerClientId: this.clientId,
            createdAt: existingProf?.createdAt || Date.now(),
          };
          globalProfiles.set(this.userId, profRec);
          client.publish(profileTopic, JSON.stringify(profRec), { retain: true, qos: 1 });
        }

        this.publishMqttOnlinePresence();
      });

      client.on('message', (topic, payloadBuf) => {
        if (this.destroyed) return;
        const raw = payloadBuf.toString();

        if (topic === inboxTopic && raw) {
          try {
            const msg = JSON.parse(raw) as {
              type?: string;
              fromUserId?: string;
              data?: unknown;
              packet?: P2PChatPacket;
            };
            if (msg.type === 'chat' && msg.packet) {
              this.handlePacket(msg.packet);
            } else if (
              (msg.type === 'rtc-offer' || msg.type === 'rtc-answer' || msg.type === 'rtc-ice') &&
              msg.fromUserId
            ) {
              void this.handleRtcSignal(msg.type, msg.fromUserId, msg.data);
            }
          } catch {
            // Ignore malformed inbox payload
          }
          return;
        }

        if (topic.startsWith(PROFILE_PREFIX)) {
          const uid = topic.slice(PROFILE_PREFIX.length);
          if (!raw) {
            globalProfiles.delete(uid);
          } else {
            try {
              const rec = JSON.parse(raw) as GlobalProfileRecord;
              if (rec?.userId && rec?.name) {
                globalProfiles.set(rec.userId, rec);
              }
            } catch {
              // Ignore
            }
          }
          this.emitMergedPeers();
          return;
        }

        if (topic.startsWith(ONLINE_PREFIX)) {
          const key = topic.slice(ONLINE_PREFIX.length);
          if (!raw) {
            globalOnlineTabs.delete(key);
          } else {
            try {
              const rec = JSON.parse(raw) as GlobalOnlineRecord;
              if (rec?.userId && rec?.name) {
                globalOnlineTabs.set(key, rec);
              }
            } catch {
              // Ignore
            }
          }
          this.emitMergedPeers();
        }
      });
    } catch {
      // Local WS + HTTP fallback continue working
    }
  }

  private publishMqttOnlinePresence() {
    if (!this.mqttClient?.connected || !this.userId || !this.userName) return;
    const onlineTopic = `${ONLINE_PREFIX}${this.userId}/${this.tabId}`;
    const record: GlobalOnlineRecord = {
      userId: this.userId,
      name: this.userName,
      clientId: this.clientId,
      tabId: this.tabId,
      joinedAt: Date.now(),
      lastSeen: Date.now(),
    };
    globalOnlineTabs.set(`${this.userId}/${this.tabId}`, record);
    this.mqttClient.publish(onlineTopic, JSON.stringify(record), {
      retain: true,
      qos: 1,
    });
  }

  private clearMyOnlinePresence(userIdOverride?: string) {
    const targetUid = userIdOverride || this.userId;
    if (!targetUid) return;
    const key = `${targetUid}/${this.tabId}`;
    globalOnlineTabs.delete(key);
    try {
      if (this.mqttClient?.connected) {
        this.mqttClient.publish(`${ONLINE_PREFIX}${key}`, '', { retain: true });
      } else if (directoryClient?.connected) {
        directoryClient.publish(`${ONLINE_PREFIX}${key}`, '', { retain: true });
      }
    } catch {
      // Ignore
    }
  }

  private getWebSocketUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private connectWebSocket() {
    if (this.destroyed || !this.userName) return;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }

    try {
      const ws = new WebSocket(this.getWebSocketUrl());
      this.ws = ws;

      ws.onopen = () => {
        if (this.destroyed || this.ws !== ws) return;
        ws.send(
          JSON.stringify({
            type: 'join',
            name: this.userName,
            clientId: this.clientId,
            tabId: this.tabId,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            userId?: string;
            name?: string;
            error?: string;
            peers?: OnlinePeer[];
            fromUserId?: string;
            data?: unknown;
            packet?: P2PChatPacket;
            messageId?: string;
            delivered?: boolean;
          };

          if (msg.type === 'joined') {
            if (msg.userId) this.userId = msg.userId;
            if (msg.name) this.userName = msg.name;
            if (Array.isArray(msg.peers)) {
              this.setLocalPeers(msg.peers);
            }
          } else if (msg.type === 'join-error' && msg.error) {
            this.onNameConflict?.(msg.error);
          } else if (msg.type === 'peers' && Array.isArray(msg.peers)) {
            this.setLocalPeers(msg.peers);
          } else if (msg.type === 'chat' && msg.packet) {
            this.handlePacket(msg.packet);
          } else if (msg.type === 'chat-ack' && msg.messageId) {
            const resolver = this.pendingAcks.get(msg.messageId);
            if (resolver) {
              this.pendingAcks.delete(msg.messageId);
              resolver(Boolean(msg.delivered));
            }
          } else if (
            (msg.type === 'rtc-offer' || msg.type === 'rtc-answer' || msg.type === 'rtc-ice') &&
            msg.fromUserId
          ) {
            void this.handleRtcSignal(msg.type, msg.fromUserId, msg.data);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (this.ws === ws) {
          this.ws = null;
        }
        if (!this.destroyed && this.reconnectTimer === null) {
          this.reconnectTimer = window.setTimeout(() => {
            this.reconnectTimer = null;
            this.connectWebSocket();
          }, 2500);
        }
      };

      ws.onerror = () => {
        // Reconnect handled by onclose
      };
    } catch {
      // HTTP & MQTT remain active
    }
  }

  private setLocalPeers(peers: OnlinePeer[]) {
    this.localPeers.clear();
    for (const p of peers) {
      const uid = normalizeProfileId(p.userId || p.name);
      if (uid && uid !== this.userId) {
        this.localPeers.set(uid, {
          ...p,
          peerId: uid,
          userId: uid,
          isOnline: true,
        });
      }
    }
    this.emitMergedPeers();
  }

  private emitMergedPeers() {
    const mergedOnline = new Map<string, OnlinePeer>();

    for (const p of getGlobalOnlineList(this.userId)) {
      mergedOnline.set(p.userId, p);
    }
    for (const [uid, p] of this.localPeers.entries()) {
      if (uid !== this.userId) {
        mergedOnline.set(uid, p);
      }
    }

    const onlineList = Array.from(mergedOnline.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    this.onOnlinePeersChange(onlineList);

    if (this.onDirectoryPeersChange) {
      const directory = new Map<string, OnlinePeer>(mergedOnline);
      for (const p of getGlobalDirectoryList(this.userId)) {
        if (!directory.has(p.userId)) {
          directory.set(p.userId, p);
        }
      }
      const dirList = Array.from(directory.values()).sort((a, b) => {
        if (Boolean(a.isOnline) !== Boolean(b.isOnline)) {
          return a.isOnline ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
      this.onDirectoryPeersChange(dirList);
    }
  }

  private startPeriodicSync() {
    if (this.fallbackPollTimer !== null) {
      window.clearInterval(this.fallbackPollTimer);
    }
    this.fallbackPollTimer = window.setInterval(() => {
      if (this.destroyed || !this.userName) return;
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        void this.sendHttpHeartbeat();
      } else {
        void this.refreshPeers();
      }
    }, 5000);

    if (this.mqttPresenceTimer !== null) {
      window.clearInterval(this.mqttPresenceTimer);
    }
    this.mqttPresenceTimer = window.setInterval(() => {
      if (this.destroyed || !this.userName) return;
      this.publishMqttOnlinePresence();
      this.emitMergedPeers();
    }, 20000);
  }

  private async sendHttpHeartbeat() {
    if (this.destroyed || !this.userName) return;
    try {
      const res = await fetch('/api/p2p/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.userName,
          clientId: this.clientId,
          tabId: this.tabId,
        }),
      });
      if (res.status === 409) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        if (err.error) this.onNameConflict?.(err.error);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        userId?: string;
        peers?: OnlinePeer[];
        messages?: { type?: string; packet?: P2PChatPacket }[];
      };
      if (data.userId) this.userId = data.userId;
      if (Array.isArray(data.peers)) {
        this.setLocalPeers(data.peers);
      }
      if (Array.isArray(data.messages)) {
        for (const item of data.messages) {
          if (item?.type === 'chat' && item.packet) {
            this.handlePacket(item.packet);
          }
        }
      }
    } catch {
      // Ignore transient errors
    }
  }

  public async refreshPeers() {
    if (this.destroyed || !this.userName) return;
    this.emitMergedPeers();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'get-peers' }));
      } catch {
        // Ignore
      }
    }
    try {
      const params = new URLSearchParams({ userId: this.userId });
      const res = await fetch(`/api/p2p/peers?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { peers?: OnlinePeer[] };
      if (Array.isArray(data.peers)) {
        this.setLocalPeers(data.peers);
      }
    } catch {
      // Ignore
    }
  }

  private sendSignalToPeer(toUserId: string, payload: unknown): boolean {
    let sent = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        sent = true;
      } catch {
        // Ignore
      }
    }
    if (this.mqttClient?.connected) {
      try {
        this.mqttClient.publish(`${INBOX_PREFIX}${toUserId}`, JSON.stringify(payload), { qos: 0 });
        sent = true;
      } catch {
        // Ignore
      }
    }
    return sent;
  }

  private getOrCreateRtcSlot(remoteUserId: string, initiator: boolean): RtcPeerSlot | null {
    if (typeof RTCPeerConnection === 'undefined') return null;
    const existing = this.rtcPeers.get(remoteUserId);
    if (
      existing &&
      existing.pc.connectionState !== 'failed' &&
      existing.pc.connectionState !== 'closed'
    ) {
      return existing;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    const slot: RtcPeerSlot = { pc, dc: null, pendingIce: [] };
    this.rtcPeers.set(remoteUserId, slot);

    const bindDataChannel = (dc: RTCDataChannel) => {
      slot.dc = dc;
      dc.onmessage = (ev) => {
        try {
          const packet = JSON.parse(String(ev.data)) as P2PChatPacket;
          if (packet && packet.kind === 'chat') {
            this.handlePacket(packet);
          }
        } catch {
          // Ignore malformed packet
        }
      };
      dc.onclose = () => {
        if (slot.dc === dc) slot.dc = null;
      };
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignalToPeer(remoteUserId, {
          type: 'rtc-ice',
          toUserId: remoteUserId,
          fromUserId: this.userId,
          data: ev.candidate.toJSON(),
        });
      }
    };

    pc.ondatachannel = (ev) => {
      bindDataChannel(ev.channel);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (this.rtcPeers.get(remoteUserId) === slot) {
          this.rtcPeers.delete(remoteUserId);
        }
      }
    };

    if (initiator) {
      const dc = pc.createDataChannel('noor-chat', { ordered: true });
      bindDataChannel(dc);
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          if (pc.localDescription) {
            this.sendSignalToPeer(remoteUserId, {
              type: 'rtc-offer',
              toUserId: remoteUserId,
              fromUserId: this.userId,
              data: pc.localDescription,
            });
          }
        })
        .catch(() => {});
    }

    return slot;
  }

  private async handleRtcSignal(type: string, fromUserId: string, data: unknown) {
    try {
      const cleanFrom = normalizeProfileId(fromUserId);
      if (type === 'rtc-offer' && data) {
        const slot = this.getOrCreateRtcSlot(cleanFrom, false);
        if (!slot) return;
        const { pc } = slot;
        if (pc.signalingState !== 'stable') {
          await pc.setLocalDescription({ type: 'rollback' });
        }
        await pc.setRemoteDescription(new RTCSessionDescription(data as RTCSessionDescriptionInit));
        for (const ice of slot.pendingIce) {
          await pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
        }
        slot.pendingIce = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (pc.localDescription) {
          this.sendSignalToPeer(cleanFrom, {
            type: 'rtc-answer',
            toUserId: cleanFrom,
            fromUserId: this.userId,
            data: pc.localDescription,
          });
        }
      } else if (type === 'rtc-answer' && data) {
        const slot = this.rtcPeers.get(cleanFrom);
        if (!slot) return;
        if (slot.pc.signalingState === 'have-local-offer') {
          await slot.pc.setRemoteDescription(
            new RTCSessionDescription(data as RTCSessionDescriptionInit)
          );
          for (const ice of slot.pendingIce) {
            await slot.pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
          }
          slot.pendingIce = [];
        }
      } else if (type === 'rtc-ice' && data) {
        const slot = this.rtcPeers.get(cleanFrom);
        if (!slot) return;
        const candidate = data as RTCIceCandidateInit;
        if (slot.pc.remoteDescription) {
          await slot.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        } else {
          slot.pendingIce.push(candidate);
        }
      }
    } catch {
      // MQTT + WS relays handle delivery seamlessly
    }
  }

  public preconnectPeer(remoteUserId: string) {
    const cleanTarget = normalizeProfileId(remoteUserId);
    if (!cleanTarget || cleanTarget === this.userId) return;
    this.getOrCreateRtcSlot(cleanTarget, true);
  }

  private handlePacket(packet: P2PChatPacket) {
    if (!packet.messageId || this.seenMessageIds.has(packet.messageId)) {
      return;
    }
    this.seenMessageIds.add(packet.messageId);
    if (this.seenMessageIds.size > 500) {
      const first = this.seenMessageIds.values().next().value;
      if (first) this.seenMessageIds.delete(first);
    }
    this.onIncomingMessage(packet);
  }

  public updateName(nextName: string) {
    const trimmed = nextName.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;
    const prevUserId = this.userId;
    const nextUserId = normalizeProfileId(trimmed);

    if (prevUserId && prevUserId !== nextUserId) {
      this.clearMyOnlinePresence(prevUserId);
    }

    this.userName = trimmed;
    this.userId = nextUserId;

    if (prevUserId !== nextUserId) {
      this.connectGlobalMqtt();
    } else {
      this.publishMqttOnlinePresence();
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'join',
          name: this.userName,
          clientId: this.clientId,
          tabId: this.tabId,
        })
      );
    } else {
      void this.sendHttpHeartbeat();
      this.connectWebSocket();
    }
  }

  public async sendMessage(toUserId: string, packet: P2PChatPacket): Promise<boolean> {
    const targetId = normalizeProfileId(toUserId);

    // 1. Direct WebRTC DataChannel if open
    const slot = this.rtcPeers.get(targetId);
    if (slot?.dc && slot.dc.readyState === 'open') {
      try {
        slot.dc.send(JSON.stringify(packet));
        return true;
      } catch {
        // Fall through to MQTT / WebSocket relay
      }
    } else {
      this.preconnectPeer(targetId);
    }

    const isGloballyOnline = getGlobalOnlineList(this.userId).some((p) => p.userId === targetId);
    let mqttPublished = false;

    // 2. Global cross-origin MQTT inbox delivery (works across ais-dev, ais-pre, mobile, incognito)
    if (this.mqttClient?.connected) {
      try {
        await new Promise<void>((resolve) => {
          this.mqttClient?.publish(
            `${INBOX_PREFIX}${targetId}`,
            JSON.stringify({
              type: 'chat',
              fromUserId: this.userId,
              packet,
            }),
            { qos: 1 },
            () => resolve()
          );
        });
        mqttPublished = true;
      } catch {
        mqttPublished = false;
      }
    }

    // 3. Local WebSocket relay
    let wsDelivered = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      wsDelivered = await new Promise<boolean>((resolve) => {
        const timeout = window.setTimeout(() => {
          this.pendingAcks.delete(packet.messageId);
          resolve(false);
        }, 2000);
        this.pendingAcks.set(packet.messageId, (delivered) => {
          window.clearTimeout(timeout);
          resolve(delivered);
        });
        try {
          this.ws?.send(
            JSON.stringify({
              type: 'chat',
              toUserId: targetId,
              packet,
            })
          );
        } catch {
          window.clearTimeout(timeout);
          this.pendingAcks.delete(packet.messageId);
          resolve(false);
        }
      });
    }

    if (wsDelivered || (mqttPublished && isGloballyOnline)) {
      return true;
    }

    // 4. HTTP signaling relay fallback
    try {
      const res = await fetch('/api/p2p/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toUserId: targetId,
          fromUserId: this.userId,
          fromName: this.userName,
          payload: packet,
        }),
      });
      if (res.ok) return true;
    } catch {
      // Ignore
    }

    return mqttPublished && isGloballyOnline;
  }

  public destroy() {
    this.destroyed = true;
    window.removeEventListener('beforeunload', this.unloadHandler);
    directoryListeners.delete(this.directoryListener);
    this.clearMyOnlinePresence();

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.fallbackPollTimer !== null) {
      window.clearInterval(this.fallbackPollTimer);
      this.fallbackPollTimer = null;
    }
    if (this.mqttPresenceTimer !== null) {
      window.clearInterval(this.mqttPresenceTimer);
      this.mqttPresenceTimer = null;
    }
    for (const slot of this.rtcPeers.values()) {
      try {
        slot.dc?.close();
        slot.pc.close();
      } catch {
        // Ignore
      }
    }
    this.rtcPeers.clear();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    if (this.mqttClient) {
      try {
        this.mqttClient.end(false);
      } catch {
        // Ignore
      }
      this.mqttClient = null;
    }
  }
}
