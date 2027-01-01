const contentEl = document.getElementById('content');
const btnStory = document.getElementById('btn-story');
const btnProfile = document.getElementById('btn-profile');
const urlInput = document.getElementById('frame-url');
const statusEl = document.getElementById('status');

let extracted = null;

function setStatus(msg, cls = '') {
  statusEl.textContent = msg;
  statusEl.className = `status ${cls}`;
}

function formatStars(rating) {
  if (!rating) return '';
  const full = Math.floor(rating);
  const half = rating - full >= 0.5 ? '½' : '';
  return '★'.repeat(full) + half + ` (${rating.toFixed(1)})`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function init() {
  try {
    const saved = await chrome.storage.sync.get(['frameBaseUrl']);
    if (saved.frameBaseUrl) {
      urlInput.value = saved.frameBaseUrl;
    }
  } catch {
    // ignore
  }

  urlInput.addEventListener('change', () => {
    const val = urlInput.value.trim().replace(/\/+$/, '') || 'http://localhost:4000';
    urlInput.value = val;
    chrome.storage.sync.set({ frameBaseUrl: val });
  });

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !tab.url.startsWith('https://letterboxd.com/')) {
    contentEl.innerHTML = `
      <div class="title">Open a Letterboxd Page</div>
      <div class="sub" style="margin-top:6px; line-height:1.5;">
        Visit your Letterboxd profile, any film page, or one of your reviews, then click this extension to send your exact profile photo, custom poster, backdrop &amp; review to FRAME.
      </div>
    `;
    return;
  }

  chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_LETTERBOXD_DATA' }, (resp) => {
    if (chrome.runtime.lastError || !resp?.ok) {
      contentEl.innerHTML = `
        <div class="title">Refresh Letterboxd Tab</div>
        <div class="sub" style="margin-top:6px; line-height:1.5;">
          Reload this Letterboxd tab once after installing the extension so FRAME can read your profile &amp; film details.
        </div>
      `;
      return;
    }

    extracted = resp.data;
    const initial = (extracted.displayName || extracted.username || 'F')[0].toUpperCase();

    let html = `
      <div class="profile-row">
        ${
          extracted.avatarUrl
            ? `<img class="avatar" src="${escapeHtml(extracted.avatarUrl)}" alt="Avatar" />`
            : `<div class="avatar">${escapeHtml(initial)}</div>`
        }
        <div style="min-width:0">
          <div class="title">${escapeHtml(extracted.displayName || extracted.username || 'Letterboxd Account')}</div>
          <div class="sub">${extracted.username ? '@' + escapeHtml(extracted.username) : 'Detected on Letterboxd'}${
            extracted.avatarUrl ? ' • Avatar Ready ✓' : ''
          }</div>
        </div>
      </div>
    `;

    if (extracted.movieTitle) {
      html += `
        <div class="film-row">
          ${
            extracted.posterUrl
              ? `<img class="poster" src="${escapeHtml(extracted.posterUrl)}" alt="Poster" />`
              : `<div class="poster"></div>`
          }
          <div style="min-width:0; flex:1">
            <div class="title">${escapeHtml(extracted.movieTitle)}</div>
            <div class="sub">${escapeHtml(extracted.movieYear || '')}${
              extracted.backdropUrl ? ' • Backdrop ✓' : ''
            }</div>
            ${extracted.rating ? `<div class="stars">${formatStars(extracted.rating)}</div>` : ''}
            ${extracted.reviewText ? `<div class="review">${escapeHtml(extracted.reviewText)}</div>` : ''}
          </div>
        </div>
      `;
      btnStory.disabled = false;
    }

    if (extracted.username || extracted.avatarUrl) {
      btnProfile.disabled = false;
    }

    contentEl.innerHTML = html;
  });
}

function send(mode) {
  if (!extracted) return;
  const baseUrl = urlInput.value.trim().replace(/\/+$/, '') || 'http://localhost:4000';
  chrome.storage.sync.set({ frameBaseUrl: baseUrl });
  setStatus('Sending to FRAME...');
  btnStory.disabled = true;
  btnProfile.disabled = true;

  chrome.runtime.sendMessage(
    {
      type: 'SEND_TO_FRAME',
      baseUrl,
      payload: { ...extracted, mode },
    },
    (resp) => {
      btnStory.disabled = !extracted.movieTitle;
      btnProfile.disabled = !(extracted.username || extracted.avatarUrl);
      if (resp?.ok) {
        setStatus('Opened in FRAME ✓', 'ok');
        setTimeout(() => window.close(), 600);
      } else {
        setStatus(resp?.error || 'Could not reach FRAME server.', 'err');
      }
    }
  );
}

btnStory.addEventListener('click', () => send('story'));
btnProfile.addEventListener('click', () => send('profile'));

init();
