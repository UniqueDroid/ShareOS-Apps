'use strict';

/**
 * One live picture over WebRTC, from MediaMTX (WHEP) or go2rtc (WebSocket).
 *
 * The viewer account goes along in the two ways the programs accept from a page
 * on another port: MediaMTX takes a header, go2rtc refuses the browser's CORS
 * preflight, so there the account is part of the WebSocket address.
 *
 * onstate(state): "loading", "playing" or why there is no picture:
 *   "codec"    the browser cannot play what the camera sends
 *   "blocked"  the port does not answer the browser (with HTTPS: certificate)
 *   "camera"   the box gets no picture from the camera
 *   "lost"     the connection ended
 */
class CameraPlayer {
  constructor(video, source, onstate) {
    this.video = video;
    this.source = source;      // { backend, url, user, password }
    this.onstate = onstate;
    this.run = 0;              // a stopped attempt must not touch the next one
    video.addEventListener('playing', () => { if (this.pc) { clearTimeout(this.timer); this.set('playing'); } });
  }

  set(state) { if (state !== this.state) { this.state = state; this.onstate(state); } }

  async start() {
    this.stop();
    const run = ++this.run, mine = () => run === this.run;
    const end = (state) => { if (mine()) { this.stop(); this.set(state); } };
    this.set('loading');
    const pc = this.pc = new RTCPeerConnection();
    pc.addTransceiver('video', { direction: 'recvonly' });
    pc.ontrack = (e) => { if (mine()) { this.video.srcObject = new MediaStream([e.track]); this.video.play().catch(() => {}); } };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && this.ws) { this.ws.close(); this.ws = null; }
      if (pc.connectionState === 'failed') end('lost');
      if (pc.connectionState === 'disconnected') setTimeout(() => { if (pc.connectionState === 'disconnected') end('lost'); }, 5000);
    };
    // the first picture can take 15 seconds: cameras send a whole one only now and then
    this.timer = setTimeout(() => end('camera'), 30000);
    try {
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (!mine()) return;
      await (this.source.backend === 'mediamtx' ? this.whep(pc, mine) : this.socket(pc, mine));
    } catch (e) {
      end(e.state || 'camera');
    }
  }

  async whep(pc, mine) {
    const auth = { Authorization: 'Basic ' + btoa(this.source.user + ':' + this.source.password) };
    let r;
    try {
      r = await fetch(this.source.url, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/sdp' }, body: pc.localDescription.sdp });
    } catch (_) { throw problem('blocked'); }
    const text = await r.text(), at = r.headers.get('Location');
    const session = r.ok && at ? new URL(at, this.source.url).href : null;
    const leave = () => { if (session) fetch(session, { method: 'DELETE', headers: auth, keepalive: true }).catch(() => {}); };
    if (!mine()) { leave(); return; }
    if (!r.ok) throw problem(/codec/i.test(text) ? 'codec' : 'camera');
    this.leave = leave;
    // MediaMTX also says yes without a common codec, with the video switched off in its answer
    if (/^m=video 0 /m.test(text)) throw problem('codec');
    await pc.setRemoteDescription({ type: 'answer', sdp: text });
  }

  socket(pc, mine) {
    const u = new URL(this.source.url);
    u.username = this.source.user; u.password = this.source.password;
    return new Promise((done, fail) => {
      const ws = this.ws = new WebSocket(u.href), early = [];
      let open = false, answered = false;
      ws.onopen = () => { open = true; ws.send(JSON.stringify({ type: 'webrtc/offer', value: pc.localDescription.sdp })); };
      ws.onclose = () => { if (!answered) fail(problem(open ? 'camera' : 'blocked')); };
      ws.onmessage = async (e) => {
        if (!mine() || typeof e.data !== 'string') return;
        const m = JSON.parse(e.data), add = (c) => pc.addIceCandidate({ candidate: c, sdpMid: '0' }).catch(() => {});
        if (m.type === 'error') fail(problem(/codec/i.test(m.value) ? 'codec' : 'camera'));
        else if (m.type === 'webrtc/candidate') { if (answered) add(m.value); else early.push(m.value); }
        else if (m.type === 'webrtc/answer') {
          try { await pc.setRemoteDescription({ type: 'answer', sdp: m.value }); } catch (_) { fail(problem('codec')); return; }
          answered = true; early.forEach(add); done();
        }
      };
    });
  }

  stop() {
    this.run++;
    clearTimeout(this.timer);
    if (this.ws) { this.ws.onclose = null; this.ws.close(); this.ws = null; }
    if (this.leave) { this.leave(); this.leave = null; }
    if (this.pc) { this.pc.close(); this.pc = null; }
    this.video.srcObject = null;
    this.state = null;
  }
}

const problem = (state) => Object.assign(new Error(state), { state });

// all addresses of the browser in the offer, but never wait long for them
const gathered = (pc) => new Promise((done) => {
  if (pc.iceGatheringState === 'complete') { done(); return; }
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') done(); });
  setTimeout(done, 1000);
});
