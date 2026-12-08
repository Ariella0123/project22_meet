(function () {
  'use strict';
  class MeetWebRTC extends EventTarget {
    constructor(signaling, localStream) {
      super();
      this.signaling = signaling;
      this.localStream = localStream;
      this.displayStream = null;
      this.localId = signaling.participantId;
      this.peers = new Map();
      this.remoteStreams = new Map();
      this.closed = false;
      this.audioContext = null;
      this.analyserTimers = new Map();
      this.configuration = {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' }
        ]
      };
      this.signaling.addEventListener('signal', (event) => this.receiveSignal(event.detail));
      this.signaling.addEventListener('participants', (event) => this.updateParticipants(event.detail));
    }
    updateParticipants(participants) {
      const current = new Set(participants.map((person) => person.id).filter((id) => id !== this.localId));
      for (const id of this.peers.keys()) if (!current.has(id)) this.removePeer(id);
      participants.forEach((person) => {
        if (person.id !== this.localId) this.getPeer(person.id, person.name);
      });
    }
    getPeer(id, name) {
      let state = this.peers.get(id);
      if (state) {
        state.name = name || state.name;
        return state;
      }
      const pc = new RTCPeerConnection(this.configuration);
      state = { pc, name: name || 'Participant', makingOffer: false, ignoreOffer: false, isSettingRemoteAnswerPending: false, pendingCandidates: [] };
      this.peers.set(id, state);
      this.remoteStreams.set(id, new MediaStream());
      this.localStream.getTracks().forEach((track) => pc.addTrack(track, this.localStream));
      ['audio', 'video'].forEach((kind) => {
        if (!this.localStream.getTracks().some((track) => track.kind === kind)) {
          pc.addTransceiver(kind, { direction: 'recvonly' });
        }
      });
      pc.ontrack = (event) => {
        const stream = this.remoteStreams.get(id);
        const incoming = event.streams[0];
        if (incoming) {
          incoming.getTracks().forEach((track) => {
            if (!stream.getTracks().some((existing) => existing.id === track.id)) stream.addTrack(track);
          });
        } else if (!stream.getTracks().some((existing) => existing.id === event.track.id)) stream.addTrack(event.track);
        this.dispatchEvent(new CustomEvent('remote-stream', { detail: { id, name: state.name, stream } }));
        this.watchAudio(id, stream);
      };
      pc.onicecandidate = (event) => {
        if (event.candidate) this.signaling.sendSignal(id, { type: 'candidate', candidate: event.candidate }).catch((error) => this.report(error));
      };
      pc.onnegotiationneeded = async () => {
        try {
          state.makingOffer = true;
          await pc.setLocalDescription();
          await this.signaling.sendSignal(id, { type: pc.localDescription.type, sdp: pc.localDescription.sdp });
        } catch (error) {
          this.report(error);
        } finally {
          state.makingOffer = false;
        }
      };
      pc.onconnectionstatechange = () => {
        this.dispatchEvent(new CustomEvent('connection', { detail: { id, state: pc.connectionState } }));
        if (pc.connectionState === 'failed') pc.restartIce();
      };
      return state;
    }
    async receiveSignal(envelope) {
      const state = this.getPeer(envelope.from);
      const { pc } = state;
      const signal = envelope.signal || {};
      try {
        if (signal.type === 'candidate') {
        if (signal.candidate) {
          const candidate = new RTCIceCandidate(signal.candidate);
          if (!pc.remoteDescription) state.pendingCandidates.push(candidate);
          else await pc.addIceCandidate(candidate);
        }
          return;
        }
        const description = new RTCSessionDescription({ type: signal.type, sdp: signal.sdp });
        const readyForOffer = !state.makingOffer && (pc.signalingState === 'stable' || state.isSettingRemoteAnswerPending);
        const offerCollision = description.type === 'offer' && !readyForOffer;
        state.ignoreOffer = !this.isPolite(envelope.from) && offerCollision;
        if (state.ignoreOffer) return;
        state.isSettingRemoteAnswerPending = description.type === 'answer';
        await pc.setRemoteDescription(description);
        state.isSettingRemoteAnswerPending = false;
        const queuedCandidates = state.pendingCandidates.splice(0);
        for (const candidate of queuedCandidates) await pc.addIceCandidate(candidate);
        if (description.type === 'offer') {
          await pc.setLocalDescription();
          await this.signaling.sendSignal(envelope.from, { type: pc.localDescription.type, sdp: pc.localDescription.sdp });
        }
      } catch (error) {
        if (!state.ignoreOffer) this.report(error);
      }
    }
    isPolite(remoteId) {
      return this.localId.localeCompare(remoteId) > 0;
    }
    async replaceTrack(kind, newTrack) {
      const replacements = [];
      const keepScreenOnPeers = kind === 'video' && this.displayStream;
      if (!keepScreenOnPeers) {
        for (const { pc } of this.peers.values()) {
          const transceiver = pc.getTransceivers().find((item) => item.receiver.track.kind === kind);
          const sender = transceiver?.sender || pc.getSenders().find((item) => item.track?.kind === kind);
          if (sender) {
            replacements.push(sender.replaceTrack(newTrack));
            if (newTrack && transceiver?.direction === 'recvonly') transceiver.direction = 'sendrecv';
          }
        }
      }
      await Promise.all(replacements);
      const old = this.localStream.getTracks().find((track) => track.kind === kind);
      if (old && old !== newTrack) {
        this.localStream.removeTrack(old);
        old.stop();
      }
      if (newTrack && !this.localStream.getTracks().includes(newTrack)) this.localStream.addTrack(newTrack);
    }
    async switchDevice(kind, deviceId) {
      const constraints = kind === 'mic' ? { audio: deviceId ? { deviceId: { exact: deviceId } } : true, video: false }
        : { audio: false, video: deviceId ? { deviceId: { exact: deviceId } } : true };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (error) {
        if (error.name !== 'NotFoundError' || !deviceId) throw error;
        stream = await navigator.mediaDevices.getUserMedia(kind === 'mic' ? { audio: true, video: false } : { audio: false, video: true });
        localStorage.removeItem('meet-settings-' + kind);
        const select = document.getElementById('settings-' + kind);
        if (select) select.selectedIndex = 0;
        window.meetToast?.('Selected device is unavailable. Switched to the default device.');
      }
      const track = stream.getTracks()[0];
      const currentTrack = this.localStream.getTracks().find((item) => item.kind === track.kind);
      if (currentTrack) track.enabled = currentTrack.enabled;
      await this.replaceTrack(kind === 'mic' ? 'audio' : 'video', track);
      if (window.meetUpdateLocalMedia) window.meetUpdateLocalMedia(kind === 'camera' && this.displayStream ? this.displayStream : this.localStream);
    }
    async startScreenShare() {
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('Screen sharing is not supported in this browser.');
      if (this.displayStream) return this.stopScreenShare();
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      this.displayStream = stream;
      const screenTrack = stream.getVideoTracks()[0];
      await Promise.all(Array.from(this.peers.values()).map(({ pc }) => {
        const transceiver = pc.getTransceivers().find((item) => item.receiver.track.kind === 'video');
        const sender = transceiver?.sender || pc.getSenders().find((item) => item.track?.kind === 'video');
        if (transceiver?.direction === 'recvonly') transceiver.direction = 'sendrecv';
        return sender ? sender.replaceTrack(screenTrack) : Promise.resolve();
      }));
      if (window.meetUpdateLocalMedia) window.meetUpdateLocalMedia(stream);
      screenTrack.addEventListener('ended', () => this.stopScreenShare().catch((error) => this.report(error)), { once: true });
      this.signaling.sendEvent('screen_share', { active: true }).catch((error) => this.report(error));
      this.dispatchEvent(new CustomEvent('screen-share', { detail: { active: true } }));
    }
    async stopScreenShare() {
      if (!this.displayStream) return;
      const stream = this.displayStream;
      this.displayStream = null;
      const cameraTrack = this.localStream.getVideoTracks()[0] || null;
      await Promise.all(Array.from(this.peers.values()).map(({ pc }) => {
        const transceiver = pc.getTransceivers().find((item) => item.receiver.track.kind === 'video');
        const sender = transceiver?.sender || pc.getSenders().find((item) => item.track?.kind === 'video');
        if (!cameraTrack && transceiver?.direction === 'sendrecv') transceiver.direction = 'recvonly';
        return sender ? sender.replaceTrack(cameraTrack) : Promise.resolve();
      }));
      stream.getTracks().forEach((track) => track.stop());
      if (window.meetUpdateLocalMedia) window.meetUpdateLocalMedia(this.localStream);
      this.signaling.sendEvent('screen_share', { active: false }).catch((error) => this.report(error));
      this.dispatchEvent(new CustomEvent('screen-share', { detail: { active: false } }));
    }
    watchAudio(id, stream) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass || !stream.getAudioTracks().length) return;
      if (!this.audioContext) this.audioContext = new AudioContextClass();
      const analyser = this.audioContext.createAnalyser();
      analyser.fftSize = 512;
      this.audioContext.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const check = () => {
        if (!this.peers.has(id)) return;
        analyser.getByteFrequencyData(data);
        const average = data.reduce((sum, value) => sum + value, 0) / data.length;
        this.dispatchEvent(new CustomEvent('active-speaker', { detail: { id, active: average > 13 } }));
        this.analyserTimers.set(id, requestAnimationFrame(check));
      };
      check();
    }
    removePeer(id) {
      const state = this.peers.get(id);
      if (state) state.pc.close();
      this.peers.delete(id);
      this.remoteStreams.delete(id);
      const frame = this.analyserTimers.get(id);
      if (frame) cancelAnimationFrame(frame);
      this.analyserTimers.delete(id);
      this.dispatchEvent(new CustomEvent('remote-left', { detail: { id } }));
    }
    async close() {
      this.closed = true;
      for (const id of this.peers.keys()) this.removePeer(id);
      if (this.displayStream) this.displayStream.getTracks().forEach((track) => track.stop());
      this.displayStream = null;
      if (this.audioContext) await this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    report(error) {
      this.dispatchEvent(new CustomEvent('error', { detail: error }));
    }
  }
  window.MeetWebRTC = MeetWebRTC;
})();
