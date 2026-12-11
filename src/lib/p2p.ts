import type { OnlinePeer, TranslationMode } from '../types';
import { normalizeProfileId } from './storage';

export interface P2PChatPacket {
  kind: 'chat';
  messageId: string;
  fromUserId: string;
  fromName: string;
  text: string;
  timestamp: number;
}

export async function checkProfileNameAvailability(
  name: string,
  clientId: string
): Promise<{ available: boolean; userId?: string; error?: string }> {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { available: false, error: 'Enter at least 2 characters.' };
  }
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
      userId: data.userId,
      error: data.error,
    };
  } catch {
    return { available: true };
  }
}

export async function registerProfileName(
  name: string,
  clientId: string
): Promise<{ ok: boolean; userId?: string; name?: string; error?: string }> {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { ok: false, error: 'Name must be at least 2 characters.' };
  }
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
    return {
      ok: true,
      userId: data.userId,
      name: data.name || trimmed,
    };
  } catch {
    return { ok: false, error: 'Could not verify profile name with server.' };
  }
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
  private rtcPeers = new Map<string, RtcPeerSlot>();
  private seenMessageIds = new Set<string>();
  private pendingAcks = new Map<string, (delivered: boolean) => void>();
  private onOnlinePeersChange: (peers: OnlinePeer[]) => void;
  private onIncomingMessage: (packet: P2PChatPacket) => void;
  private onNameConflict?: (error: string) => void;
  private destroyed = false;
  private reconnectTimer: number | null = null;
  private fallbackPollTimer: number | null = null;

  constructor(options: CreateP2PSessionOptions) {
    this.clientId = options.clientId;
    this.tabId = options.tabId;
    this.userName = options.userName.trim();
    this.userId = normalizeProfileId(this.userName);
    this.onOnlinePeersChange = options.onOnlinePeersChange;
    this.onIncomingMessage = options.onIncomingMessage;
    this.onNameConflict = options.onNameConflict;
    this.init();
  }

  private init() {
    if (this.destroyed || !this.userName) return;
    this.connectWebSocket();
    void this.sendHttpHeartbeat();
    this.startFallbackHeartbeat();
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
              this.emitPeers(msg.peers);
            }
          } else if (msg.type === 'join-error' && msg.error) {
            this.onNameConflict?.(msg.error);
          } else if (msg.type === 'peers' && Array.isArray(msg.peers)) {
            this.emitPeers(msg.peers);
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
        // onclose handles reconnect + HTTP heartbeat keeps presence alive
      };
    } catch {
      // HTTP heartbeat handles presence if WebSocket constructor fails
    }
  }

  private emitPeers(peers: OnlinePeer[]) {
    const filtered = peers.filter((p) => {
      const pid = p.userId || normalizeProfileId(p.name);
      return pid !== this.userId;
    });
    this.onOnlinePeersChange(filtered);
  }

  private startFallbackHeartbeat() {
    if (this.fallbackPollTimer !== null) {
      window.clearInterval(this.fallbackPollTimer);
    }
    this.fallbackPollTimer = window.setInterval(() => {
      if (this.destroyed || !this.userName) return;
      // Keep presence fresh even when WS is blocked or throttled
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        void this.sendHttpHeartbeat();
      } else {
        void this.refreshPeers();
      }
    }, 5000);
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
        this.emitPeers(data.peers);
      }
      if (Array.isArray(data.messages)) {
        for (const item of data.messages) {
          if (item?.type === 'chat' && item.packet) {
            this.handlePacket(item.packet);
          }
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }

  public async refreshPeers() {
    if (this.destroyed || !this.userName) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'get-peers' }));
      } catch {
        // Fall through to HTTP fetch
      }
    }
    try {
      const params = new URLSearchParams({ userId: this.userId });
      const res = await fetch(`/api/p2p/peers?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { peers?: OnlinePeer[] };
      if (Array.isArray(data.peers)) {
        this.emitPeers(data.peers);
      }
    } catch {
      // Ignore
    }
  }

  private sendWs(payload: unknown): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private getOrCreateRtcSlot(remoteUserId: string, initiator: boolean): RtcPeerSlot | null {
    if (typeof RTCPeerConnection === 'undefined') return null;
    const existing = this.rtcPeers.get(remoteUserId);
    if (existing && existing.pc.connectionState !== 'failed' && existing.pc.connectionState !== 'closed') {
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
        this.sendWs({
          type: 'rtc-ice',
          toUserId: remoteUserId,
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
            this.sendWs({
              type: 'rtc-offer',
              toUserId: remoteUserId,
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
      if (type === 'rtc-offer' && data) {
        const slot = this.getOrCreateRtcSlot(fromUserId, false);
        if (!slot) return;
        const { pc } = slot;
        // Polite rollback if signaling collides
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
          this.sendWs({
            type: 'rtc-answer',
            toUserId: fromUserId,
            data: pc.localDescription,
          });
        }
      } else if (type === 'rtc-answer' && data) {
        const slot = this.rtcPeers.get(fromUserId);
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
        const slot = this.rtcPeers.get(fromUserId);
        if (!slot) return;
        const candidate = data as RTCIceCandidateInit;
        if (slot.pc.remoteDescription) {
          await slot.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        } else {
          slot.pendingIce.push(candidate);
        }
      }
    } catch {
      // WebSocket & HTTP relays remain active fallback
    }
  }

  public preconnectPeer(remoteUserId: string) {
    const cleanTarget = normalizeProfileId(remoteUserId);
    if (!cleanTarget || cleanTarget === this.userId) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.getOrCreateRtcSlot(cleanTarget, true);
    }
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
    this.userName = trimmed;
    this.userId = normalizeProfileId(trimmed);

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendWs({
        type: 'join',
        name: this.userName,
        clientId: this.clientId,
        tabId: this.tabId,
      });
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
        // Fall through to WebSocket / HTTP relay
      }
    } else {
      // Initiate WebRTC DataChannel handshake for next messages
      this.preconnectPeer(targetId);
    }

    // 2. WebSocket relay with delivery ack
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const wsDelivered = await new Promise<boolean>((resolve) => {
        const timeout = window.setTimeout(() => {
          this.pendingAcks.delete(packet.messageId);
          resolve(false);
        }, 2500);
        this.pendingAcks.set(packet.messageId, (delivered) => {
          window.clearTimeout(timeout);
          resolve(delivered);
        });
        const sent = this.sendWs({
          type: 'chat',
          toUserId: targetId,
          packet,
        });
        if (!sent) {
          window.clearTimeout(timeout);
          this.pendingAcks.delete(packet.messageId);
          resolve(false);
        }
      });
      if (wsDelivered) return true;
    }

    // 3. HTTP signaling relay fallback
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
      return res.ok;
    } catch {
      return false;
    }
  }

  public destroy() {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.fallbackPollTimer !== null) {
      window.clearInterval(this.fallbackPollTimer);
      this.fallbackPollTimer = null;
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
  }
}
