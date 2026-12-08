(function () {
  'use strict';
  class MeetSignaling extends EventTarget {
    constructor(code) {
      super();
      this.code = code;
      this.participantId = '';
      this.eventCursor = 0;
      this.interval = 750;
      this.timer = null;
      this.busy = false;
      this.closed = false;
      this.state = { mic: true, camera: true, screen: false, hand: false };
    }
    async request(payload) {
      const response = await fetch('api/signal.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: this.code, participantId: this.participantId, ...payload })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || `Meeting request failed (${response.status}).`);
      return result;
    }
    async join(name, state) {
      const result = await this.request({ action: 'join', name, mic: state.mic, camera: state.camera });
      this.participantId = result.participantId;
      this.eventCursor = result.eventCursor || 0;
      this.state = { ...this.state, ...state };
      this.dispatchEvent(new CustomEvent('joined', { detail: result }));
      this.startPolling();
      return result;
    }
    startPolling() {
      if (this.timer) clearInterval(this.timer);
      this.closed = false;
      this.timer = setInterval(() => this.poll(), this.interval);
      this.poll();
    }
    async poll() {
      if (this.busy || this.closed || !this.participantId) return;
      this.busy = true;
      try {
        const result = await this.request({ action: 'heartbeat', ...this.state, eventCursor: this.eventCursor });
        this.eventCursor = Math.max(this.eventCursor, result.eventCursor || 0);
        this.dispatchEvent(new CustomEvent('participants', { detail: result.participants || [] }));
        (result.signals || []).forEach((signal) => this.dispatchEvent(new CustomEvent('signal', { detail: signal })));
        (result.events || []).forEach((event) => this.dispatchEvent(new CustomEvent('event', { detail: event })));
      } catch (error) {
        this.dispatchEvent(new CustomEvent('error', { detail: error }));
      } finally {
        this.busy = false;
      }
    }
    setState(state) {
      this.state = { ...this.state, ...state };
    }
    async sendSignal(to, signal) {
      return this.request({ action: 'signal', to, signal });
    }
    async sendEvent(type, data) {
      return this.request({ action: 'event', type, data });
    }
    async leave() {
      this.closed = true;
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      if (this.participantId) {
        try { await this.request({ action: 'leave' }); }
        finally { this.participantId = ''; }
      }
    }
  }
  window.MeetSignaling = MeetSignaling;
})();
