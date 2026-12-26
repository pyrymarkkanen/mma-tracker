import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initTheme } from './utils/theme';
import './index.css';

initTheme();

// Prevent pinch-zoom on iOS Safari without blocking single-finger compositor scrolling
if (typeof document !== 'undefined') {
  const fontsLink = document.getElementById('reflexion-fonts') as HTMLLinkElement | null;
  if (fontsLink) {
    let fallbackTid: number | null = null;
    const activateFonts = () => {
      if (fallbackTid !== null) {
        window.clearTimeout(fallbackTid);
        fallbackTid = null;
      }
      fontsLink.media = 'all';
    };
    if (fontsLink.sheet) {
      activateFonts();
    } else {
      fontsLink.addEventListener('load', activateFonts, { once: true });
      fallbackTid = window.setTimeout(activateFonts, 3000);
    }
  }

  const preventGesture = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });

  let multiTouchGuardActive = false;
  const preventMultiTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 1) e.preventDefault();
  };
  const detachMultiTouchGuard = (e: TouchEvent) => {
    if (multiTouchGuardActive && e.touches.length <= 1) {
      multiTouchGuardActive = false;
      document.removeEventListener('touchmove', preventMultiTouchMove);
    }
  };
  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length > 1 && !multiTouchGuardActive) {
        multiTouchGuardActive = true;
        document.addEventListener('touchmove', preventMultiTouchMove, { passive: false });
      }
    },
    { passive: true }
  );
  document.addEventListener('touchend', detachMultiTouchGuard, { passive: true });
  document.addEventListener('touchcancel', detachMultiTouchGuard, { passive: true });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
