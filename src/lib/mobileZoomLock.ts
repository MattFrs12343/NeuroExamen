/**
 * Bloquea el zoom por gestos (pellizco y doble toque) únicamente cuando la
 * interfaz está en layout móvil.
 *
 * El breakpoint coincide con el de `Layout.tsx` (drawer por debajo de
 * 1024px). En escritorio este módulo no interviene: el zoom de navegador
 * con Ctrl + rueda/teclado sigue funcionando igual.
 *
 * Capas de bloqueo:
 *  - Meta viewport `user-scalable=no` (Chrome/Android).
 *  - Eventos `gesturestart/change/end` en fase captura (Safari/iOS).
 *  - CSS `touch-action: pan-x pan-y` (ver App.css), que además desactiva el
 *    doble toque-zoom en navegadores modernos.
 *  - Un preventDefault de doble toque solo cuando los dos toques caen en la
 *    misma zona y en menos de 300ms, como respaldo para iOS.
 *
 * No se bloquea `touchmove`: un listener global no-pasivo que cancele
 * movimientos multitáctiles frenaba el scroll inercial y los desplazamientos
 * con un segundo dedo accidental, generando saltos bruscos en listas y
 * formularios. El scroll de un dedo debe permanecer siempre nativo.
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

interface TapPoint {
  at: number;
  x: number;
  y: number;
}

let lastTap: TapPoint = { at: 0, x: 0, y: 0 };

export function initMobileZoomLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  applyViewportMeta();
  window.matchMedia?.(MOBILE_QUERY).addEventListener?.('change', applyViewportMeta);

  // iOS Safari/WKWebView: eventos de gesto para pellizco. En fase captura
  // para que ningún handler hijo pueda detener la propagación antes.
  const blockGesture = (event: Event): void => {
    if (isMobileLayout()) event.preventDefault();
  };
  document.addEventListener('gesturestart', blockGesture, true);
  document.addEventListener('gesturechange', blockGesture, true);
  document.addEventListener('gestureend', blockGesture, true);

  // Respaldo de doble toque-zoom para iOS: solo se cancela un doble toque
  // real (mismo punto aproximado y muy rápido). Los toques rápidos sobre
  // botones distintos y los toques para frenar una inercia no se afectan.
  document.addEventListener('touchend', (event: TouchEvent) => {
    if (!isMobileLayout()) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const now = Date.now();
    const distance = Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y);
    if (now - lastTap.at <= 300 && distance < 30) {
      event.preventDefault();
    }
    lastTap = { at: now, x: touch.clientX, y: touch.clientY };
  }, { passive: false });
}
