// Serverless peer-to-peer presence and messaging (WebRTC, signalling over public Nostr relays).
// Everyone who has the page open joins the same "lobby" room, so the site knows who is here right now.
const APP_ID = 'rangbaz-paint-swirl-maboox-v1';
// Same well-known relays that work for Paintwo (shared relay list)
const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.band', 'wss://nostr.mom', 'wss://relay.snort.social', 'wss://offchain.pub'];

let trystero = null;
async function lib() {
  if (!trystero) trystero = await import('../vendor/trystero-nostr.js');
  return trystero;
}

export class Channel {
  constructor(roomName, handlers = {}) {
    this.roomName = roomName;
    this.peers = new Map(); // id -> profile
    this.handlers = handlers;
    this.ready = this._join().catch(err => { console.warn('p2p failed', err); this.failed = true; handlers.onFail?.(err); });
  }
  async _join() {
    const { joinRoom, selfId } = await lib();
    this.selfId = selfId;
    this.room = joinRoom({ appId: APP_ID, relayUrls: RELAYS, relayRedundancy: RELAYS.length }, this.roomName);
    const [sendHello, getHello] = this.room.makeAction('hello');
    const [sendMsg, getMsg] = this.room.makeAction('msg');
    this._sendHello = sendHello; this._sendMsg = sendMsg;
    getHello((profile, id) => {
      const known = this.peers.has(id);
      this.peers.set(id, { ...profile, id, seen: Date.now() });
      if (!known) this.handlers.onPeers?.(this.peers);
      else this.handlers.onUpdate?.(id, this.peers.get(id));
    });
    getMsg((data, id) => this.handlers.onMsg?.(data, id));
    this.room.onPeerJoin(id => { if (this.profile) sendHello(this.profile, id); });
    this.room.onPeerLeave(id => { this.peers.delete(id); this.handlers.onPeers?.(this.peers); });
  }
  async hello(profile) {
    this.profile = profile;
    await this.ready;
    if (this._sendHello) this._sendHello(profile);
  }
  async send(data) {
    await this.ready;
    if (this._sendMsg) this._sendMsg(data);
  }
  leave() { try { this.room?.leave(); } catch (e) { /* ignore */ } }
}
