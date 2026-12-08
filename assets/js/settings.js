(function () {
  'use strict';
  class MeetSettingsModal {
    constructor() {
      this.modal = document.getElementById('settings-modal');
      this.preview = document.getElementById('settings-preview');
      this.meter = document.getElementById('mic-meter');
      this.stream = null;
      this.audioContext = null;
      this.meterFrame = 0;
      this.tab = 'audio';
      this.bind();
    }
    bind() {
      if (!this.modal) return;
      this.modal.querySelectorAll('[data-close-settings]').forEach((el) => el.addEventListener('click', () => this.close()));
      this.modal.querySelectorAll('[data-settings-tab]').forEach((el) => el.addEventListener('click', () => {
        this.selectTab(el.dataset.settingsTab);
        this.activateTab().catch((error) => window.meetToast?.(error.message));
      }));
      document.querySelectorAll('[data-open-settings]').forEach((el) => el.addEventListener('click', () => this.open()));
      this.modal.addEventListener('click', (event) => { if (event.target === this.modal) this.close(); });
      ['settings-mic', 'settings-camera', 'settings-speaker'].forEach((id) => {
        const select = document.getElementById(id);
        if (select) select.addEventListener('change', () => this.deviceChanged(select));
      });
      const test = document.getElementById('test-speaker');
      if (test) test.addEventListener('click', () => this.testSpeaker());
    }
    async open() {
      this.modal.classList.remove('hidden');
      this.selectTab(this.tab);
      try {
        await this.enumerateDevices();
        if (this.tab === 'audio') await this.startMeter();
        else if (this.tab === 'video') await this.refreshPreview();
      } catch (error) {
        window.meetToast?.(error.message || 'Could not load media devices.');
      }
    }
    close() {
      this.modal.classList.add('hidden');
      this.stopTemporaryMedia();
    }
    selectTab(tab) {
      this.tab = tab;
      this.modal.querySelectorAll('[data-settings-tab]').forEach((button) => button.classList.toggle('active', button.dataset.settingsTab === tab));
      this.modal.querySelectorAll('[data-settings-panel]').forEach((panel) => panel.classList.toggle('hidden', panel.dataset.settingsPanel !== tab));
    }
    async activateTab() {
      if (this.modal.classList.contains('hidden')) return;
      this.stopTemporaryMedia();
      if (this.tab === 'audio') await this.startMeter();
      if (this.tab === 'video') await this.refreshPreview();
    }
    async enumerateDevices() {
      if (!navigator.mediaDevices?.enumerateDevices) throw new Error('Media device selection is not supported in this browser.');
      let devices = await navigator.mediaDevices.enumerateDevices();
      if (devices.some((device) => !device.label) && navigator.mediaDevices.getUserMedia) {
        try {
          const permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
          permissionStream.getTracks().forEach((track) => track.stop());
        } catch (_) {
          // Enumeration still works when permission is denied, but labels may be hidden.
        }
        devices = await navigator.mediaDevices.enumerateDevices();
      }
      this.fillSelect('settings-mic', devices.filter((device) => device.kind === 'audioinput'), 'Default microphone');
      this.fillSelect('settings-speaker', devices.filter((device) => device.kind === 'audiooutput'), 'Default speaker');
      this.fillSelect('settings-camera', devices.filter((device) => device.kind === 'videoinput'), 'Default camera');
      ['settings-mic', 'settings-speaker', 'settings-camera'].forEach((id) => {
        const select = document.getElementById(id);
        const remembered = localStorage.getItem('meet-' + id);
        if (remembered && select && Array.from(select.options).some((option) => option.value === remembered)) select.value = remembered;
      });
    }
    fillSelect(id, devices, fallback) {
      const select = document.getElementById(id);
      if (!select) return;
      const previous = select.value;
      select.replaceChildren();
      if (!devices.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = fallback + ' (not available)';
        select.append(option);
        return;
      }
      devices.forEach((device, index) => {
        const option = document.createElement('option');
        option.value = device.deviceId;
        option.textContent = device.label || `${fallback} ${index + 1}`;
        select.append(option);
      });
      if (Array.from(select.options).some((option) => option.value === previous)) select.value = previous;
    }
    async deviceChanged(select) {
      localStorage.setItem('meet-' + select.id, select.value);
      if (select.id === 'settings-camera' && this.tab === 'video') {
        try { await this.refreshPreview(); } catch (error) { window.meetToast?.(error.message); }
      }
      window.dispatchEvent(new CustomEvent('meet:devicechange', { detail: { kind: select.id.replace('settings-', ''), deviceId: select.value } }));
    }
    constraints(kind) {
      const select = document.getElementById('settings-' + kind);
      const deviceId = select?.value;
      return deviceId ? { deviceId: { exact: deviceId } } : true;
    }
    async startMeter() {
      if (!navigator.mediaDevices?.getUserMedia || !this.meter) return;
      this.stopTemporaryMedia();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: this.constraints('mic'), video: false });
      this.stream = stream;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      this.audioContext = new AudioContextClass();
      const analyser = this.audioContext.createAnalyser();
      analyser.fftSize = 256;
      this.audioContext.createMediaStreamSource(stream).connect(analyser);
      const values = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        analyser.getByteFrequencyData(values);
        const average = values.reduce((sum, value) => sum + value, 0) / values.length;
        this.meter.style.width = Math.min(100, Math.round(average * 1.8)) + '%';
        this.meterFrame = requestAnimationFrame(draw);
      };
      draw();
    }
    async refreshPreview() {
      if (!this.preview || !navigator.mediaDevices?.getUserMedia) return;
      this.stopPreviewOnly();
      this.preview.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: this.constraints('camera') });
    }
    async testSpeaker() {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return window.meetToast?.('Audio playback test is not supported.');
      const context = new AudioContextClass();
      const speaker = document.getElementById('settings-speaker')?.value;
      if (speaker && typeof context.setSinkId === 'function') {
        try { await context.setSinkId(speaker); }
        catch (error) { await context.close(); return window.meetToast?.('Could not select this speaker: ' + error.message); }
      } else if (speaker) {
        window.meetToast?.('This browser can test audio only on its default speaker.');
      }
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 660;
      gain.gain.value = 0.08;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.35);
      oscillator.onended = () => context.close();
    }
    stopPreviewOnly() {
      if (this.preview?.srcObject) this.preview.srcObject.getTracks().forEach((track) => track.stop());
      if (this.preview) this.preview.srcObject = null;
    }
    stopMeter() {
      if (this.meterFrame) cancelAnimationFrame(this.meterFrame);
      this.meterFrame = 0;
      if (this.meter) this.meter.style.width = '0%';
      if (this.audioContext) this.audioContext.close().catch(() => {});
      this.audioContext = null;
      if (this.stream) this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    stopTemporaryMedia() {
      this.stopMeter();
      this.stopPreviewOnly();
    }
  }
  window.MeetSettingsModal = MeetSettingsModal;
  document.addEventListener('DOMContentLoaded', () => { window.meetSettings = new MeetSettingsModal(); });
})();
