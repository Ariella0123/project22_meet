(function () {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const storedName = () => (localStorage.getItem('meet-display-name') || 'Google User').trim() || 'Google User';
  const initials = (name) => (name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase() || 'G');
  let toastTimer;
  window.meetToast = (message) => {
    const toast = $('#app-toast');
    if (!toast) return;
    toast.textContent = String(message);
    toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden'), 3600);
  };
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }
  async function roomRequest(payload) {
    const response = await fetch('api/room.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Meeting request failed.');
    return result;
  }
  function joinUrl(code) {
    return new URL('room.php?code=' + encodeURIComponent(code), location.href).href;
  }
  function formatCode(value) {
    const raw = String(value).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10);
    if (raw.length <= 3) return raw;
    if (raw.length <= 7) return raw.slice(0, 3) + '-' + raw.slice(3);
    return raw.slice(0, 3) + '-' + raw.slice(3, 7) + '-' + raw.slice(7);
  }
  function showModal(id) { $('#' + id)?.classList.remove('hidden'); }
  function closeModal(id) { $('#' + id)?.classList.add('hidden'); }

  function initHome() {
    const time = $('#current-time');
    const updateTime = () => { if (time) time.textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date()); };
    updateTime();
    setInterval(updateTime, 30000);
    const profileName = $('#display-name');
    const display = $('#profile-name-display');
    const avatar = $('#profile-avatar');
    const profileButton = $('#profile-button');
    const syncName = (name) => {
      if (profileName) profileName.value = name;
      if (display) display.textContent = name;
      if (avatar) avatar.textContent = initials(name);
      if (profileButton) profileButton.textContent = initials(name);
    };
    syncName(storedName());
    $('#save-name')?.addEventListener('click', () => {
      const name = (profileName.value.trim() || 'Google User').slice(0, 40);
      localStorage.setItem('meet-display-name', name);
      syncName(name);
      $('#profile-menu').classList.add('hidden');
      window.meetToast('Display name saved.');
    });
    profileButton?.addEventListener('click', () => {
      $('#help-menu').classList.add('hidden');
      $('#profile-menu').classList.toggle('hidden');
    });
    $('#help-button')?.addEventListener('click', () => {
      $('#profile-menu').classList.add('hidden');
      $('#help-menu').classList.toggle('hidden');
    });
    document.addEventListener('click', (event) => {
      if (!event.target.closest('#profile-menu,#profile-button')) $('#profile-menu')?.classList.add('hidden');
      if (!event.target.closest('#help-menu,#help-button')) $('#help-menu')?.classList.add('hidden');
      if (!event.target.closest('#new-meeting-menu,#new-meeting-button')) $('#new-meeting-menu')?.classList.add('hidden');
    });
    $('#new-meeting-button')?.addEventListener('click', () => $('#new-meeting-menu').classList.toggle('hidden'));
    $('#create-later')?.addEventListener('click', async () => {
      $('#new-meeting-menu').classList.add('hidden');
      try {
        const room = await roomRequest({ action: 'create' });
        const link = joinUrl(room.code);
        $('#created-link').value = link;
        $('#link-status').textContent = 'Meeting code: ' + room.code;
        showModal('link-modal');
      } catch (error) { window.meetToast(error.message); }
    });
    $('#start-instant')?.addEventListener('click', async () => {
      $('#new-meeting-menu').classList.add('hidden');
      try { const room = await roomRequest({ action: 'create' }); location.href = joinUrl(room.code); }
      catch (error) { window.meetToast(error.message); }
    });
    $('#copy-created-link')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('#created-link').value);
        $('#link-status').textContent = 'Link copied.';
      } catch (_) {
        $('#created-link').select();
        const copied = document.execCommand('copy');
        $('#link-status').textContent = copied ? 'Link copied.' : 'Select and copy the link.';
      }
    });
    $('#join-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const value = $('#meeting-code-input').value.trim();
      let candidate = value;
      try {
        if (/^https?:\/\//i.test(value) || /room\.php\?/i.test(value)) {
          const parsed = new URL(value, location.href);
          candidate = parsed.searchParams.get('code') || value.split('/').pop();
        }
        const result = await roomRequest({ action: 'validate', code: candidate });
        location.href = joinUrl(result.code);
      } catch (error) { window.meetToast(error.message); }
    });
    $('#meeting-code-input')?.addEventListener('input', (event) => {
      const input = event.target;
      if (/https?:\/\//i.test(input.value) || /room\.php\?/i.test(input.value)) return;
      const cursor = input.selectionStart;
      const before = input.value.slice(0, cursor).replace(/[^a-z0-9]/gi, '').length;
      const next = formatCode(input.value);
      input.value = next;
      let position = 0, count = 0;
      while (position < next.length && count < before) { if (/[a-z0-9]/i.test(next[position])) count++; position++; }
      input.setSelectionRange(position, position);
    });
    $$('#help-menu [data-help]').forEach((button) => button.addEventListener('click', () => {
      $('#help-menu').classList.add('hidden');
      if (button.dataset.help === 'shortcuts') showModal('shortcuts-modal');
      else showModal('feedback-modal');
    }));
    $$('[data-close-modal]').forEach((button) => button.addEventListener('click', () => button.closest('.modal-backdrop').classList.add('hidden')));
    $$('.modal-backdrop').forEach((modal) => modal.addEventListener('click', (event) => { if (event.target === modal) modal.classList.add('hidden'); }));
    const slides = [
      ['✦', 'Meet from anywhere', 'Bring everyone together with easy-to-join video calls.'],
      ['▤', 'Share your screen', 'Present a tab, window, or your entire screen during a call.'],
      ['♡', 'Stay connected', 'Use chat, reactions, and captions to keep everyone in sync.']
    ];
    let currentSlide = 0;
    const renderSlide = () => {
      $('#carousel-icon').textContent = slides[currentSlide][0];
      $('#carousel-title').textContent = slides[currentSlide][1];
      $('#carousel-copy').textContent = slides[currentSlide][2];
      $('#carousel-dots').replaceChildren(...slides.map((_, index) => {
        const dot = document.createElement('button');
        dot.className = index === currentSlide ? 'active' : '';
        dot.setAttribute('aria-label', `Show slide ${index + 1}`);
        dot.addEventListener('click', () => { currentSlide = index; renderSlide(); });
        return dot;
      }));
    };
    $('#carousel-prev')?.addEventListener('click', () => { currentSlide = (currentSlide + slides.length - 1) % slides.length; renderSlide(); });
    $('#carousel-next')?.addEventListener('click', () => { currentSlide = (currentSlide + 1) % slides.length; renderSlide(); });
    let rotate = setInterval(() => { currentSlide = (currentSlide + 1) % slides.length; renderSlide(); }, 6000);
    $('#home-carousel')?.addEventListener('mouseenter', () => clearInterval(rotate));
    $('#home-carousel')?.addEventListener('mouseleave', () => { clearInterval(rotate); rotate = setInterval(() => { currentSlide = (currentSlide + 1) % slides.length; renderSlide(); }, 6000); });
    renderSlide();
    $('#learn-more')?.addEventListener('click', (event) => { event.preventDefault(); window.meetToast('Create or join a meeting to get started.'); });
  }

  function initRoom() {
    const body = document.body;
    const code = body.dataset.code || '';
    const validCode = /^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/.test(code);
    const lobbyVideo = $('#lobby-video');
    const micButton = $('#lobby-mic');
    const cameraButton = $('#lobby-camera');
    const nameInput = $('#lobby-name');
    const state = { mic: true, camera: true, hand: false, screen: false };
    let lobbyStream = null;
    let signaling = null;
    let webRTC = null;
    let participants = [];
    let name = storedName();
    let meetingStarted = false;
    let recording = null;
    let recordingChunks = [];
    let captionRecognition = null;
    let captionsOn = false;
    let unread = 0;
    let eventAudioContext = null;
    let meetingStartedAt = 0;
    let clockTimer = 0;
    let returnTimer = 0;
    let refreshPeopleList = null;
    const drawer = $('#meeting-drawer');
    const drawerTitle = $('#drawer-title');
    const drawerContent = $('#drawer-content');

    $('#meeting-code-label').textContent = validCode ? code : 'Invalid meeting link';
    $('#toolbar-code').textContent = validCode ? code : '';
    $('#room-avatar').textContent = initials(name);
    nameInput.value = name;
    const setToggle = (button, enabled) => {
      button.classList.toggle('off', !enabled);
      button.classList.toggle('active', enabled);
    };
    const updateLocal = () => {
      if (lobbyStream) {
        lobbyStream.getAudioTracks().forEach((track) => { track.enabled = state.mic; });
        lobbyStream.getVideoTracks().forEach((track) => { track.enabled = state.camera; });
      }
      setToggle(micButton, state.mic);
      setToggle(cameraButton, state.camera);
      $('#lobby-camera-off').classList.toggle('hidden', state.camera);
      if ($('#toggle-mic')) setToggle($('#toggle-mic'), state.mic);
      if ($('#toggle-camera')) setToggle($('#toggle-camera'), state.camera);
      $('#local-mic-indicator').textContent = state.mic ? '🎙' : '🔇';
      $('#local-video').classList.toggle('hidden', !state.camera);
      $('#local-placeholder').classList.toggle('hidden', state.camera);
      $('#local-placeholder-name').textContent = name;
      $('#local-avatar').textContent = initials(name);
      if (signaling) signaling.setState({ mic: state.mic, camera: state.camera, hand: state.hand, screen: state.screen });
    };
    const ensureLobbyMedia = async () => {
      if (lobbyStream) return lobbyStream;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera and microphone access is not available in this browser.');
      const mic = localStorage.getItem('meet-settings-mic');
      const camera = localStorage.getItem('meet-settings-camera');
      const audio = mic ? { deviceId: { exact: mic } } : true;
      const video = camera ? { deviceId: { exact: camera } } : true;
      const isMissingDevice = (error) => error.name === 'NotFoundError' || error.name === 'OverconstrainedError';
      let usedFallback = false;
      try {
        lobbyStream = await navigator.mediaDevices.getUserMedia({ audio, video });
      } catch (error) {
        if (!isMissingDevice(error)) throw error;
        usedFallback = true;
        if (mic) localStorage.removeItem('meet-settings-mic');
        if (camera) localStorage.removeItem('meet-settings-camera');
        try {
          lobbyStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        } catch (fallbackError) {
          if (!isMissingDevice(fallbackError)) throw fallbackError;
          const tracks = [];
          try {
            for (const kind of ['audio', 'video']) {
              try {
                const partialStream = await navigator.mediaDevices.getUserMedia({
                  audio: kind === 'audio',
                  video: kind === 'video'
                });
                tracks.push(...partialStream.getTracks());
              } catch (partialError) {
                if (!isMissingDevice(partialError)) throw partialError;
              }
            }
          } catch (partialError) {
            tracks.forEach((track) => track.stop());
            throw partialError;
          }
          lobbyStream = new MediaStream(tracks);
        }
      }
      const hasAudio = lobbyStream.getAudioTracks().some((track) => track.readyState === 'live');
      const hasVideo = lobbyStream.getVideoTracks().some((track) => track.readyState === 'live');
      if (!hasAudio) state.mic = false;
      if (!hasVideo) state.camera = false;
      if (!hasAudio && !hasVideo) {
        $('#lobby-status').textContent = 'No camera or microphone found. You can still join without audio or video.';
      } else if (!hasAudio) {
        $('#lobby-status').textContent = 'No microphone found. You can still join without audio.';
      } else if (!hasVideo) {
        $('#lobby-status').textContent = 'No camera found. You can still join with audio only.';
      } else if (usedFallback) {
        $('#lobby-status').textContent = 'A saved device was unavailable. Using available devices.';
      }
      lobbyVideo.srcObject = lobbyStream;
      $('#local-video').srcObject = lobbyStream;
      updateLocal();
      return lobbyStream;
    };
    const toggleMedia = (kind) => {
      const tracks = kind === 'mic' ? lobbyStream?.getAudioTracks() : lobbyStream?.getVideoTracks();
      if (!tracks?.some((track) => track.readyState === 'live')) {
        window.meetToast(kind === 'mic' ? 'No microphone is available.' : 'No camera is available.');
        return;
      }
      state[kind] = !state[kind];
      updateLocal();
    };
    if (validCode) ensureLobbyMedia().catch((error) => { $('#lobby-status').textContent = error.message; });
    micButton.addEventListener('click', () => toggleMedia('mic'));
    cameraButton.addEventListener('click', () => toggleMedia('camera'));
    const updateClock = () => {
      if (!meetingStartedAt) return;
      const seconds = Math.floor((Date.now() - meetingStartedAt) / 1000);
      const text = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
      $('#meeting-clock').textContent = text;
      $('#meeting-clock-bottom').textContent = text;
    };
    const buildTile = (person, stream, local = false) => {
      if (local) return $('#local-tile');
      const existing = document.getElementById('tile-' + person.id);
      if (existing) return existing;
      const tile = document.createElement('div');
      tile.className = 'video-tile';
      tile.id = 'tile-' + person.id;
      const video = document.createElement('video');
      video.autoplay = true; video.playsInline = true; video.srcObject = stream;
      const speakerId = localStorage.getItem('meet-settings-speaker');
      if (speakerId && video.setSinkId) video.setSinkId(speakerId).catch((error) => window.meetToast(error.message));
      const placeholder = document.createElement('div');
      placeholder.className = 'tile-placeholder hidden';
      const avatarEl = document.createElement('span'); avatarEl.className = 'avatar large'; avatarEl.textContent = initials(person.name);
      const placeholderName = document.createElement('p'); placeholderName.textContent = person.name;
      placeholder.append(avatarEl, placeholderName);
      const caption = document.createElement('div'); caption.className = 'tile-caption';
      const personLabel = document.createElement('span'); personLabel.textContent = person.name;
      const mic = document.createElement('span'); mic.className = 'remote-mic-indicator'; mic.textContent = person.mic ? '🎙' : '🔇';
      const hand = document.createElement('span'); hand.className = 'remote-hand-indicator' + (person.hand ? '' : ' hidden'); hand.textContent = '✋';
      caption.append(personLabel, mic, hand);
      const more = document.createElement('button'); more.className = 'tile-more'; more.setAttribute('aria-label', 'Video options'); more.textContent = '⋮';
      tile.append(video, placeholder, caption, more);
      $('#video-grid').append(tile);
      return tile;
    };
    const syncTiles = () => {
      participants.forEach((person) => {
        if (person.id === signaling?.participantId) return;
        const tile = document.getElementById('tile-' + person.id);
        if (!tile) return;
        const video = $('video', tile);
        const placeholder = $('.tile-placeholder', tile);
        const hasVideo = person.camera || person.screen;
        video.classList.toggle('hidden', !hasVideo);
        placeholder.classList.toggle('hidden', hasVideo);
        $('.remote-mic-indicator', tile).textContent = person.mic ? '🎙' : '🔇';
        $('.remote-hand-indicator', tile).classList.toggle('hidden', !person.hand);
        const nameEl = $('.tile-caption span', tile);
        if (nameEl) nameEl.textContent = person.name;
      });
    };
    const showDrawer = (title, content) => {
      drawerTitle.textContent = title;
      drawerContent.replaceChildren();
      drawerContent.append(content);
      drawer.classList.remove('hidden');
      if (title === 'In-call messages') {
        unread = 0;
        $('#unread-count').classList.add('hidden');
      }
    };
    const makeCopyButton = (text) => {
      const button = document.createElement('button');
      button.className = 'button button-secondary';
      button.textContent = 'Copy joining link';
      button.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(text); window.meetToast('Joining link copied.'); }
        catch (_) { window.meetToast(text); }
      });
      return button;
    };
    const openInfo = () => {
      const section = document.createElement('div'); section.className = 'meeting-info';
      const link = joinUrl(code);
      section.innerHTML = `<div class="drawer-section"><h3>Joining information</h3><p>Share this link with people you want in the meeting.</p></div><div class="drawer-section"><small>Meeting link</small><p>${escapeHtml(link)}</p><small>Meeting code</small><p><strong>${escapeHtml(code)}</strong></p><p>Enter this code on the Meet home page to join.</p></div>`;
      section.append(makeCopyButton(link));
      showDrawer('Meeting details', section);
    };
    const openPeople = () => {
      const wrap = document.createElement('div');
      const add = document.createElement('button'); add.className = 'button button-secondary full-width'; add.textContent = 'Add others (Copy link)'; add.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(joinUrl(code)); window.meetToast('Joining link copied.'); } catch (_) { window.meetToast(joinUrl(code)); }
      });
      const heading = document.createElement('h3'); heading.textContent = `In call (${participants.length})`;
      const search = document.createElement('input'); search.placeholder = 'Search for people'; search.setAttribute('aria-label', 'Search for people');
      const list = document.createElement('div');
      const render = () => {
        heading.textContent = `In call (${participants.length})`;
        list.replaceChildren();
        participants.filter((person) => person.name.toLowerCase().includes(search.value.toLowerCase())).forEach((person) => {
          const row = document.createElement('div'); row.className = 'participant-row';
          const avatarEl = document.createElement('span'); avatarEl.className = 'avatar'; avatarEl.textContent = initials(person.name);
          const personName = document.createElement('span'); personName.className = 'participant-name'; personName.textContent = person.name + (person.id === signaling?.participantId ? ' (You)' : '');
          const meta = document.createElement('span'); meta.className = 'participant-meta'; meta.textContent = `${person.mic ? '🎙' : '🔇'}${person.hand ? ' ✋' : ''}`;
          row.append(avatarEl, personName, meta); list.append(row);
        });
      };
      search.addEventListener('input', render);
      wrap.append(add, heading, search, list);
      showDrawer('People', wrap);
      render();
    };
    const openChat = () => {
      const wrap = document.createElement('div');
      const messages = document.createElement('div'); messages.className = 'chat-list'; messages.id = 'chat-list';
      if (!window.meetChatMessages?.length) {
        const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Messages will appear here. Send a message to everyone.';
        messages.append(empty);
      } else window.meetChatMessages.forEach((message) => appendChatMessage(messages, message));
      const quick = document.createElement('div'); quick.className = 'chat-quick';
      ['👍', '👏', '❤️', '🎉', '😂', '👋'].forEach((emoji) => {
        const button = document.createElement('button'); button.textContent = emoji; button.setAttribute('aria-label', `Send ${emoji}`);
        button.addEventListener('click', () => { input.value += emoji; input.focus(); });
        quick.append(button);
      });
      const form = document.createElement('form'); form.className = 'chat-compose';
      const input = document.createElement('input'); input.placeholder = 'Send a message'; input.maxLength = 1000; input.setAttribute('aria-label', 'Message');
      const send = document.createElement('button'); send.type = 'submit'; send.className = 'button button-primary'; send.textContent = 'Send';
      form.append(input, send);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const message = input.value.trim();
        if (!message) return;
        try {
          await signaling.sendEvent('chat', { message });
          const item = { name, message, mine: true, time: Date.now() };
          window.meetChatMessages.push(item);
          appendChatMessage(messages, item);
          messages.scrollTop = messages.scrollHeight;
          input.value = '';
        } catch (error) { window.meetToast(error.message); }
      });
      wrap.append(messages, quick, form);
      showDrawer('In-call messages', wrap);
      messages.scrollTop = messages.scrollHeight;
    };
    function appendChatMessage(list, item) {
      $('.empty-state', list)?.remove();
      const message = document.createElement('article'); message.className = 'chat-message' + (item.mine ? ' mine' : '');
      const header = document.createElement('header');
      const author = document.createElement('span'); author.textContent = item.name;
      const when = document.createElement('time'); when.textContent = new Date(item.time || Date.now()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      header.append(author, when);
      const text = document.createElement('div'); text.textContent = item.message;
      message.append(header, text); list.append(message);
    }
    const beep = () => {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        eventAudioContext ||= new AudioContextClass();
        const oscillator = eventAudioContext.createOscillator();
        const gain = eventAudioContext.createGain();
        oscillator.frequency.value = 880; gain.gain.value = 0.035;
        oscillator.connect(gain).connect(eventAudioContext.destination);
        oscillator.start(); oscillator.stop(eventAudioContext.currentTime + 0.08);
      } catch (_) { /* Notification sound is best-effort when browser audio is locked. */ }
    };
    const handleEvent = (event) => {
      if (event.type === 'chat') {
        const item = { name: event.name, message: event.data.message, mine: false, time: event.time * 1000 };
        (window.meetChatMessages ||= []).push(item);
        const list = $('#chat-list');
        if (list && !drawer.classList.contains('hidden')) { appendChatMessage(list, item); list.scrollTop = list.scrollHeight; }
        else { unread++; $('#unread-count').textContent = String(unread); $('#unread-count').classList.remove('hidden'); }
        beep();
      } else if (event.type === 'reaction') {
        const reaction = document.createElement('div'); reaction.className = 'reaction-float'; reaction.textContent = event.data.emoji;
        const sender = document.createElement('b'); sender.textContent = event.name; reaction.append(sender);
        $('#reaction-layer').append(reaction); setTimeout(() => reaction.remove(), 3100);
      } else if (event.type === 'caption' && captionsOn) {
        $('#caption-overlay').textContent = `${event.name}: ${event.data.text}`;
        $('#caption-overlay').classList.remove('hidden');
        clearTimeout(window.captionHideTimer);
        window.captionHideTimer = setTimeout(() => $('#caption-overlay').classList.add('hidden'), 5000);
      } else if (event.type === 'screen_share') {
        window.meetToast(`${event.name} ${event.data.active ? 'started presenting' : 'stopped presenting'}.`);
      }
    };
    const startCaptioning = () => {
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Recognition) {
        captionsOn = false;
        $('#toggle-captions').classList.remove('active');
        window.meetToast('Live captions are not supported in this browser.');
        return;
      }
      captionRecognition = new Recognition();
      captionRecognition.continuous = true;
      captionRecognition.interimResults = true;
      captionRecognition.onresult = (event) => {
        let text = '';
        for (let i = event.resultIndex; i < event.results.length; i++) text += event.results[i][0].transcript;
        text = text.trim();
        if (!text) return;
        $('#caption-overlay').textContent = `You: ${text}`;
        $('#caption-overlay').classList.remove('hidden');
        if (event.results[event.results.length - 1].isFinal) signaling.sendEvent('caption', { text }).catch((error) => window.meetToast(error.message));
      };
      captionRecognition.onerror = () => {};
      captionRecognition.onend = () => { if (captionsOn) { try { captionRecognition.start(); } catch (_) {} } };
      try { captionRecognition.start(); } catch (error) { window.meetToast('Could not start speech recognition.'); }
    };
    const startMeeting = async (presentNow = false) => {
      if (meetingStarted) return;
      if (!validCode) { window.meetToast('This meeting link is invalid.'); return; }
      name = (nameInput.value.trim() || 'Google User').slice(0, 40);
      localStorage.setItem('meet-display-name', name);
      $('#room-avatar').textContent = initials(name);
      $('#local-name-label').textContent = name + ' (You)';
      $('#lobby-status').textContent = '';
      try {
        const stream = await ensureLobbyMedia();
        signaling = new MeetSignaling(code);
        signaling.setState(state);
        const joined = await signaling.join(name, state);
        participants = joined.participants || [];
        webRTC = new MeetWebRTC(signaling, stream);
        webRTC.updateParticipants(participants);
        webRTC.addEventListener('remote-stream', (event) => {
          const person = participants.find((candidate) => candidate.id === event.detail.id) || { id: event.detail.id, name: event.detail.name, camera: true };
          const tile = buildTile(person, event.detail.stream);
          const video = $('video', tile);
          if (video.srcObject !== event.detail.stream) video.srcObject = event.detail.stream;
          syncTiles();
        });
        webRTC.addEventListener('remote-left', (event) => document.getElementById('tile-' + event.detail.id)?.remove());
        webRTC.addEventListener('active-speaker', (event) => {
          const tile = document.getElementById('tile-' + event.detail.id);
          if (tile) tile.classList.toggle('active-speaker', event.detail.active);
        });
        webRTC.addEventListener('screen-share', (event) => {
          state.screen = event.detail.active;
          signaling.setState({ screen: state.screen });
          $('#share-screen').classList.toggle('active', state.screen);
        });
        webRTC.addEventListener('error', (event) => window.meetToast(event.detail.message));
        signaling.addEventListener('participants', (event) => {
          participants = event.detail;
          syncTiles();
          if (drawerTitle.textContent === 'People') refreshPeopleList?.();
        });
        signaling.addEventListener('event', (event) => handleEvent(event.detail));
        signaling.addEventListener('error', (event) => {
          $('#network-status').textContent = '●';
          $('#network-status').title = event.detail.message;
        });
        meetingStarted = true;
        $('#lobby-view').classList.add('hidden');
        $('#conference-view').classList.remove('hidden');
        $('#local-video').srcObject = stream;
        updateLocal();
        meetingStartedAt = Date.now();
        updateClock();
        clockTimer = setInterval(updateClock, 1000);
        if (presentNow) {
          try { await webRTC.startScreenShare(); }
          catch (error) { window.meetToast('Screen sharing did not start: ' + error.message); }
        }
      } catch (error) {
        $('#lobby-status').textContent = error.message || 'Could not join this meeting.';
        window.meetToast(error.message || 'Could not join this meeting.');
        if (signaling?.participantId && !meetingStarted) await signaling.leave().catch(() => {});
      }
    };
    $('#join-meeting').addEventListener('click', () => startMeeting(false));
    $('#present-now').addEventListener('click', () => startMeeting(true));
    $('#toggle-mic').addEventListener('click', () => toggleMedia('mic'));
    $('#toggle-camera').addEventListener('click', () => toggleMedia('camera'));
    $('#toggle-captions').addEventListener('click', () => {
      captionsOn = !captionsOn;
      $('#toggle-captions').classList.toggle('active', captionsOn);
      if (captionsOn) startCaptioning();
      else { captionRecognition?.stop(); $('#caption-overlay').classList.add('hidden'); }
    });
    $('#reaction-button').addEventListener('click', () => $('#reaction-picker').classList.toggle('hidden'));
    $$('#reaction-picker [data-reaction]').forEach((button) => button.addEventListener('click', async () => {
      $('#reaction-picker').classList.add('hidden');
      try { await signaling?.sendEvent('reaction', { emoji: button.dataset.reaction }); }
      catch (error) { window.meetToast(error.message); }
      const reaction = document.createElement('div'); reaction.className = 'reaction-float'; reaction.textContent = button.dataset.reaction;
      const sender = document.createElement('b'); sender.textContent = name; reaction.append(sender); $('#reaction-layer').append(reaction);
      setTimeout(() => reaction.remove(), 3100);
    }));
    $('#share-screen').addEventListener('click', async () => {
      try {
        if (webRTC?.displayStream) await webRTC.stopScreenShare();
        else await webRTC?.startScreenShare();
      } catch (error) { window.meetToast(error.message); }
    });
    $('#raise-hand').addEventListener('click', async () => {
      state.hand = !state.hand;
      $('#raise-hand').classList.toggle('active', state.hand);
      $('#local-hand-indicator').classList.toggle('hidden', !state.hand);
      signaling?.setState({ hand: state.hand });
      try { await signaling?.sendEvent('hand', { active: state.hand }); } catch (error) { window.meetToast(error.message); }
    });
    $('#record-meeting').addEventListener('click', () => {
      if (recording && recording.state !== 'inactive') { recording.stop(); return; }
      if (!window.MediaRecorder) { window.meetToast('Recording is not supported in this browser.'); return; }
      const videoSource = webRTC?.displayStream || lobbyStream;
      const tracks = [...(videoSource?.getVideoTracks() || []), ...(lobbyStream?.getAudioTracks() || [])];
      if (!tracks.length) { window.meetToast('There is no active media stream to record.'); return; }
      try {
        recordingChunks = [];
        const stream = new MediaStream(tracks);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm';
        recording = new MediaRecorder(stream, { mimeType });
        recording.ondataavailable = (event) => { if (event.data.size) recordingChunks.push(event.data); };
        recording.onstop = () => {
          const blob = new Blob(recordingChunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a'); link.href = url; link.download = `meet-${code}-${Date.now()}.webm`; link.click();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          $('#record-meeting').classList.remove('off');
          $('#record-meeting').textContent = '●';
          $('#record-meeting').title = 'Record meeting';
        };
        recording.start(1000);
        $('#record-meeting').classList.add('off');
        $('#record-meeting').textContent = 'REC';
        $('#record-meeting').title = 'Stop recording';
      } catch (error) { window.meetToast('Could not start recording: ' + error.message); }
    });
    $('#open-meeting-info').addEventListener('click', openInfo);
    $('#open-people').addEventListener('click', openPeople);
    $('#open-chat').addEventListener('click', openChat);
    $('[data-close-drawer]').addEventListener('click', () => drawer.classList.add('hidden'));
    $('#leave-meeting').addEventListener('click', leaveMeeting);
    $('#room-brand').addEventListener('click', (event) => {
      if (!meetingStarted) return;
      event.preventDefault();
      leaveMeeting();
    });
    async function leaveMeeting() {
      if (!meetingStarted) return;
      meetingStarted = false;
      clearInterval(clockTimer);
      captionRecognition?.stop();
      captionsOn = false;
      if (recording?.state === 'recording') recording.stop();
      try { await webRTC?.close(); } catch (_) {}
      try { await signaling?.leave(); } catch (error) { window.meetToast(error.message); }
      if (lobbyStream) lobbyStream.getTracks().forEach((track) => track.stop());
      lobbyStream = null;
      state.screen = false;
      $('#lobby-video').srcObject = null;
      $('#local-video').srcObject = null;
      drawer.classList.add('hidden');
      $('#conference-view').classList.add('hidden');
      $('#left-meeting').classList.remove('hidden');
      let remaining = 60;
      $('#return-countdown').textContent = String(remaining);
      clearInterval(returnTimer);
      returnTimer = setInterval(() => {
        remaining--;
        $('#return-countdown').textContent = String(Math.max(0, remaining));
        if (remaining <= 0) location.href = 'index.php';
      }, 1000);
    }
    $('#rejoin-meeting').addEventListener('click', async () => {
      clearInterval(returnTimer);
      $('#left-meeting').classList.add('hidden');
      $('#lobby-view').classList.remove('hidden');
      state.mic = true; state.camera = true; state.hand = false;
      try { await ensureLobbyMedia(); } catch (error) { $('#lobby-status').textContent = error.message; }
      updateLocal();
      await startMeeting(false);
    });
    $$('#rating-stars button').forEach((button, index, buttons) => button.addEventListener('click', () => {
      buttons.forEach((star, starIndex) => star.classList.toggle('selected', starIndex <= index));
      $('#rating-thanks').classList.remove('hidden');
    }));
    document.addEventListener('click', (event) => {
      const more = event.target.closest('.tile-more');
      if (!more) return;
      const tile = more.closest('.video-tile');
      const existing = $('.tile-options', tile);
      if (existing) { existing.remove(); return; }
      const menu = document.createElement('div'); menu.className = 'tile-options dropdown';
      const pin = document.createElement('button'); pin.textContent = tile.classList.contains('pinned') ? 'Unpin' : 'Pin';
      pin.addEventListener('click', () => { tile.classList.toggle('pinned'); menu.remove(); });
      const full = document.createElement('button'); full.textContent = 'Full screen';
      full.addEventListener('click', () => { tile.requestFullscreen?.().catch((error) => window.meetToast(error.message)); menu.remove(); });
      const pip = document.createElement('button'); pip.textContent = 'Picture-in-picture';
      pip.addEventListener('click', async () => {
        try { const video = $('video', tile); if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await video.requestPictureInPicture(); }
        catch (error) { window.meetToast(error.message || 'Picture-in-picture is unavailable.'); }
        menu.remove();
      });
      menu.append(pin, full, pip); tile.append(menu);
    });
    $('#local-video').addEventListener('dblclick', async () => {
      try { if (document.pictureInPictureElement) await document.exitPictureInPicture(); else await $('#local-video').requestPictureInPicture(); }
      catch (error) { window.meetToast(error.message); }
    });
    document.addEventListener('keydown', (event) => {
      if (event.ctrlKey && event.key.toLowerCase() === 'd') { event.preventDefault(); $('#toggle-mic').click(); }
      if (event.ctrlKey && event.key.toLowerCase() === 'e') { event.preventDefault(); $('#toggle-camera').click(); }
      if (!event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'c' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) $('#toggle-captions').click();
      if (event.key === 'Escape') { drawer.classList.add('hidden'); $('#reaction-picker').classList.add('hidden'); }
    });
    window.addEventListener('meet:devicechange', async (event) => {
      if (!meetingStarted || !webRTC) return;
      if (event.detail.kind === 'mic' || event.detail.kind === 'camera') {
        try { await webRTC.switchDevice(event.detail.kind, event.detail.deviceId); }
        catch (error) { window.meetToast('Could not switch device: ' + error.message); }
      }
      if (event.detail.kind === 'speaker') {
        document.querySelectorAll('.video-tile video').forEach((video) => {
          if (video.setSinkId) video.setSinkId(event.detail.deviceId).catch((error) => window.meetToast(error.message));
        });
        window.addEventListener('pagehide', () => {
          if (!signaling?.participantId) return;
          const body = JSON.stringify({ action: 'leave', code, participantId: signaling.participantId });
          navigator.sendBeacon('api/signal.php', new Blob([body], { type: 'application/json' }));
          webRTC?.close();
          lobbyStream?.getTracks().forEach((track) => track.stop());
        });
      }
    });
    window.meetUpdateLocalMedia = (stream) => {
      $('#local-video').srcObject = stream;
      if (lobbyVideo) lobbyVideo.srcObject = stream;
      updateLocal();
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') signaling?.poll(); });
    if (!validCode) {
      $('#lobby-status').textContent = 'This meeting link does not contain a valid meeting code.';
      $('#join-meeting').disabled = true;
      $('#present-now').disabled = true;
    } else {
      roomRequest({ action: 'validate', code }).catch((error) => {
        $('#lobby-status').textContent = error.message;
        $('#join-meeting').disabled = true;
        $('#present-now').disabled = true;
      });
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    if (document.body.dataset.page === 'home') initHome();
    if (document.body.dataset.page === 'room') initRoom();
  });
})();
