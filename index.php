<?php
declare(strict_types=1);
?><!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f8fafd">
  <title>Meet — Video calls and meetings</title>
  <link rel="stylesheet" href="assets/css/style.css">
</head>
<body class="home-page" data-page="home">
  <header class="topbar home-topbar">
    <a class="brand" href="index.php" aria-label="Meet home"><span class="brand-mark">▰</span><span>Meet</span></a>
    <div class="topbar-right">
      <time id="current-time"></time>
      <button class="icon-button" id="help-button" aria-label="Help" title="Help">?</button>
      <button class="icon-button" data-open-settings aria-label="Settings" title="Settings">⚙</button>
      <button class="avatar-button" id="profile-button" aria-label="Profile">G</button>
    </div>
    <div class="dropdown hidden" id="profile-menu">
      <div class="profile-heading"><span class="avatar large" id="profile-avatar">G</span><div><strong id="profile-name-display">Google User</strong><small>Local profile</small></div></div>
      <label class="field-label" for="display-name">Display name</label>
      <input id="display-name" maxlength="40" autocomplete="name" value="Google User">
      <button class="button button-primary full-width" id="save-name">Save name</button>
    </div>
    <div class="dropdown hidden" id="help-menu">
      <button data-help="shortcuts">Keyboard shortcuts</button>
      <button data-help="feedback">Report feedback</button>
    </div>
  </header>

  <main class="home-layout">
    <section class="home-hero">
      <div class="hero-copy">
        <h1>Video calls and meetings<br>for everyone</h1>
        <p>Connect, collaborate, and celebrate from anywhere with Meet.</p>
        <div class="meeting-entry">
          <div class="new-meeting-wrap">
            <button class="button button-primary new-meeting-button" id="new-meeting-button"><span class="plus">＋</span> New meeting</button>
            <div class="dropdown hidden" id="new-meeting-menu">
              <button id="create-later">Create a meeting for later</button>
              <button id="start-instant">Start an instant meeting</button>
            </div>
          </div>
          <form id="join-form" class="join-form">
            <label class="meeting-code-field"><span aria-hidden="true">▣</span><input id="meeting-code-input" maxlength="500" placeholder="Enter a code or link" aria-label="Meeting code or link"></label>
            <button class="button button-text" type="submit">Join</button>
          </form>
        </div>
        <p class="fine-print"><a href="#" id="learn-more">Learn more</a> about Meet</p>
      </div>
      <div class="hero-art" aria-hidden="true">
        <div class="hero-orbit"></div><div class="hero-window">
          <div class="hero-person person-one"><span>👩🏽‍💻</span></div>
          <div class="hero-person person-two"><span>👨🏻‍💼</span></div>
          <div class="hero-person person-three"><span>👩🏼‍🎨</span></div>
          <div class="hero-controls"><i></i><i></i><i></i><i></i><b>●</b></div>
        </div>
        <div class="hero-bubble bubble-one">●</div><div class="hero-bubble bubble-two">✦</div>
      </div>
    </section>

    <section class="carousel" id="home-carousel" aria-label="Meet features">
      <button class="carousel-arrow" id="carousel-prev" aria-label="Previous slide">‹</button>
      <div class="carousel-content"><div class="carousel-icon" id="carousel-icon">✦</div><div><h2 id="carousel-title">Meet from anywhere</h2><p id="carousel-copy">Bring everyone together with easy-to-join video calls.</p></div></div>
      <div class="carousel-controls"><button id="carousel-next" class="carousel-arrow" aria-label="Next slide">›</button><div id="carousel-dots" class="carousel-dots"></div></div>
    </section>
  </main>
  <footer class="home-footer"><span>Meet-style video conferencing</span><span>Secure connections. Simple meetings.</span></footer>

  <div class="modal-backdrop hidden" id="link-modal" role="dialog" aria-modal="true" aria-labelledby="link-modal-title">
    <div class="modal-card compact-modal"><button class="modal-close" data-close-modal aria-label="Close">×</button><div class="modal-symbol">✓</div><h2 id="link-modal-title">Your meeting is ready</h2><p>Share this link with people you want in the meeting.</p><div class="copy-field"><input id="created-link" readonly aria-label="Meeting link"><button class="button button-primary" id="copy-created-link">Copy</button></div><p class="status-text" id="link-status" aria-live="polite"></p></div>
  </div>
  <div class="modal-backdrop hidden" id="shortcuts-modal" role="dialog" aria-modal="true">
    <div class="modal-card"><button class="modal-close" data-close-modal aria-label="Close">×</button><h2>Keyboard shortcuts</h2><p>During a meeting, use these shortcuts:</p><div class="shortcut-row"><span>Turn microphone on or off</span><kbd>Ctrl</kbd> + <kbd>D</kbd></div><div class="shortcut-row"><span>Turn camera on or off</span><kbd>Ctrl</kbd> + <kbd>E</kbd></div><div class="shortcut-row"><span>Toggle captions</span><kbd>C</kbd></div></div>
  </div>
  <div class="modal-backdrop hidden" id="feedback-modal" role="dialog" aria-modal="true"><div class="modal-card"><button class="modal-close" data-close-modal aria-label="Close">×</button><h2>Report feedback</h2><p>Tell us what you think about this meeting app.</p><textarea id="feedback-text" rows="4" placeholder="Describe your feedback"></textarea><button class="button button-primary" data-close-modal>Done</button></div></div>

  <div class="modal-backdrop hidden" id="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <div class="modal-card settings-card"><button class="modal-close" data-close-settings aria-label="Close">×</button><h2 id="settings-title">Settings</h2><div class="settings-tabs"><button data-settings-tab="audio" class="active">Audio</button><button data-settings-tab="video">Video</button><button data-settings-tab="general">General</button></div>
      <section data-settings-panel="audio"><label class="field-label" for="settings-mic">Microphone</label><select id="settings-mic"></select><div class="meter"><span id="mic-meter"></span></div><label class="field-label" for="settings-speaker">Speakers</label><select id="settings-speaker"></select><button class="button button-secondary" id="test-speaker">Test speaker</button></section>
      <section data-settings-panel="video" class="hidden"><label class="field-label" for="settings-camera">Camera</label><select id="settings-camera"></select><video id="settings-preview" autoplay muted playsinline></video></section>
      <section data-settings-panel="general" class="hidden"><h3>Keyboard shortcuts</h3><div class="shortcut-row"><span>Microphone</span><kbd>Ctrl + D</kbd></div><div class="shortcut-row"><span>Camera</span><kbd>Ctrl + E</kbd></div><div class="shortcut-row"><span>Captions</span><kbd>C</kbd></div></section>
      <div class="modal-actions"><button class="button button-secondary" data-close-settings>Close</button></div>
    </div>
  </div>
  <div class="toast hidden" id="app-toast" role="status" aria-live="polite"></div>
  <script src="assets/js/settings.js" defer></script><script src="assets/js/signaling.js" defer></script><script src="assets/js/webrtc.js" defer></script><script src="assets/js/app.js" defer></script>
</body>
</html>
