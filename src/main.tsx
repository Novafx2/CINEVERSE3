import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { attemptOneShotChunkReload } from './utils/lazyWithRetry';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    if (attemptOneShotChunkReload()) {
      event.preventDefault();
    }
  });
}

const rootEl = document.getElementById('root');

if (rootEl) {
  try {
    createRoot(rootEl).render(<App />);
  } catch (err) {
    console.error('[CINEVERSE] Failed to mount application:', err);
    const msg = err instanceof Error ? err.message : String(err);
    rootEl.innerHTML =
      '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#070406;color:#fff;font-family:Inter,system-ui,sans-serif;text-align:center;">' +
      '<div style="max-width:420px;padding:24px;border-radius:16px;border:1px solid rgba(255,255,255,0.14);background:#12101A;">' +
      '<img src="/assets/brand/cineverse-logo-dark.png" alt="CINEVERSE" style="height:34px;width:auto;margin:0 auto 14px;display:block;object-fit:contain;" />' +
      '<h1 style="margin:0 0 8px;font-size:18px;font-weight:700;">Unable to start CINEVERSE</h1>' +
      '<p style="margin:0 0 16px;font-size:13px;color:rgba(255,255,255,0.72);">' +
      msg.replace(/[<>&"]/g, '') +
      '</p>' +
      '<button onclick="window.location.reload()" style="padding:10px 18px;border:none;border-radius:10px;background:#8B5CF6;color:#fff;font-weight:700;font-size:12px;cursor:pointer;">Reload Page</button>' +
      '</div></div>';
  }
}
