/**
 * Bloquea el zoom por gestos (pellizco, doble toque y gestos de iOS)
 * únicamente cuando la interfaz está en layout móvil.
 *
 * El breakpoint coincide con el de `Layout.tsx` (drawer por debajo de
 * 1024px). En escritorio este módulo no interviene: el zoom de navegador
 * con Ctrl + rueda/teclado sigue funcionando igual.
 *
 * Se implementa con JS externo (no script inline) porque la CSP de
 * producción usa `script-src 'self'`.
 */

const MOBILE_QUERY = '(max-width: 1023px)';
const DESKTOP_VIEWPORT = 'width=device-width, initial-scale=1.0';
const MOBILE_VIEWPORT =
  'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';

function isMobileLayout(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia(MOBILE_QUERY).matches;
}

function applyViewportMeta(): void {
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta) return;
  const next = isMobileLayout() ? MOBILE_VIEWPORT : DESKTOP_VIEWPORT;
  if (meta.getAttribute('content') !== next) meta.setAttribute('content', next);
}

let lastTouchEndAt = 0;

export function initMobileZoomLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  applyViewportMeta();
  window.matchMedia?.(MOBILE_QUERY).addEventListener?.('change', applyViewportMeta);

  // iOS Safari/WKWebView: eventos de gesto para pellizco.
  const blockGesture = (event: Event): void => {
    if (isMobileLayout()) event.preventDefault();
  };
  document.addEventListener('gesturestart', blockGesture);
  document.addEventListener('gesturechange', blockGesture);
  document.addEventListener('gestureend', blockGesture);

  // Navegadores Blink/WebKit: pellizco con dos dedos. Se permite el scroll
  // de un dedo; solo se frena el movimiento multitáctil.
  document.addEventListener('touchmove', (event: TouchEvent) => {
    if (isMobileLayout() && event.touches.length > 1) event.preventDefault();
  }, { passive: false });

  // Doble toque rápido: los navegadores móviles lo usan para hacer zoom.
  document.addEventListener('touchend', (event: TouchEvent) => {
    if (!isMobileLayout()) return;
    const now = Date.now();
    if (now - lastTouchEndAt <= 300) event.preventDefault();
    lastTouchEndAt = now;
  }, { passive: false });
}
