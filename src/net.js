// Tiny PeerJS wrapper: WebRTC DataConnection between two phones, no server of our own.
import Peer from 'peerjs';

const PREFIX = 'boltbound-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const ICE = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
  ],
  iceCandidatePoolSize: 4,
};

export function makeRoomCode(len = 5) {
  let s = '';
  const arr = new Uint32Array(len);
  if (window.crypto?.getRandomValues) window.crypto.getRandomValues(arr);
  else for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 1e9);
  for (let i = 0; i < len; i++) s += CODE_CHARS[arr[i] % CODE_CHARS.length];
  return s;
}

export function normalizeCode(str) {
  return String(str || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

export class Net {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = null;
    this.code = null;
    this.onMessage = null;
    this.onOpen = null;
    this.onClose = null;
    this.onError = null;
    this.onPeerOpen = null;
    this.connected = false;
    this._joinTimeout = null;
    this._hostTimeout = null;
    this._joinRetryTimer = null;
  }

  get isConnected() {
    return Boolean(this.conn && this.conn.open);
  }

  host(code) {
    this.close();
    this.role = 'host';
    this.code = code;
    const peer = new Peer(PREFIX + code, { debug: 0, config: ICE });
    this.peer = peer;
    // heartbeat timeout so the lobby never hangs on "Creating room…"
    this._hostTimeout = setTimeout(() => {
      if (this.peer === peer && !peer.open && !peer.destroyed) {
        this.onError?.({ type: 'timeout', message: 'Could not reach the matchmaking service' });
      }
    }, 12000);
    peer.on('open', () => {
      if (this.peer !== peer) return;
      if (this._hostTimeout) { clearTimeout(this._hostTimeout); this._hostTimeout = null; }
      this.onPeerOpen?.();
    });
    peer.on('connection', (conn) => {
      if (this.peer !== peer) { try { conn.close(); } catch (e) {} return; }
      if (this.conn && this.conn.open) { try { conn.close(); } catch (e) {} return; }
      this._attach(conn);
    });
    peer.on('error', (err) => {
      if (this._hostTimeout) { clearTimeout(this._hostTimeout); this._hostTimeout = null; }
      if (this.peer === peer) this.onError?.(err);
    });
    peer.on('disconnected', () => {
      // try to reconnect to the signalling server while idle
      if (this.peer === peer && !this.connected) { try { peer.reconnect(); } catch (e) {} }
    });
  }

  join(code, _try = 0) {
    this.close();
    this.role = 'guest';
    this.code = code;
    const peer = new Peer({ debug: 0, config: ICE });
    this.peer = peer;
    let opened = false;
    let failed = false;
    const fail = (err, retryable = true) => {
      if (this.peer !== peer || failed) return;
      failed = true;
      if (this._joinTimeout) { clearTimeout(this._joinTimeout); this._joinTimeout = null; }
      if (retryable && _try < 1) {
        this._joinRetryTimer = setTimeout(() => {
          this._joinRetryTimer = null;
          if (this.role === 'guest' && this.code === code) this.join(code, _try + 1);
        }, 400);
        return;
      }
      this.onError?.(err);
    };
    peer.on('open', () => {
      if (this.peer !== peer) return;
      opened = true;
      const conn = peer.connect(PREFIX + code, { reliable: true, metadata: { game: 'boltbound' } });
      this._attach(conn);
      this._joinTimeout = setTimeout(() => {
        this._joinTimeout = null;
        if (!this.isConnected && this.peer === peer) {
          try { conn.close(); } catch (e) {}
          fail({ type: 'timeout', message: 'Connection timed out' }, true);
        }
      }, 14000);
    });
    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      const t = err?.type;
      fail(err, t !== 'peer-unavailable');
    });
    this._joinTimeout = setTimeout(() => {
      if (!opened && this.peer === peer && !peer.destroyed) {
        fail({ type: 'timeout', message: 'Could not reach the matchmaking service' }, true);
      }
    }, 12000);
  }

  _attach(conn) {
    this.conn = conn;
    conn.on('open', () => {
      if (this.conn !== conn) return;
      this.connected = true;
      if (this._joinTimeout) { clearTimeout(this._joinTimeout); this._joinTimeout = null; }
      this.onOpen?.();
    });
    conn.on('data', (data) => {
      if (this.conn === conn) this.onMessage?.(data);
    });
    conn.on('close', () => {
      if (this.conn !== conn) return;
      this.connected = false;
      this.onClose?.();
    });
    conn.on('error', (err) => {
      if (this.conn === conn) this.onError?.(err);
    });
  }

  send(msg) {
    if (!this.isConnected) return false;
    try { this.conn.send(msg); return true; } catch (e) { return false; }
  }

  close() {
    if (this._joinTimeout) { clearTimeout(this._joinTimeout); this._joinTimeout = null; }
    if (this._joinRetryTimer) { clearTimeout(this._joinRetryTimer); this._joinRetryTimer = null; }
    if (this._hostTimeout) { clearTimeout(this._hostTimeout); this._hostTimeout = null; }
    this.connected = false;
    const conn = this.conn;
    const peer = this.peer;
    this.conn = null;
    this.peer = null;
    this.role = null;
    this.code = null;
    try { conn?.close(); } catch (e) {}
    try { peer?.destroy(); } catch (e) {}
  }
}
