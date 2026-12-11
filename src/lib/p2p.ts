import Peer, { type DataConnection } from 'peerjs';
import type { OnlinePeer, TranslationMode } from '../types';

export interface P2PChatPacket {
  kind: 'chat';
  messageId: string;
  fromPeerId: string;
  fromName: string;
  text: string;
  timestamp: number;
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
  peerId: string;
  userName: string;
  onOnlinePeersChange: (peers: OnlinePeer[]) => void;
  onIncomingMessage: (packet: P2PChatPacket) => void;
}

export class P2PMeshSession {
  private peerId: string;
  private userName: string;
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private eventSource: EventSource | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private seenMessageIds = new Set<string>();
  private onOnlinePeersChange: (peers: OnlinePeer[]) => void;
  private onIncomingMessage: (packet: P2PChatPacket) => void;
  private destroyed = false;
  private reconnectTimer: number | null = null;

  constructor(options: CreateP2PSessionOptions) {
    this.peerId = options.peerId;
    this.userName = options.userName;
    this.onOnlinePeersChange = options.onOnlinePeersChange;
    this.onIncomingMessage = options.onIncomingMessage;
    this.init();
  }

  private init() {
    if (this.destroyed || !this.userName.trim()) return;

    // 1. WebRTC PeerJS for direct browser-to-browser P2P DataChannels
    try {
      this.peer = new Peer(this.peerId);
      this.peer.on('connection', (conn) => {
        this.attachDataConnection(conn);
      });
      this.peer.on('error', () => {
        // Fallback relay handles delivery seamlessly if PeerJS cloud signaling is blocked
      });
    } catch {
      // Fallback relay handles delivery
    }

    // 2. BroadcastChannel for instant local multi-tab discovery & messaging
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel('noor_p2p_mesh');
        this.broadcastChannel.onmessage = (event) => {
          const data = event.data as
            | { type: 'chat'; toPeerId: string; packet: P2PChatPacket }
            | undefined;
          if (data?.type === 'chat' && data.toPeerId === this.peerId) {
            this.handlePacket(data.packet);
          }
        };
      } catch {
        // Ignore if blocked
      }
    }

    // 3. Ephemeral SSE discovery stream so all online users see each other in real time
    this.connectPresenceStream();
  }

  private connectPresenceStream() {
    if (this.destroyed || !this.userName.trim()) return;
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }

    const params = new URLSearchParams({
      peerId: this.peerId,
      name: this.userName.trim(),
    });
    const es = new EventSource(`/api/p2p/stream?${params.toString()}`);
    this.eventSource = es;

    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as
          | { type: 'peers'; peers: OnlinePeer[] }
          | { type: 'signal'; fromPeerId: string; fromName: string; payload: P2PChatPacket };

        if (msg.type === 'peers' && Array.isArray(msg.peers)) {
          this.onOnlinePeersChange(
            msg.peers.filter((p) => p.peerId !== this.peerId)
          );
        } else if (msg.type === 'signal' && msg.payload?.kind === 'chat') {
          this.handlePacket(msg.payload);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };

    es.onerror = () => {
      es.close();
      if (!this.destroyed && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connectPresenceStream();
        }, 3000);
      }
    };
  }

  private attachDataConnection(conn: DataConnection) {
    this.connections.set(conn.peer, conn);
    conn.on('data', (raw) => {
      const packet = raw as P2PChatPacket;
      if (packet && packet.kind === 'chat') {
        this.handlePacket(packet);
      }
    });
    conn.on('close', () => {
      this.connections.delete(conn.peer);
    });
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
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const hadName = Boolean(this.userName.trim());
    this.userName = trimmed;
    if (!hadName) {
      this.init();
      return;
    }
    void fetch('/api/p2p/name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ peerId: this.peerId, name: trimmed }),
    }).catch(() => {});
  }

  public async sendMessage(toPeerId: string, packet: P2PChatPacket): Promise<boolean> {
    let sentViaWebRTC = false;

    // Try existing WebRTC DataChannel
    const existingConn = this.connections.get(toPeerId);
    if (existingConn && existingConn.open) {
      try {
        existingConn.send(packet);
        sentViaWebRTC = true;
      } catch {
        sentViaWebRTC = false;
      }
    } else if (this.peer && !this.peer.destroyed) {
      try {
        const conn = this.peer.connect(toPeerId, { reliable: true });
        conn.on('open', () => {
          this.attachDataConnection(conn);
        });
      } catch {
        // Fallback relay will deliver
      }
    }

    // Same-browser tab channel
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage({
          type: 'chat',
          toPeerId,
          packet,
        });
      } catch {
        // Ignore
      }
    }

    if (sentViaWebRTC) {
      return true;
    }

    // Ephemeral signaling relay fallback for strict NAT networks
    try {
      const res = await fetch('/api/p2p/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toPeerId,
          fromPeerId: this.peerId,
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
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.broadcastChannel) {
      this.broadcastChannel.close();
      this.broadcastChannel = null;
    }
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    }
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
  }
}
