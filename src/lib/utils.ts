import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Normaliza nombres de pacientes: siempre en MAYÚSCULAS y sin espacios sobrantes. */
export function formatPatientName(name?: string | null): string {
  if (name == null) return '';
  return String(name).trim().toLocaleUpperCase();
}

/**
 * Convierte texto totalmente en MAYÚSCULAS a formato mixto (primera letra mayúscula, resto minúscula).
 * Si el texto ya contiene minúsculas, se respeta tal como está (solo se recorta).
 * Colapsa espacios/tabs seguidos pero preserva los saltos de línea intencionales
 * (ej. Posologia de Receita Especial con varias instruções, una por línea).
 */
export function normalizeMixedCaseText(text?: string | null): string {
  if (text == null) return '';
  const s = String(text).replace(/\r\n/g, '\n').trim().replace(/[ \t]+/g, ' ');
  if (!s) return '';
  const lower = s.toLocaleLowerCase();
  return lower.charAt(0).toLocaleUpperCase() + lower.slice(1);
}

/**
 * Convierte texto totalmente en MAYÚSCULAS a Título (Primera Letra De Cada Palabra En Mayúscula).
 * Si el texto ya contiene minúsculas, se respeta tal como está (solo se recorta y colapsa espacios).
 */
export function normalizeTitleCaseText(text?: string | null): string {
  if (text == null) return '';
  const s = String(text).trim().replace(/\s+/g, ' ');
  if (!s) return '';
  const letters = s.replace(/[^\p{L}]/gu, '');
  if (letters && letters === letters.toLocaleUpperCase() && letters !== letters.toLocaleLowerCase()) {
    return s
      .toLocaleLowerCase()
      .split(' ')
      .map(w => (w ? w.charAt(0).toLocaleUpperCase() + w.slice(1) : w))
      .join(' ');
  }
  return s;
}

/** Normaliza un objeto con campos de nombre de paciente para que siempre se muestren en mayúsculas. */
export function normalizePatientNameFields<T extends Record<string, any>>(obj: T): T {
  if (!obj || typeof obj !== 'object') return obj;
  const out = { ...obj } as any;
  if ('name' in out && typeof out.name === 'string') out.name = formatPatientName(out.name);
  if ('patientName' in out && typeof out.patientName === 'string') out.patientName = formatPatientName(out.patientName);
  return out as T;
}

/**
 * Normaliza los campos de Prescrição de uma Receita de Controle Especial:
 * nome/concentração/forma/quantidade en Título (como un nombre/etiqueta) y
 * posologia en mayúscula+minúscula (es una instrução, no un título por
 * palabra) — mismo criterio que ya usan especialistas (Título) y as
 * conclusões de laudo (mixto). Solo toca texto que esté TODO en mayúsculas;
 * registros ya escritos en mayúscula/minúscula mixta quedan intactos.
 */
export function normalizeRecetaEspecialMedicationFields<T extends Record<string, any>>(obj: T): T {
  if (!obj || typeof obj !== 'object') return obj;
  const out = { ...obj } as any;
  if (typeof out.medicationName === 'string') out.medicationName = normalizeTitleCaseText(out.medicationName);
  if (typeof out.medicationConcentration === 'string') out.medicationConcentration = normalizeTitleCaseText(out.medicationConcentration);
  if (typeof out.medicationForm === 'string') out.medicationForm = normalizeTitleCaseText(out.medicationForm);
  if (typeof out.medicationQuantity === 'string') out.medicationQuantity = normalizeTitleCaseText(out.medicationQuantity);
  if (typeof out.medicationPosology === 'string') out.medicationPosology = normalizeMixedCaseText(out.medicationPosology);
  return out as T;
}

/**
 * Minúsculas + sin acentos, conservando espacios — para comparar texto
 * libre tolerando cómo se tipeen los acentos ("jose" debe encontrar
 * "José"). A diferencia de normalizeClinicKey() (que además saca
 * espacios/símbolos, pensado para armar claves exactas de deduplicación),
 * esto se usa en filtros de búsqueda por substring en las listas, donde
 * borrar espacios podría generar falsos positivos cruzando palabras.
 */
const COMBINING_DIACRITICS_START = 0x0300;
const COMBINING_DIACRITICS_END = 0x036f;

export function normalizeSearchText(s?: string | null): string {
  let out = '';
  for (const ch of (s || '').toLowerCase().normalize('NFD')) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < COMBINING_DIACRITICS_START || code > COMBINING_DIACRITICS_END) out += ch;
  }
  return out;
}

/** True solo cuando el paciente tiene un documento real (no vacío, 'N/A' ni placeholder 'NA-*'). */
export function hasIdentity(value?: string): boolean {
  if (!value) return false;
  const v = value.trim();
  return v !== '' && v !== 'N/A' && !v.startsWith('NA-');
}

/**
 * Pacientes cuyo nombre normalizado coincide exactamente con `query`. El
 * nombre NO es único en la base (no hay constraint), así que puede haber
 * más de un resultado: quien llama debe negarse a vincular automáticamente
 * cuando `length > 1` en vez de tomar el primero, o el documento termina
 * asociado (y, en los módulos que imprimen el nombre desde el registro
 * vinculado, impreso) con el paciente equivocado.
 */
export function findPatientsByExactName<T extends { name: string }>(
  patients: T[],
  query: string,
  normalize: (s: string) => string = s => s.trim().toLowerCase(),
): T[] {
  const key = normalize(query);
  if (!key) return [];
  return patients.filter(p => normalize(p.name) === key);
}
