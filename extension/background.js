const DEFAULT_FRAME_URL = 'http://localhost:4000';

async function getFrameBaseUrl() {
  try {
    const stored = await chrome.storage.sync.get(['frameBaseUrl']);
    return (stored.frameBaseUrl || DEFAULT_FRAME_URL).replace(/\/+$/, '');
  } catch {
    return DEFAULT_FRAME_URL;
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'SEND_TO_FRAME') {
    (async () => {
      try {
        const baseUrl = (msg.baseUrl || (await getFrameBaseUrl())).replace(/\/+$/, '');
        const res = await fetch(`${baseUrl}/api/letterboxd/extension-handoff`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msg.payload),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || `FRAME server returned HTTP ${res.status}`);
        }

        const targetUrl = `${baseUrl}${data.redirectPath || '/editor'}`;
        if (msg.openTab !== false) {
          await chrome.tabs.create({ url: targetUrl });
        }

        sendResponse({ ok: true, targetUrl, data });
      } catch (err) {
        sendResponse({
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : 'Could not connect to FRAME server. Make sure FRAME is running.',
        });
      }
    })();
    return true; // keep message channel open for async response
  }
});
