import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

const NETLIFY_SELECTOR = [
  'iframe[src*="netlify"]',
  'iframe[id*="netlify" i]',
  'iframe[class*="netlify" i]',
  'iframe[title*="netlify" i]',
  '#netlify-drawer',
  '.netlify-drawer',
  '[id*="netlify-drawer" i]',
  '[class*="netlify-drawer" i]',
  '[data-netlify-drawer]',
  '#netlify-identity-widget',
  '.netlify-badge',
  '[id*="netlify-badge" i]',
  '[class*="netlify-badge" i]',
  'netlify-drawer',
  'netlify-widget',
  'a[href*="netlify.com/powered-by"]',
  'a[href*="app.netlify.com"][aria-label*="netlify" i]',
].join(',');

function hideNetlifyChrome() {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('root');

  const checkAndRemove = (el: Element) => {
    if (root && (el === root || root.contains(el))) return;
    if (el.matches(NETLIFY_SELECTOR)) {
      if (el instanceof HTMLElement) {
        el.style.setProperty('display', 'none', 'important');
        el.style.setProperty('visibility', 'hidden', 'important');
        el.style.setProperty('pointer-events', 'none', 'important');
      }
      el.remove();
      return;
    }
    if (el.parentElement === document.body) {
      const label = `${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''} ${el.textContent || ''}`.toLowerCase();
      if (label.includes('powered by netlify') || label.includes('netlify drawer')) {
        el.remove();
        return;
      }
    }
    el.querySelectorAll(NETLIFY_SELECTOR).forEach((child) => {
      if (root && root.contains(child)) return;
      child.remove();
    });
  };

  document.querySelectorAll(NETLIFY_SELECTOR).forEach(checkAndRemove);
  document.querySelectorAll('body > div, body > a, body > aside, body > iframe').forEach(checkAndRemove);

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      mutation.addedNodes.forEach((node) => {
        if (node instanceof Element) checkAndRemove(node);
      });
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

hideNetlifyChrome();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

