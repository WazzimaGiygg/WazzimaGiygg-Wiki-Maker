import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { evaluateChatbotClientContext } from './lib/chatbotBlocker';
import { evaluateWaybackClientContext } from './lib/waybackGuard';
import 'katex/dist/katex.min.css';
import './index.css';

const prebootWaybackCheck = evaluateWaybackClientContext();
const prebootChatbotCheck = evaluateChatbotClientContext();

createRoot(document.getElementById('root')!).render(<App />);

if (!prebootWaybackCheck.blocked && !prebootChatbotCheck.blocked && 'serviceWorker' in navigator) {
  const isSecureLocalOrHttps =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if (isSecureLocalOrHttps) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((registration) => {
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                newWorker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch((err) => {
          console.warn('Service Worker registration failed:', err);
        });
    });
  }
}
