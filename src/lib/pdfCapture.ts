import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;

export type SignaturePanel = { x: number; y: number; width: number };

export interface CapturedPdf {
  blob: Blob;
  // Alto real (mm) del contenido capturado en cada página — incluye la zona
  // de 25mm reservada por CSS (ver capturing-* en index.css). El servidor
  // usa esto para dibujar el pie de firma justo debajo del contenido real,
  // en vez de a una distancia fija del borde de una A4 completa (ver
  // signUploadedPdf() en server-php/lib/signing.php).
  pageHeightsMm: number[];
  signaturePanels: (SignaturePanel | null)[];
}

// Some captures of the prescription contain a thin neutral-gray frame along
// the content bounds. Match each edge independently because a stroke can
// be partly hidden by the logo or a form box.
function removePrescriptionFrame(canvas: HTMLCanvasElement, page: HTMLElement) {
  const content = page.querySelector('.print-receta-content');
  const context = canvas.getContext('2d');
  if (!content || !context) return;

  const pageRect = page.getBoundingClientRect();
  const bounds = content.getBoundingClientRect();
  const scale = canvas.width / pageRect.width;
  const left = Math.round((bounds.left - pageRect.left) * scale);
  const right = Math.round((bounds.right - pageRect.left) * scale);
  const top = Math.round((bounds.top - pageRect.top) * scale);
  const bottom = Math.min(canvas.height - 1, Math.round((bounds.bottom - pageRect.top) * scale));
  const inset = 6;
  if (left < inset || right + inset >= canvas.width || top < inset || bottom <= top) return;

  const frame = context.getImageData(left - inset, top - inset, right - left + 2 * inset + 1,
    Math.min(canvas.height - top + inset, bottom - top + 2 * inset + 1));
  const isGray = (offset: number, minimumShade: number) => {
    const { data } = frame;
    return data[offset] >= minimumShade && data[offset] <= 242
      && Math.abs(data[offset] - data[offset + 1]) <= 2
      && Math.abs(data[offset] - data[offset + 2]) <= 2;
  };
  const matchingLines = (position: number, vertical: boolean, minimum: number) => {
    const lines: number[][] = [];
    const length = vertical ? bottom - top : right - left;
    const limit = vertical ? frame.width : frame.height;
    // The top stroke in the signed PDF is darker than either side.
    const minimumShade = vertical ? 195 : 145;
    for (let line = Math.max(0, position - inset); line < Math.min(limit, position + inset + 1); line++) {
      const matches: number[] = [];
      let consecutive = 0;
      let longestRun = 0;
      for (let along = inset; along < inset + length; along++) {
        const offset = 4 * (vertical ? along * frame.width + line : line * frame.width + along);
        if (isGray(offset, minimumShade)) {
          matches.push(offset);
          consecutive++;
          longestRun = Math.max(longestRun, consecutive);
        } else {
          consecutive = 0;
        }
      }
      // The form boxes and QR can cover portions of a vertical frame edge.
      const hasLongVerticalRun = vertical && longestRun >= length * 0.10;
      if (hasLongVerticalRun || matches.length >= length * minimum) lines.push(matches);
    }
    return lines;
  };

  const upper = matchingLines(inset, false, 0.65);
  const sides = [matchingLines(inset, true, 0.35), matchingLines(right - left + inset, true, 0.35)];
  const lower = matchingLines(bottom - top + inset, false, 0.65);
  const lines = [...upper, ...sides.flat(), ...lower];
  if (!lines.length) return;

  for (const line of lines) {
    for (const offset of line) frame.data.fill(255, offset, offset + 3);
  }
  context.putImageData(frame, left - inset, top - inset);
}

/**
 * Captura a plantilla de impresión REAL (la misma que usa "Imprimir") a un
 * PDF de verdad, en el navegador — un canvas por cada hijo directo de
 * `.print-area-{kind}` (un hijo = una página física, mismo contrato que ya
 * usa el CSS de `@media print`). No sabe nada del contenido del documento:
 * solo rasteriza lo que ya está en el DOM.
 *
 * Cada página del PDF es una A4 completa (297mm) — NUNCA del alto exacto
 * del contenido: un PDF con páginas de tamaño no estándar hace que muchos
 * lectores/impresoras centren o reescalen la página al imprimir en papel A4
 * real, así que el pie de firma (dibujado a una distancia fija del borde de
 * la página) terminaba apareciendo lejos del borde físico real de la hoja.
 * La imagen capturada se ancla arriba con su alto real (sin estirar) y el
 * resto de la A4 queda en blanco; `pageHeightsMm` le dice al servidor dónde
 * termina el contenido real de cada página para que pueda plantar el pie de
 * firma ahí, no a 20mm del borde de una A4 casi vacía.
 *
 * El llamador es responsable de: montar el registro en el contexto,
 * agregar `body.capturing-{kind}` (revela la plantilla fuera de pantalla,
 * ver src/index.css), esperar a que termine de renderizar/cargar imágenes,
 * y sacar la clase después — ver `triggerSignAndPrint` en AppContext.tsx.
 */
export async function capturePrintAreaToPdf(kind: string, scale = 2.5): Promise<CapturedPdf> {
  const pages = Array.from(document.querySelectorAll<HTMLElement>(`.print-area-${kind} > div`));
  if (!pages.length) {
    // Pedidos compuestos SOLO por exámenes especiales (Dinamômetro/
    // Estesiômetro/Equilíbrio) no dejan nada para capturar: PrintTemplate
    // los omite a propósito durante la captura porque el servidor los arma
    // de cero con TCPDF (ver api/orders/signed-pdf.php). Subir un PDF vacío
    // es válido acá — el servidor nunca importa páginas de él en ese caso.
    if (kind === 'order') {
      const empty = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'p' });
      return { blob: empty.output('blob'), pageHeightsMm: [], signaturePanels: [] };
    }
    throw new Error(`No se encontró contenido para capturar (.print-area-${kind}).`);
  }

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'p' });
  const pageHeightsMm: number[] = [];
  const signaturePanels: (SignaturePanel | null)[] = [];

  // letterRendering:true — sin esto, html2canvas dibuja cada palabra con una
  // sola llamada a fillText() usando su propia reimplementación de word-wrap
  // (basada en canvas.measureText(), que no siempre coincide con el layout
  // real del navegador); cuando no coincide, corta palabras en lugares
  // random y deja huecos tratando de justificar la línea mal medida
  // ("Assinat ura", "c a r i m" — confirmado comparando el PDF firmado
  // real). Con letterRendering:true cada letra se dibuja por separado con
  // su propio avance medido, a costa de ser notablemente más lento (más
  // llamadas a fillText/measureText). No está en los tipos de
  // @types/html2canvas (desactualizados respecto a la librería real) pero
  // sí existe en runtime, de ahí el cast.
  // foreignObjectRendering:true se probó como vía para acelerar esto
  // (delega al motor nativo del navegador en vez de que html2canvas
  // reimplemente CSS a mano) pero en este proyecto dispara un fetch a una
  // URL rota ("invalid/") apenas se activa la captura y el proceso no llega
  // a terminar — se descarta, queda el renderer por defecto.
  //
  // scale:2.5 (antes 1.5) — html2canvas reimplementa el layout de texto a
  // mano (ver letterRendering arriba), así que nunca queda tan nítido como
  // el render nativo del navegador; capturar a más resolución (más píxeles
  // por mm) suaviza ese salto de calidad entre "Imprimir" (nativo) y
  // "Guardar y firmar" (captura), a costa de una captura más lenta y un PDF
  // más pesado. Si el tiempo de firma se vuelve molesto, bajar este número
  // es el primer lugar por donde recortar.
  type CaptureOptions = Parameters<typeof html2canvas>[1] & { letterRendering?: boolean };

  for (let i = 0; i < pages.length; i++) {
    const options: CaptureOptions = {
      scale,
      backgroundColor: '#ffffff',
      useCORS: true,
      windowWidth: pages[i].scrollWidth,
      letterRendering: true,
    };
    const canvas = await html2canvas(pages[i], options);
    if (kind === 'receta') removePrescriptionFrame(canvas, pages[i]);
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    const aspect = canvas.height / canvas.width;
    const imgWidthMm = Math.min(A4_WIDTH_MM, A4_HEIGHT_MM / aspect);
    const imgHeightMm = aspect * imgWidthMm;
    const imgLeftMm = (A4_WIDTH_MM - imgWidthMm) / 2;
    pageHeightsMm.push(imgHeightMm);

    const panel = pages[i].querySelector('[data-signature-panel]')?.getBoundingClientRect();
    const page = pages[i].getBoundingClientRect();
    const mmPerPx = imgWidthMm / (canvas.width / scale);
    signaturePanels.push(panel ? {
      x: imgLeftMm + (panel.left - page.left) * mmPerPx,
      y: (panel.top - page.top) * mmPerPx,
      width: panel.width * mmPerPx,
    } : null);

    if (i > 0) pdf.addPage('a4', 'p');
    pdf.addImage(imgData, 'JPEG', imgLeftMm, 0, imgWidthMm, imgHeightMm);
  }

  return { blob: pdf.output('blob'), pageHeightsMm, signaturePanels };
}
