import type { CustomExam, CustomExamFolder } from '../types';
import { fetchClinicLogo, findClinicProfile, isClinicaDaCidade, normalizeClinicKey } from '../lib/clinic';
import i18n from '../i18n';
import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import type { ViewType, User, Patient, Exam, Order, OrderStatus, OrderPrintMode, OrderPrintHeader, Receta, MedicationLine, ClinicProfile, Encaminhamento, Atestado, RecetaEspecial, FormulaLeite, Receituario, Laudo, LaudoClinicProfile, LaudoConclusaoOption } from '../types';
import { DEFAULT_ENC_PROFILE, ENC_PROFILES, type EncProfileKey } from '../data/encaminhamentoProfiles';
import { INITIAL_EXAMS } from '../data/seedData';
import printCerebroImg from '../assets/cerebro.svg';
import printMobiusImg from '../assets/print-neuomobius.webp';
import { fetchVerificationInfo, uploadAndSignPdf, printPdfBlob } from '../lib/signedPdf';
import { formatPatientName, normalizePatientNameFields, normalizeRecetaEspecialMedicationFields, normalizeMixedCaseText, normalizeTitleCaseText, normalizeSearchText } from '../lib/utils';
import { cacheList, cacheDocumentRows, getCachedList, getOfflineDb, putCachedRecord, deleteCachedRecord, renameCachedRecordId, type OfflineEntity } from '../lib/offline/db';
import { enqueueCreate, enqueueUpdate, enqueueDelete } from '../lib/offline/outbox';
import { useOnlineStatus } from '../lib/offline/useOnlineStatus';
// capturePrintAreaToPdf se importa dinámicamente en triggerSignAndPrint()
// (ver más abajo): arrastra html2canvas + jsPDF, ~600KB minificados entre
// las dos — cargarlas de entrada metía ese peso en el bundle principal para
// TODOS los usuarios, incluidos los que nunca usan "Assinar e Imprimir".

const EXAMS: Exam[] = INITIAL_EXAMS;
const API = (import.meta.env.VITE_API_URL as string) || 'http://localhost/neuro-api/api';

export type PatientHistoryOrigin = 'dashboard' | 'recetas' | 'recetas-especiais' | 'receituarios';

const VIEW_RESOURCES: Partial<Record<ViewType, readonly string[]>> = {
  'patient-history': ['patients'],
  dashboard: ['patients'],
  patients: ['patients'],
  recetas: ['patients'],
  'recetas-especiais': ['patients', 'sncr'],
  receituarios: ['patients'],
  'new-order': ['patients', 'clinicProfiles', 'customExams'],
  'new-receta': ['patients', 'clinicProfiles'],
  'new-receta-especial': ['patients', 'clinicProfiles'],
  'new-encaminhamento': ['patients', 'clinicProfiles'],
  'new-atestado': ['patients', 'clinicProfiles'],
  'new-formula-leite': ['patients', 'clinicProfiles'],
  'new-receituario': ['patients', 'clinicProfiles'],
  'new-laudo': ['patients', 'clinicProfiles', 'laudoClinics', 'laudoConclusoes'],
};

const DOCUMENT_CACHE = {
  orders: 'orders',
  recetas: 'recetas',
  encaminhamentos: 'encaminhamentos',
  atestados: 'atestados',
  'formula-leite': 'formulaLeites',
  receituarios: 'receituarios',
  laudos: 'laudos',
} as const satisfies Partial<Record<ViewType, OfflineEntity>>;

const getToken = () => localStorage.getItem('neuro_token') || '';
const authHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${getToken()}`,
});

const newTempId = () => `temp-${crypto.randomUUID()}`;

const listRevisions = new Map<OfflineEntity, number>();
const activeListMutations = new Map<OfflineEntity, Set<Promise<unknown>>>();

async function withListMutation<T>(entity: OfflineEntity, run: () => Promise<T>): Promise<T> {
  listRevisions.set(entity, (listRevisions.get(entity) ?? 0) + 1);
  const pending = activeListMutations.get(entity) ?? new Set<Promise<unknown>>();
  const mutation = run();
  pending.add(mutation);
  activeListMutations.set(entity, pending);
  try {
    return await mutation;
  } finally {
    pending.delete(mutation);
    if (!pending.size) activeListMutations.delete(entity);
  }
}

/**
 * Patrón cache-first para las 8 entidades offline-capable (todas menos
 * Recetas de Controle Especial, que necesita numeração ANVISA en vivo):
 * trae del servidor y refresca IndexedDB; si el fetch falla por red (no
 * hay conexión, incluso en un arranque en frío sin internet previo), usa
 * el último dato cacheado en vez de dejar la lista vacía.
 */
async function fetchListCacheFirst<T extends { id: string }>(
  entity: OfflineEntity,
  url: string,
  normalize: (data: any[]) => T[],
  setState: (data: T[]) => void,
  handleAuthError: (status: number) => boolean,
): Promise<void> {
  const token = getToken();
  while (activeListMutations.has(entity)) {
    await Promise.allSettled(activeListMutations.get(entity)!);
  }
  if (token !== getToken()) return;
  const revision = (listRevisions.get(entity) ?? 0) + 1;
  listRevisions.set(entity, revision);
  const isCurrent = () => revision === listRevisions.get(entity) && token === getToken();

  try {
    const res = await fetch(url, { headers: authHeaders(), cache: 'no-store' });
    if (!isCurrent()) return;
    if (!res.ok) {
      handleAuthError(res.status);
      return;
    }
    const data = await res.json();
    if (!isCurrent() || !Array.isArray(data)) return;
    const normalized = normalize(data);
    const merged = await cacheList(entity, normalized).catch(() => normalized);
    if (isCurrent()) setState(merged);
  } catch {
    if (!isCurrent()) return;
    const cached = await getCachedList<T>(entity).catch(() => []);
    if (isCurrent() && cached.length) setState(cached);
  }
}

/**
 * Intenta la mutación de red; si falla porque de verdad no hay conexión
 * (no porque el servidor respondió con un error real), la encola en el
 * outbox de IndexedDB para reintentarla cuando vuelva la señal.
 */
async function mutateOrQueue(opts: {
  entity: OfflineEntity;
  method: 'POST' | 'PUT' | 'DELETE';
  url: string;
  body?: Record<string, unknown>;
  recordId: string;
  tempId?: string;
}): Promise<Response | 'queued'> {
  try {
    return await fetch(opts.url, {
      method: opts.method,
      headers: authHeaders(),
      body: opts.method === 'DELETE' ? undefined : JSON.stringify(opts.body ?? {}),
    });
  } catch {
    if (opts.method === 'POST') await enqueueCreate(opts.entity, opts.url, opts.body ?? {}, opts.tempId!);
    else if (opts.method === 'PUT') await enqueueUpdate(opts.entity, opts.url, opts.body ?? {}, opts.recordId);
    else await enqueueDelete(opts.entity, opts.url, opts.recordId);
    return 'queued';
  }
}

/** Crea un registro con UI optimista: aparece ya mismo, con id temporal hasta reconciliar con el real del servidor. */
async function createWithOptimism<T extends { id: string; _syncStatus?: 'pending' | 'error' }>(opts: {
  entity: OfflineEntity;
  url: string;
  body: Record<string, unknown>;
  tempId: string;
  optimistic: T;
  setState: (updater: (prev: T[]) => T[]) => void;
  finalize: (serverData: any) => T;
  errorFallback: string;
}): Promise<T> {
  return withListMutation(opts.entity, async () => {
    const pendingOptimistic = { ...opts.optimistic, _syncStatus: 'pending' as const };
    opts.setState((prev) => [...prev, pendingOptimistic]);
    await putCachedRecord(opts.entity, opts.optimistic, 'pending');

    const res = await mutateOrQueue({ entity: opts.entity, method: 'POST', url: opts.url, body: opts.body, recordId: opts.tempId, tempId: opts.tempId });
    if (res === 'queued') return pendingOptimistic;

    if (!res.ok) {
      const data = await readJson<{ error?: string }>(res, opts.errorFallback).catch(() => ({ error: opts.errorFallback }));
      opts.setState((prev) => prev.filter((r) => r.id !== opts.tempId));
      await deleteCachedRecord(opts.entity, opts.tempId);
      throw new Error(data.error || opts.errorFallback);
    }
    const data = await readJson<any>(res, opts.errorFallback);
    const final = opts.finalize(data);
    opts.setState((prev) => [...prev.filter((r) => r.id !== opts.tempId && r.id !== final.id), final]);
    await renameCachedRecordId(opts.entity, opts.tempId, final);
    return final;
  });
}

/** Edita un registro con UI optimista; si el servidor rechaza la edición (no un problema de red), revierte al valor anterior. */
async function mutateWithOptimism<T extends { id: string; _syncStatus?: 'pending' | 'error' }>(opts: {
  entity: OfflineEntity;
  url: string;
  body: Record<string, unknown>;
  recordId: string;
  optimistic: T;
  setState: (updater: (prev: T[]) => T[]) => void;
  errorFallback: string;
}): Promise<'synced' | 'queued'> {
  return withListMutation(opts.entity, async () => {
    let previous: T | undefined;
    const pendingOptimistic = { ...opts.optimistic, _syncStatus: 'pending' as const };
    opts.setState((prev) => {
      previous = prev.find((r) => r.id === opts.recordId);
      return prev.map((r) => (r.id === opts.recordId ? pendingOptimistic : r));
    });
    await putCachedRecord(opts.entity, opts.optimistic, 'pending');

    const res = await mutateOrQueue({ entity: opts.entity, method: 'PUT', url: opts.url, body: opts.body, recordId: opts.recordId });
    if (res === 'queued') return 'queued';

    if (!res.ok) {
      const data = await readJson<{ error?: string }>(res, opts.errorFallback).catch(() => ({ error: opts.errorFallback }));
      if (previous) {
        const prevRecord = previous;
        opts.setState((prev) => prev.map((r) => (r.id === opts.recordId ? prevRecord : r)));
        await putCachedRecord(opts.entity, prevRecord, 'synced');
      }
      throw new Error(data.error || opts.errorFallback);
    }
    // `opts.optimistic` puede venir de un registro que ya estaba `pending` de
    // una edición offline anterior — limpiar explícito en vez de confiar en
    // que no lo traiga, o quedaría marcado "pendiente" para siempre aunque
    // esta sincronización sí haya funcionado.
    const synced: T = { ...opts.optimistic, _syncStatus: undefined };
    opts.setState((prev) => prev.map((r) => (r.id === opts.recordId ? synced : r)));
    await putCachedRecord(opts.entity, synced, 'synced');
    return 'synced';
  });
}

/** Borra un registro con UI optimista; si el servidor rechaza la baja (no un problema de red), lo restaura. */
async function deleteWithOptimism<T extends { id: string }>(opts: {
  entity: OfflineEntity;
  url: string;
  recordId: string;
  setState: (updater: (prev: T[]) => T[]) => void;
  errorFallback: string;
}): Promise<void> {
  return withListMutation(opts.entity, async () => {
    let previous: T | undefined;
    opts.setState((prev) => {
      previous = prev.find((r) => r.id === opts.recordId);
      return prev.filter((r) => r.id !== opts.recordId);
    });

    const res = await mutateOrQueue({ entity: opts.entity, method: 'DELETE', url: opts.url, recordId: opts.recordId });
    if (res === 'queued') {
      await deleteCachedRecord(opts.entity, opts.recordId);
      return;
    }
    if (!res.ok) {
      const data = await readJson<{ error?: string }>(res, opts.errorFallback).catch(() => ({ error: opts.errorFallback }));
      if (previous) {
        const prevRecord = previous;
        opts.setState((prev) => [...prev, prevRecord]);
      }
      throw new Error(data.error || opts.errorFallback);
    }
    await deleteCachedRecord(opts.entity, opts.recordId);
  });
}

/**
 * Lee el JSON de una respuesta sin romperse si el cuerpo viene vacío.
 *
 * El backend corre con display_errors=Off, así que un error fatal de PHP
 * responde 500 y SIN cuerpo. Con un `await res.json()` a secas, eso producía
 * "Failed to execute 'json' on 'Response': Unexpected end of JSON input",
 * que no dice absolutamente nada. Acá se transforma en un mensaje con el
 * status y la URL, que sí sirve para diagnosticar.
 */
async function readJson<T>(res: Response, what: string): Promise<T> {
  const raw = await res.text();
  if (raw.trim() === '') {
    throw new Error(
      `${what}: el servidor respondió ${res.status} sin contenido ` +
      `(${res.statusText || 'sin motivo'}). Revisá el log de Apache/PHP.`
    );
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    // Cuerpo no-JSON: normalmente el índice de PHP devolvió HTML, o un
    // warning se imprimió antes del JSON. Se muestra el principio para
    // que se vea qué salió.
    throw new Error(
      `${what}: el servidor respondió ${res.status} con un cuerpo que no es JSON ` +
      `(empieza con "${raw.slice(0, 120)}").`
    );
  }
}

type PrintRecord<T> = T & { printWatermark?: string };

interface AppContextProps {
  currentView: ViewType;
  setCurrentView: (view: ViewType) => void;
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
  patients: Patient[];
  searchPatients: (params: URLSearchParams, signal: AbortSignal) => Promise<{ items: Patient[]; total: number; page: number }>;
  findPatientMatches: (name: string, options?: { compactName?: boolean; origin?: EncProfileKey }) => Promise<Patient[]>;
  orders: Order[];
  fetchOrdersPage: (params: URLSearchParams, signal: AbortSignal) => Promise<{ items: Order[]; total: number; page: number }>;
  /** GET genérico de un listado paginado (kind = recetas, laudos, etc.). */
  fetchDocumentPage: (kind: string, params: URLSearchParams, signal: AbortSignal) => Promise<unknown>;
  recetas: Receta[];
  patientHistory: { id: string; origin: PatientHistoryOrigin } | null;
  openPatientHistory: (id: string, origin: PatientHistoryOrigin) => void;
  draftReceituarioPatientId: string;
  setDraftReceituarioPatientId: (id: string) => void;
  recipeHistoryPatientId: string;
  setRecipeHistoryPatientId: (id: string) => void;
  fetchPatientRecetas: (id: string, signal: AbortSignal) => Promise<Receta[]>;
  fetchPatientRecetasEspeciais: (id: string, signal: AbortSignal) => Promise<RecetaEspecial[]>;
  encaminhamentos: Encaminhamento[];
  atestados: Atestado[];
  recetasEspeciais: RecetaEspecial[];
  formulaLeites: FormulaLeite[];
  receituarios: Receituario[];
  laudos: Laudo[];
  laudoClinics: LaudoClinicProfile[];
  exams: Exam[];
  clinics: string[];
  clinicProfiles: ClinicProfile[];
  customExamsCatalog: CustomExam[];
  customExamFolders: CustomExamFolder[];
  saveCustomExamFolder: (name: string, id?: string) => Promise<CustomExamFolder>;
  deleteCustomExamFolder: (id: string) => Promise<void>;
  moveCustomExam: (id: string, folderId: string | null) => Promise<void>;
  /** Opciones administrables de la "Conclusión Pericial" (tabla laudo_conclusoes). */
  laudoConclusoesCatalog: LaudoConclusaoOption[];
  addLaudoConclusao: (label: string) => Promise<LaudoConclusaoOption>;
  renameLaudoConclusao: (id: string, label: string) => Promise<void>;
  deleteLaudoConclusao: (id: string) => Promise<void>;
  medicationsCatalog: { id: string; name: string }[];
  specialistsCatalog: { id: string; name: string; clinicProfile?: string | null }[];
  loading: boolean;
  /** Modo offline (ver src/lib/offline/): false si no hay conexión real con el servidor (no solo navigator.onLine). */
  isOnline: boolean;
  /** true mientras se está vaciando la cola de cambios pendientes hacia el servidor. */
  isSyncing: boolean;
  /** Cantidad de creaciones/ediciones/bajas hechas offline que todavía no se subieron. */
  pendingSyncCount: number;
  selectedOrderForPrint: PrintRecord<Order> | null;
  setSelectedOrderForPrint: (order: Order | null) => void;
  orderPendingPrintSelection: Order | null;
  confirmPrintSelection: (examIds: string[], printMode?: OrderPrintMode, header?: OrderPrintHeader) => Promise<void>;
  cancelPrintSelection: () => void;
  activeOrderForEdit: Order | null;
  setActiveOrderForEdit: (order: Order | null) => void;
  activeRecetaForEdit: Receta | null;
  setActiveRecetaForEdit: (receta: Receta | null) => void;
  selectedRecetaForPrint: PrintRecord<Receta> | null;
  triggerDirectPrintReceta: (receta: Receta) => void;
  recetaPrintCopies: number;
  setRecetaPrintCopies: (n: number) => void;
  activeEncaminhamentoForEdit: Encaminhamento | null;
  setActiveEncaminhamentoForEdit: (encaminhamento: Encaminhamento | null) => void;
  selectedEncaminhamentoForPrint: PrintRecord<Encaminhamento> | null;
  triggerDirectPrintEncaminhamento: (encaminhamento: Encaminhamento) => void;
  activeAtestadoForEdit: Atestado | null;
  setActiveAtestadoForEdit: (atestado: Atestado | null) => void;
  selectedAtestadoForPrint: PrintRecord<Atestado> | null;
  triggerDirectPrintAtestado: (atestado: Atestado) => void;
  activeRecetaEspecialForEdit: RecetaEspecial | null;
  setActiveRecetaEspecialForEdit: (receta: RecetaEspecial | null) => void;
  /** Receita elegida como plantilla para "Duplicar" — precarga Nova Receita
   *  SIN activar modo edición (distinto de activeRecetaEspecialForEdit: esa
   *  acá nunca toca la fila original, siempre crea una nueva). */
  recetaEspecialTemplate: RecetaEspecial | null;
  setRecetaEspecialTemplate: (receta: RecetaEspecial | null) => void;
  selectedRecetaEspecialForPrint: RecetaEspecial | null;
  triggerDirectPrintRecetaEspecial: (receta: RecetaEspecial) => void;
  activeFormulaLeiteForEdit: FormulaLeite | null;
  setActiveFormulaLeiteForEdit: (formulaLeite: FormulaLeite | null) => void;
  selectedFormulaLeiteForPrint: PrintRecord<FormulaLeite> | null;
  triggerDirectPrintFormulaLeite: (formulaLeite: FormulaLeite) => void;
  selectedReceituarioForPrint: PrintRecord<Receituario> | null;
  triggerDirectPrintReceituario: (receituario: Receituario) => void;
  activeReceituarioForEdit: Receituario | null;
  setActiveReceituarioForEdit: (receituario: Receituario | null) => void;
  selectedLaudoForPrint: PrintRecord<Laudo> | null;
  triggerDirectPrintLaudo: (laudo: Laudo) => void;
  activeLaudoForEdit: Laudo | null;
  setActiveLaudoForEdit: (laudo: Laudo | null) => void;
  addReceituario: (data: {
    clinicName?: string;
    clinicSecretaria?: string;
    clinicSistema?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    clinicCnpj?: string;
    patientName?: string;
    patientId?: string | null;
    patientAge?: string;
    patientAddress?: string;
    patientPhone?: string;
    date?: string;
    content: string;
  }) => Promise<Receituario>;
  updateReceituario: (updated: Receituario) => Promise<void>;
  addLaudo: (data: Omit<Laudo, 'id' | 'createdBy'>) => Promise<Laudo>;
  updateLaudo: (laudo: Laudo) => Promise<void>;
  deleteLaudo: (id: string) => Promise<void>;
  activeEncProfile: EncProfileKey;
  setActiveEncProfile: (profile: EncProfileKey) => void;
  lastClinicName: string;
  setLastClinicName: (name: string) => void;
  refreshPatients: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  refreshRecetas: () => Promise<void>;
  refreshEncaminhamentos: () => Promise<void>;
  refreshAtestados: () => Promise<void>;
  refreshRecetasEspeciais: () => Promise<void>;
  refreshFormulaLeite: () => Promise<void>;
  refreshReceituarios: () => Promise<void>;
  refreshLaudos: () => Promise<void>;
  refreshLaudoClinics: () => Promise<void>;
  saveLaudoClinicProfile: (profile: Partial<LaudoClinicProfile>) => Promise<void>;
  deleteReceituario: (id: string) => Promise<void>;
  addOrder: (orderData: {
    patientId: string;
    date: string;
    codeCID: string;
    clinicName?: string;
    observations?: string;
    status: OrderStatus;
    exams: string[];
    examDescriptions?: Record<string, string>;
  }) => Promise<Order>;
  updateOrder: (order: Order) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;
  addReceta: (recetaData: {
    patientId: string;
    date?: string;
    clinicName?: string;
    clinicSecretaria?: string;
    clinicSistema?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    clinicCnpj?: string;
    patientAddress?: string;
    patientCpf?: string;
    observations?: string;
    medications: MedicationLine[];
  }) => Promise<Receta>;
  updateReceta: (receta: Receta) => Promise<void>;
  deleteReceta: (id: string) => Promise<void>;
  addEncaminhamento: (data: {
    patientId: string;
    date?: string;
    patientAge?: string;
    hd?: string;
    motivo?: string;
    clinicName?: string;
    templateId?: string;
    specialists: string[];
  }) => Promise<Encaminhamento>;
  updateEncaminhamento: (encaminhamento: Encaminhamento) => Promise<void>;
  deleteEncaminhamento: (id: string) => Promise<void>;
  addAtestado: (data: Omit<Atestado, 'id' | 'createdBy'>) => Promise<Atestado>;
  updateAtestado: (atestado: Atestado) => Promise<void>;
  deleteAtestado: (id: string) => Promise<void>;
  addRecetaEspecial: (data: Omit<RecetaEspecial, 'id' | 'createdBy'>) => Promise<RecetaEspecial>;
  updateRecetaEspecial: (receta: RecetaEspecial) => Promise<void>;
  deleteRecetaEspecial: (id: string) => Promise<void>;
  /** Pool local de numerações ANVISA (RCE/RET) — null hasta el primer fetch. */
  sncrPoolStatus: { available: number; requestsThisMonth: number; requestsLimit: number } | null;
  refreshSncrPoolStatus: () => Promise<void>;
  /** Abre el login gov.br en una pestaña nueva para pedir un bloque nuevo. */
  requestSncrNumeros: () => Promise<void>;
  addFormulaLeite: (data: Omit<FormulaLeite, 'id' | 'createdBy'>) => Promise<FormulaLeite>;
  updateFormulaLeite: (formulaLeite: FormulaLeite) => Promise<void>;
  deleteFormulaLeite: (id: string) => Promise<void>;
  addPatient: (patientData: Omit<Patient, 'id'>) => Promise<Patient>;
  updatePatient: (patient: Patient) => Promise<'synced' | 'queued'>;
  getLastKnownPatientPhone: (patientId: string) => string;
  getLastKnownPatientAddress: (patientId: string) => string;
  addCustomExam: (name: string) => Promise<{ id: string; name: string }>;
  deleteCustomExam: (id: string) => Promise<void>;
  addMedication: (name: string) => Promise<{ id: string; name: string }>;
  deleteMedication: (id: string) => Promise<void>;
  addSpecialist: (name: string, profile?: EncProfileKey) => Promise<{ id: string; name: string }>;
  deleteSpecialist: (id: string) => Promise<void>;
  addClinic: (name: string) => Promise<string>;
  addRecetaClinic: (profile: ClinicProfile) => Promise<string>;
  logout: () => void;
  triggerDirectPrint: (order: Order) => void;
  captureTarget: 'order' | 'receta' | 'encaminhamento' | 'receituario' | null;
  verificationQr: string | null;
  verificationToken: string | null;
  triggerSignAndPrint: (kind: 'order' | 'receta' | 'encaminhamento' | 'receituario', record: Order | Receta | Encaminhamento | Receituario, opts?: { examIds?: string[]; printMode?: OrderPrintMode; header?: OrderPrintHeader }) => Promise<void>;
  triggerDownloadPdf: (
    kind: 'order' | 'receta' | 'encaminhamento' | 'atestado' | 'formula-leite',
    record: Order | Receta | Encaminhamento | Atestado | FormulaLeite,
    filename: string
  ) => Promise<void>;
  // A diferencia de captureTarget (se limpia apenas termina la captura
  // html2canvas), signPrintBusy queda activo durante TODO triggerSignAndPrint
  // — incluida la subida y firma en el servidor, que suele ser la parte más
  // lenta — para que el overlay de carga no desaparezca a mitad de camino.
  signPrintBusy: boolean;
  /** Expuesto para que cualquier flujo de "Assinar e imprimir" (hoy Laudos,
      que genera el PDF firmado del lado del servidor con TCPDF sin pasar por
      triggerSignAndPrint) encienda el overlay de pantalla completa mientras
      dura la generación/firma del PDF. */
  setSignPrintBusy: (busy: boolean) => void;
}

// Exportado para el harness de reproducción de impresión (src/dev-print.tsx),
// que provee un valor de contexto mínimo sin pasar por el AppProvider real.
// eslint-disable-next-line react-refresh/only-export-components
export const AppContext = createContext<AppContextProps | undefined>(undefined);

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [currentView, setCurrentView] = useState<ViewType>('login');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [patientHistory, setPatientHistory] = useState<{ id: string; origin: PatientHistoryOrigin } | null>(null);
  const [draftReceituarioPatientId, setDraftReceituarioPatientId] = useState('');
  const openPatientHistory = useCallback((id: string, origin: PatientHistoryOrigin) => {
    setPatientHistory({ id, origin });
    setCurrentView('patient-history');
  }, []);
  const [recipeHistoryPatientId, setRecipeHistoryPatientId] = useState('');
  const [recetas, setRecetas] = useState<Receta[]>([]);
  const [encaminhamentos, setEncaminhamentos] = useState<Encaminhamento[]>([]);
  const [atestados, setAtestados] = useState<Atestado[]>([]);
  const [recetasEspeciais, setRecetasEspeciais] = useState<RecetaEspecial[]>([]);
  const [sncrPoolStatus, setSncrPoolStatus] = useState<{ available: number; requestsThisMonth: number; requestsLimit: number } | null>(null);
  const [formulaLeites, setFormulaLeites] = useState<FormulaLeite[]>([]);
  const [receituarios, setReceituarios] = useState<Receituario[]>([]);
  const [laudos, setLaudos] = useState<Laudo[]>([]);
  const [clinics, setClinics] = useState<string[]>([]);
  const [clinicProfiles, setClinicProfiles] = useState<ClinicProfile[]>([]);
  const [laudoClinics, setLaudoClinics] = useState<LaudoClinicProfile[]>([]);
  const [customExamsCatalog, setCustomExamsCatalog] = useState<CustomExam[]>([]);
  const [customExamFolders, setCustomExamFolders] = useState<CustomExamFolder[]>([]);
  const [laudoConclusoesCatalog, setLaudoConclusoesCatalog] = useState<LaudoConclusaoOption[]>([]);
  const [medicationsCatalog, setMedicationsCatalog] = useState<{ id: string; name: string }[]>([]);
  const [specialistsCatalog, setSpecialistsCatalog] = useState<{ id: string; name: string }[]>([]);
  const [readyResources, setReadyResources] = useState<{ userId: string; keys: Set<string> } | null>(null);
  const inFlightResources = useRef(new Map<string, Promise<void>>());
  const userId = currentUser?.id;
  const loading = !!userId && (VIEW_RESOURCES[currentView] ?? []).some(key =>
    readyResources?.userId !== userId || !readyResources.keys.has(key),
  );
  const [selectedOrderForPrint, setSelectedOrderForPrint] = useState<PrintRecord<Order> | null>(null);
  const [orderPendingPrintSelection, setOrderPendingPrintSelection] = useState<Order | null>(null);
  const [activeOrderForEdit, setActiveOrderForEdit] = useState<Order | null>(null);
  const [activeRecetaForEdit, setActiveRecetaForEdit] = useState<Receta | null>(null);
  const [selectedRecetaForPrint, setSelectedRecetaForPrint] = useState<PrintRecord<Receta> | null>(null);
  const [recetaPrintCopies, setRecetaPrintCopies] = useState<number>(1);
  const [activeEncaminhamentoForEdit, setActiveEncaminhamentoForEditState] = useState<Encaminhamento | null>(null);
  const [selectedEncaminhamentoForPrint, setSelectedEncaminhamentoForPrint] = useState<PrintRecord<Encaminhamento> | null>(null);
  const [activeAtestadoForEdit, setActiveAtestadoForEdit] = useState<Atestado | null>(null);
  const [selectedAtestadoForPrint, setSelectedAtestadoForPrint] = useState<PrintRecord<Atestado> | null>(null);
  const [activeRecetaEspecialForEdit, setActiveRecetaEspecialForEdit] = useState<RecetaEspecial | null>(null);
  const [recetaEspecialTemplate, setRecetaEspecialTemplate] = useState<RecetaEspecial | null>(null);
  const [selectedRecetaEspecialForPrint, setSelectedRecetaEspecialForPrint] = useState<RecetaEspecial | null>(null);
  const [activeFormulaLeiteForEdit, setActiveFormulaLeiteForEdit] = useState<FormulaLeite | null>(null);
  const [selectedFormulaLeiteForPrint, setSelectedFormulaLeiteForPrint] = useState<PrintRecord<FormulaLeite> | null>(null);
  const [selectedReceituarioForPrint, setSelectedReceituarioForPrint] = useState<PrintRecord<Receituario> | null>(null);
  const [activeReceituarioForEdit, setActiveReceituarioForEdit] = useState<Receituario | null>(null);
  const [selectedLaudoForPrint, setSelectedLaudoForPrint] = useState<PrintRecord<Laudo> | null>(null);
  const [activeLaudoForEdit, setActiveLaudoForEdit] = useState<Laudo | null>(null);
  const [captureTarget, setCaptureTarget] = useState<'order' | 'receta' | 'encaminhamento' | 'receituario' | null>(null);
  const [verificationQr, setVerificationQr] = useState<string | null>(null);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [signPrintBusy, setSignPrintBusy] = useState(false);
  const [activeEncProfile, setActiveEncProfileState] = useState<EncProfileKey>(() => {
    try {
      const stored = localStorage.getItem('neuro_enc_profile');
      if (stored && stored in ENC_PROFILES) return stored as EncProfileKey;
    } catch { /* almacenamiento no disponible */ }
    return DEFAULT_ENC_PROFILE;
  });
  const setActiveEncProfile = useCallback((profile: EncProfileKey) => {
    setActiveEncProfileState(profile);
    try { localStorage.setItem('neuro_enc_profile', profile); } catch { /* almacenamiento no disponible */ }
  }, []);
  const setActiveEncaminhamentoForEdit = useCallback((encaminhamento: Encaminhamento | null) => {
    if (encaminhamento) {
      setActiveEncProfile(encaminhamento.templateId === 'neuroisbe' ? 'neuroisbe' : DEFAULT_ENC_PROFILE);
    }
    setActiveEncaminhamentoForEditState(encaminhamento);
  }, [setActiveEncProfile]);
  const [lastClinicName, setLastClinicNameState] = useState<string>(() => {
    try { return localStorage.getItem('neuro_last_clinic') || ''; } catch { return ''; }
  });

  const setLastClinicName = useCallback((name: string) => {
    setLastClinicNameState(name);
    try {
      if (name) localStorage.setItem('neuro_last_clinic', name);
      else localStorage.removeItem('neuro_last_clinic');
    } catch { /* almacenamiento no disponible */ }
  }, []);

  // ── Auth error handler ────────────────────────────────────────────────────
  const handleAuthError = useCallback((status: number) => {
    if (status === 401 || status === 403) {
      localStorage.removeItem('neuro_user');
      localStorage.removeItem('neuro_token');
      setCurrentUser(null);
      setRecipeHistoryPatientId('');
      setPatientHistory(null);
      setDraftReceituarioPatientId('');
      setPatients([]);
      setOrders([]);
      setRecetas([]);
      setEncaminhamentos([]);
      setAtestados([]);
      setRecetasEspeciais([]);
      setFormulaLeites([]);
      setLaudos([]);
      setCurrentView('login');
      return true;
    }
    return false;
  }, []);

  // ── Fetch helpers ─────────────────────────────────────────────────────────
  const refreshPatients = useCallback(async () => {
    const token = getToken();
    const cached = await getCachedList<Patient>('patients').catch(() => null);
    if (cached && token === getToken()) setPatients(cached);
  }, []);
  const { isOnline, isSyncing, pendingCount: pendingSyncCount } = useOnlineStatus(API, refreshPatients);

  const searchPatients = useCallback(async (params: URLSearchParams, signal: AbortSignal) => {
    const token = getToken();
    const response = await fetch(`${API}/patients?${params}`, { headers: authHeaders(), cache: 'no-store', signal });
    if (!response.ok) {
      if (!signal.aborted && token === getToken()) handleAuthError(response.status);
      throw new Error(i18n.t('document_list_load_error'));
    }
    const data = await response.json() as { items: Patient[]; total: number; page: number };
    if (!Array.isArray(data.items)) throw new Error(i18n.t('document_list_load_error'));
    const items = data.items.map(row => ({ ...row, name: formatPatientName(row.name) }));
    if (!signal.aborted && token === getToken() && items.length) {
      await cacheDocumentRows('patients', items).catch(() => undefined);
      if (!signal.aborted && token === getToken()) {
        setPatients(previous => {
          const merged = new Map(previous.map(row => [row.id, row]));
          for (const row of items) {
            if (merged.get(row.id)?._syncStatus === 'pending') continue;
            merged.set(row.id, row);
          }
          return [...merged.values()];
        });
      }
    }
    return { ...data, items };
  }, [handleAuthError]);

  const findPatientMatches = useCallback(async (name: string, options?: { compactName?: boolean; origin?: EncProfileKey }) => {
    const normalize = options?.compactName ? normalizeClinicKey : (value: string) => normalizeSearchText(value).trim();
    const key = normalize(name);
    const local = patients.filter(patient => normalize(patient.name) === key
      && (!options?.origin || (patient.origin ?? 'neuromobius') === options.origin));
    if (!key || !isOnline) return local;

    const params = new URLSearchParams({ exactName: options?.compactName ? key : name.trim(), page: '1', pageSize: '15' });
    if (options?.compactName) params.set('compactName', '1');
    if (options?.origin) params.set('origin', options.origin);
    let remote: Patient[];
    try {
      remote = (await searchPatients(params, AbortSignal.timeout(10000))).items;
    } catch (error) {
      if (!navigator.onLine) return local;
      throw error;
    }
    const merged = new Map(remote.map(patient => [patient.id, patient]));
    for (const patient of local) {
      if (patient._syncStatus === 'pending') merged.set(patient.id, patient);
    }
    return [...merged.values()];
  }, [patients, isOnline, searchPatients]);

  const refreshOrders = useCallback(async () => {
    await fetchListCacheFirst('orders', `${API}/orders`, (d) => d.map(normalizePatientNameFields), setOrders, handleAuthError);
  }, [handleAuthError]);

  const fetchDocumentPage = useCallback(async (kind: string, params: URLSearchParams, signal: AbortSignal) => {
    const token = getToken();
    const response = await fetch(`${API}/${kind}?${params}`, { headers: authHeaders(), cache: 'no-store', signal });
    if (!response.ok) {
      if (!signal.aborted && token === getToken()) handleAuthError(response.status);
      throw new Error(i18n.t('ord_page_error'));
    }
    const payload = await response.json();
    const entity = DOCUMENT_CACHE[kind as keyof typeof DOCUMENT_CACHE];
    const rows = Array.isArray(payload) ? payload : payload?.items;
    if (entity && Array.isArray(rows) && !signal.aborted && token === getToken()) {
      await cacheDocumentRows(entity, rows.map(normalizePatientNameFields)).catch(() => undefined);
    }
    return payload;
  }, [handleAuthError]);

  const fetchOrdersPage = useCallback(async (params: URLSearchParams, signal: AbortSignal) => {
    const result: { items: Order[]; total: number; page: number } = await fetchDocumentPage('orders', params, signal);
    return { ...result, items: result.items.map(normalizePatientNameFields) };
  }, [fetchDocumentPage]);

  const fetchPatientRecipeRows = useCallback(async (kind: string, patientId: string, signal: AbortSignal) => {
    const params = new URLSearchParams({ patientId });
    return fetchDocumentPage(kind, params, signal);
  }, [fetchDocumentPage]);
  const fetchPatientRecetas = useCallback(async (id: string, signal: AbortSignal): Promise<Receta[]> => {
    const rows: Receta[] = await fetchPatientRecipeRows('recetas', id, signal);
    return rows.map(normalizePatientNameFields);
  }, [fetchPatientRecipeRows]);
  const fetchPatientRecetasEspeciais = useCallback(async (id: string, signal: AbortSignal): Promise<RecetaEspecial[]> => {
    const rows: RecetaEspecial[] = await fetchPatientRecipeRows('recetas-especiais', id, signal);
    return rows.map(row => normalizeRecetaEspecialMedicationFields(normalizePatientNameFields(row)));
  }, [fetchPatientRecipeRows]);

  const refreshRecetas = useCallback(async () => {
    await fetchListCacheFirst('recetas', `${API}/recetas`, (d) => d.map(normalizePatientNameFields), setRecetas, handleAuthError);
  }, [handleAuthError]);

  const refreshEncaminhamentos = useCallback(async () => {
    await fetchListCacheFirst('encaminhamentos', `${API}/encaminhamentos`, (d) => d.map(normalizePatientNameFields), setEncaminhamentos, handleAuthError);
  }, [handleAuthError]);

  const refreshAtestados = useCallback(async () => {
    await fetchListCacheFirst('atestados', `${API}/atestados`, (d) => d.map(normalizePatientNameFields), setAtestados, handleAuthError);
  }, [handleAuthError]);

  const refreshRecetasEspeciais = useCallback(async () => {
    try {
      const res = await fetch(`${API}/recetas-especiais`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setRecetasEspeciais(Array.isArray(data) ? data.map((r: any) => normalizeRecetaEspecialMedicationFields(normalizePatientNameFields(r))) : data);
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  const refreshSncrPoolStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API}/sncr/numeros/status`, { headers: authHeaders() });
      if (res.ok) {
        setSncrPoolStatus(await res.json());
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  const refreshFormulaLeite = useCallback(async () => {
    await fetchListCacheFirst('formulaLeites', `${API}/formula-leite`, (d) => d.map(normalizePatientNameFields), setFormulaLeites, handleAuthError);
  }, [handleAuthError]);

  const refreshReceituarios = useCallback(async () => {
    await fetchListCacheFirst('receituarios', `${API}/receituarios`, (d) => d.map(normalizePatientNameFields), setReceituarios, handleAuthError);
  }, [handleAuthError]);

  const refreshLaudos = useCallback(async () => {
    await fetchListCacheFirst('laudos', `${API}/laudos`, (d) => d.map(normalizePatientNameFields), setLaudos, handleAuthError);
  }, [handleAuthError]);

  const refreshSpecialistsCatalog = useCallback(async (profile?: EncProfileKey) => {
    try {
      const url = profile ? `${API}/specialists?profile=${encodeURIComponent(profile)}` : `${API}/specialists`;
      const res = await fetch(url, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setSpecialistsCatalog(Array.isArray(data) ? data.map((s: any) => ({ ...s, name: normalizeTitleCaseText(s.name) })) : data);
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  const refreshClinics = useCallback(async () => {
    try {
      const res = await fetch(`${API}/clinics`, { headers: authHeaders() });
      if (res.ok) {
        const data: { name: string }[] = await res.json();
        setClinics(data.map(c => c.name));
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  const refreshRecetaClinics = useCallback(async () => {
    try {
      const res = await fetch(`${API}/receta-clinics`, { headers: authHeaders() });
      if (res.ok) {
        const data: ClinicProfile[] = await res.json();
        setClinicProfiles(data);
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  const refreshLaudoClinics = useCallback(async () => {
    try {
      const res = await fetch(`${API}/laudo-clinics`, { headers: authHeaders() });
      if (res.ok) {
        setLaudoClinics(await res.json());
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  const saveLaudoClinicProfile = useCallback(async (profile: Partial<LaudoClinicProfile>) => {
    const res = await fetch(`${API}/laudo-clinics`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        clinicName: profile.name,
        doctorName: profile.doctorName ?? null,
        doctorCrm: profile.doctorCrm ?? null,
        clinicNameFiscal: profile.clinicNameFiscal ?? null,
        clinicAddress: profile.clinicAddress ?? null,
        clinicPhone: profile.clinicPhone ?? null,
        baseInfo: profile.baseInfo ?? null,
        defaultNarrative: profile.defaultNarrative ?? null,
        local: profile.local ?? null,
        logo: profile.logo ?? null,
        primaryColor: profile.primaryColor || '#1E4A5C',
        primaryDark: profile.primaryDark || '#163848',
      }),
    });
    const data = await readJson<{ error?: string }>(res, 'No se pudo guardar el perfil de laudo');
    if (!res.ok) throw new Error(data.error || 'Error al guardar el perfil de laudo.');
    await refreshLaudoClinics();
  }, [refreshLaudoClinics]);

  const refreshCustomExamsCatalog = useCallback(async () => {
    try {
      const res = await fetch(`${API}/custom-exams?resource=folders`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setCustomExamsCatalog(Array.isArray(data) ? data : data.exams);
        setCustomExamFolders(data.folders ?? []);
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  // ── Laudo conclusion catalog ──────────────────────────────────────────────
  const refreshLaudoConclusoesCatalog = useCallback(async () => {
    try {
      const res = await fetch(`${API}/laudo-conclusoes`, { headers: authHeaders() });
      if (res.ok) {
        setLaudoConclusoesCatalog(await res.json());
      } else {
        handleAuthError(res.status);
      }
    } catch { /* server offline — keep current state */ }
  }, [handleAuthError]);

  // ── Session restore on mount ──────────────────────────────────────────────
  useEffect(() => {
    const storedUser = localStorage.getItem('neuro_user');
    const token = getToken();
    if (!storedUser || !token) return;
    let active = true;
    const restoreStoredUser = () => {
      try {
        const user = JSON.parse(storedUser) as User;
        if (!active) return;
        setCurrentUser(user);
        setCurrentView('dashboard');
      } catch {
        localStorage.removeItem('neuro_user');
      }
    };
    fetch(`${API}/auth/me`, { headers: authHeaders() })
      .then(async res => {
        if (!active || getToken() !== token) return;
        if (res.ok) {
          try {
            const user = await res.json() as User;
            if (!active || getToken() !== token) return;
            if (!user || typeof user.id !== 'string' || typeof user.name !== 'string') throw new Error('Invalid user');
            localStorage.setItem('neuro_user', JSON.stringify(user));
            setCurrentUser(user);
            setCurrentView('dashboard');
          } catch {
            restoreStoredUser();
          }
        } else {
          // Token expirado o inválido — limpiar sesión con mensaje claro
          localStorage.removeItem('neuro_user');
          localStorage.removeItem('neuro_token');
          setCurrentView('login');
          if (res.status === 401 || res.status === 403) {
            // Almacenar flag para mostrar mensaje en el login
            sessionStorage.setItem('session_expired', '1');
          }
        }
      })
      .catch(() => {
        // Servidor offline — restaurar sesión desde localStorage
        restoreStoredUser();
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!userId) return;
    const token = getToken();
    const tasks: Record<string, () => Promise<unknown>> = {
      patients: refreshPatients,
      clinicProfiles: refreshRecetaClinics,
      laudoClinics: refreshLaudoClinics,
      customExams: refreshCustomExamsCatalog,
      laudoConclusoes: refreshLaudoConclusoesCatalog,
      sncr: refreshSncrPoolStatus,
    };
    for (const key of VIEW_RESOURCES[currentView] ?? []) {
      if (readyResources?.userId === userId && readyResources.keys.has(key)) continue;
      const requestKey = `${userId}:${key}`;
      if (inFlightResources.current.has(requestKey)) continue;
      const request = tasks[key]().then(() => undefined).catch(() => undefined).finally(() => {
        inFlightResources.current.delete(requestKey);
        if (token !== getToken()) return;
        setReadyResources(previous => ({
          userId,
          keys: new Set([...(previous?.userId === userId ? previous.keys : []), key]),
        }));
      });
      inFlightResources.current.set(requestKey, request);
    }
  }, [userId, currentView, readyResources, refreshPatients, refreshRecetaClinics, refreshLaudoClinics, refreshCustomExamsCatalog, refreshLaudoConclusoesCatalog, refreshSncrPoolStatus]);

  useEffect(() => {
    if (!userId || isSyncing) return;
    let active = true;
    const hydrate = <T,>(entity: OfflineEntity, update: (rows: T[]) => void) =>
      getCachedList<T>(entity).then(rows => { if (active) update(rows); }).catch(() => undefined);
    // The local cache also supplies contact details when opening a form.
    if (!isOnline || currentView.startsWith('new-')) {
      const history = currentView === 'patient-history' || currentView.startsWith('new-');
      if (history || currentView === 'orders') void hydrate('orders', setOrders);
      if (history || currentView === 'recetas') void hydrate('recetas', setRecetas);
      if (history || currentView === 'encaminhamentos') void hydrate('encaminhamentos', setEncaminhamentos);
      if (history || currentView === 'atestados') void hydrate('atestados', setAtestados);
      if (history || currentView === 'formula-leite') void hydrate('formulaLeites', setFormulaLeites);
      if (history || currentView === 'receituarios') void hydrate('receituarios', setReceituarios);
      if (history || currentView === 'laudos') void hydrate('laudos', setLaudos);
    }
    return () => { active = false; };
  }, [userId, currentView, isOnline, isSyncing]);

  useEffect(() => {
    if (!userId || currentView !== 'recetas-especiais') return;
    const onFocus = () => { void refreshSncrPoolStatus(); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [userId, currentView, refreshSncrPoolStatus]);

  useEffect(() => {
    if (!userId || (currentView !== 'encaminhamentos' && currentView !== 'new-encaminhamento')) return;
    void refreshSpecialistsCatalog(activeEncProfile);
  }, [userId, currentView, activeEncProfile, refreshSpecialistsCatalog]);

  // Precarga en segundo plano (ociosa, después del login) el chunk de
  // pdfCapture (html2canvas+jsPDF, ~546KB) que "Assinar e Imprimir" importa
  // dinámicamente — sin esto, el primer click de firma paga el costo de
  // red+parseo de ese chunk ANTES de poder empezar a capturar, lo que hace
  // que la firma se sienta mucho más lenta de lo que realmente es. Se
  // dispara en idle time para no competir con la carga inicial de la app;
  // para cuando el médico realmente hace click en firmar, ya está en caché.
  useEffect(() => {
    if (!currentUser) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 2000));
    const cancelIdle = window.cancelIdleCallback ?? clearTimeout;
    const handle = idle(() => { void import('../lib/pdfCapture'); });
    return () => cancelIdle(handle);
  }, [currentUser]);

  // ── Auth ──────────────────────────────────────────────────────────────────
  const logout = useCallback(() => {
    localStorage.removeItem('neuro_user');
    localStorage.removeItem('neuro_token');
    setCurrentUser(null);
    setRecipeHistoryPatientId('');
    setPatientHistory(null);
    setDraftReceituarioPatientId('');
    setPatients([]);
    setOrders([]);
    setRecetas([]);
    setEncaminhamentos([]);
    setAtestados([]);
    setRecetasEspeciais([]);
    setFormulaLeites([]);
    setReceituarios([]);
    setLaudos([]);
    setReadyResources(null);
    setCurrentView('login');
    setLastClinicName('');
  }, [setLastClinicName]);

  // ── Patients ──────────────────────────────────────────────────────────────
  const addPatient = async (patientData: Omit<Patient, 'id'>): Promise<Patient> => {
    const normalized = { ...patientData, name: formatPatientName(patientData.name) };
    const tempId = newTempId();
    return createWithOptimism<Patient>({
      entity: 'patients',
      url: `${API}/patients`,
      body: normalized,
      tempId,
      optimistic: { ...normalized, id: tempId },
      setState: setPatients,
      finalize: (data) => normalizePatientNameFields(data) as Patient,
      errorFallback: 'Error al registrar paciente.',
    });
  };

  // El nombre del paciente en los historiales (Pedidos, Recetas,
  // Encaminhamentos, Atestados, Fórmula, Laudos) sale de un JOIN vivo a
  // `patients` del lado del servidor — offline no hay JOIN posible, así
  // que se parchea el `patientName` localmente en memoria para que la UI
  // no muestre el nombre viejo hasta la próxima sincronización (Recetas de
  // Controle Especial queda afuera, ver alcance del modo offline).
  const patchPatientNameLocally = useCallback((patientId: string, name: string) => {
    setOrders((prev) => prev.map((o) => (o.patientId === patientId ? { ...o, patientName: name } : o)));
    setRecetas((prev) => prev.map((r) => (r.patientId === patientId ? { ...r, patientName: name } : r)));
    setEncaminhamentos((prev) => prev.map((e) => (e.patientId === patientId ? { ...e, patientName: name } : e)));
    setAtestados((prev) => prev.map((a) => (a.patientId === patientId ? { ...a, patientName: name } : a)));
    setFormulaLeites((prev) => prev.map((f) => (f.patientId === patientId ? { ...f, patientName: name } : f)));
    setLaudos((prev) => prev.map((l) => (l.patientId === patientId ? { ...l, patientName: name } : l)));
  }, []);

  const updatePatient = async (updated: Patient): Promise<'synced' | 'queued'> => {
    const payload = {
      name: formatPatientName(updated.name),
      identityCard: updated.identityCard || null,
      age: updated.age ?? null,
      address: updated.address || null,
    };
    const optimistic: Patient = { ...updated, name: payload.name };
    const status = await mutateWithOptimism<Patient>({
      entity: 'patients',
      url: `${API}/patients/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic,
      setState: setPatients,
      errorFallback: 'Error al actualizar paciente.',
    });
    patchPatientNameLocally(updated.id, payload.name);
    return status;
  };

  // ── Datos de contacto "última vez conocidos" — cross-módulo ────────────
  // El teléfono/dirección del paciente se guarda POR DOCUMENTO (no en el
  // registro maestro de Patient — así lo pidió el usuario, para poder
  // editarlo por sección sin afectar otras). Sin esto, un teléfono cargado
  // en un Pedido no aparecía al crear después una Receta para el mismo
  // paciente, aunque sea la misma persona — cada sección buscaba (cuando
  // buscaba) solo en sus propios registros anteriores. Acá se busca en
  // TODOS los módulos y se usa el primero que tenga el dato, sin intentar
  // ordenar por fecha "real" entre módulos (Atestados guarda la fecha como
  // texto libre tipo "23/07/2026", no comparable con el YYYY-MM-DD de los
  // demás) — dentro de cada módulo sí se usa el más reciente.
  const mostRecentWith = <T extends { patientId: string }>(list: T[], patientId: string, field: keyof T, dateField: keyof T): string => {
    const matches = list.filter(x => x.patientId === patientId && x[field]);
    if (!matches.length) return '';
    return String(matches.sort((a, b) => String(b[dateField] || '').localeCompare(String(a[dateField] || '')))[0][field]);
  };

  const getLastKnownPatientPhone = useCallback((patientId: string): string => {
    return mostRecentWith(formulaLeites, patientId, 'patientPhone', 'firstConsultDate')
        || mostRecentWith(atestados, patientId, 'patientPhone', 'issuedAt')
        || mostRecentWith(recetasEspeciais, patientId, 'patientPhone', 'signedAt')
        || mostRecentWith(encaminhamentos, patientId, 'patientPhone', 'date')
        || mostRecentWith(recetas, patientId, 'patientPhone', 'date')
        || mostRecentWith(orders, patientId, 'patientPhone', 'date');
  }, [orders, recetas, encaminhamentos, atestados, recetasEspeciais, formulaLeites]);

  const getLastKnownPatientAddress = useCallback((patientId: string): string => {
    return mostRecentWith(atestados, patientId, 'patientAddress', 'issuedAt')
        || mostRecentWith(recetasEspeciais, patientId, 'patientAddress', 'signedAt')
        || mostRecentWith(recetas, patientId, 'patientAddress', 'date');
  }, [recetas, atestados, recetasEspeciais]);

  // ── Laudo "Conclusão Pericial" catalog ────────────────────────────────────
  // Catálogo global administrable: el médico agrega, edita el texto y elimina
  // opciones. Lo que ya está firmado no se toca — cada laudo guarda su propio
  // snapshot de la lista (Laudo.conclusaoOpcoes).
  const addLaudoConclusao = async (label: string): Promise<LaudoConclusaoOption> => {
    const normalizedLabel = normalizeMixedCaseText(label);
    const res = await fetch(`${API}/laudo-conclusoes`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ label: normalizedLabel }),
    });
    const data = await readJson<{ error?: string }>(res, 'No se pudo crear la conclusão');
    if (!res.ok) throw new Error(data.error || 'Error al crear la conclusão.');
    setLaudoConclusoesCatalog(prev => [...prev, data as LaudoConclusaoOption]);
    return data as LaudoConclusaoOption;
  };

  /** Cambia el texto de una opción. El ID no cambia, así que los laudos que la tenían elegida siguen apuntando a la misma opción. */
  const renameLaudoConclusao = async (id: string, label: string): Promise<void> => {
    const normalizedLabel = normalizeMixedCaseText(label);
    const res = await fetch(`${API}/laudo-conclusoes/${id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ label: normalizedLabel }),
    });
    const data = await readJson<{ error?: string }>(res, 'No se pudo editar la conclusão');
    if (!res.ok) throw new Error(data.error || 'Error al editar la conclusão.');
    setLaudoConclusoesCatalog(prev => prev.map(o => o.id === id ? { ...o, label: normalizedLabel } : o));
  };

  /**
   * Saca la opción del catálogo. Solo afecta a los laudos futuros: los ya
   * firmados conservan su texto porque llevan el snapshot guardado.
   */
  const deleteLaudoConclusao = async (id: string): Promise<void> => {
    const res = await fetch(`${API}/laudo-conclusoes/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await readJson<{ error?: string }>(res, 'No se pudo eliminar la conclusión');
    if (!res.ok) throw new Error(data.error || 'Error al eliminar la conclusão.');
    setLaudoConclusoesCatalog(prev => prev.filter(o => o.id !== id));
  };

  // ── Custom exams catalog ─────────────────────────────────────────────────
  const addCustomExam = async (name: string): Promise<{ id: string; name: string }> => {
    const res = await fetch(`${API}/custom-exams`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al crear el estudio personalizado.');
    setCustomExamsCatalog(prev => [...prev, data]);
    return data as { id: string; name: string };
  };

  const deleteCustomExam = async (id: string): Promise<void> => {
    const res = await fetch(`${API}/custom-exams/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Error al eliminar el estudio personalizado.');
    }
    setCustomExamsCatalog(prev => prev.filter(e => e.id !== id));
  };

  const saveCustomExamFolder = async (name: string, id?: string): Promise<CustomExamFolder> => {
    const res = await fetch(`${API}/custom-exams${id ? '/' + encodeURIComponent(id) : ''}?resource=folders`, {
      method: id ? 'PUT' : 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name }),
    });
    const folder = await res.json();
    if (!res.ok) throw new Error(folder.error);
    setCustomExamFolders(prev => id ? prev.map(item => item.id === id ? folder : item) : [...prev, folder]);
    return folder;
  };

  const deleteCustomExamFolder = async (id: string): Promise<void> => {
    const res = await fetch(`${API}/custom-exams/${encodeURIComponent(id)}?resource=folders`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error((await res.json()).error);
    setCustomExamFolders(prev => prev.filter(folder => folder.id !== id));
    setCustomExamsCatalog(prev => prev.map(exam => exam.folderId === id ? { ...exam, folderId: null } : exam));
  };

  const moveCustomExam = async (id: string, folderId: string | null): Promise<void> => {
    const res = await fetch(`${API}/custom-exams/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ folderId }),
    });
    const exam = await res.json();
    if (!res.ok) throw new Error(exam.error);
    setCustomExamsCatalog(prev => prev.map(item => item.id === id ? exam : item));
  };

  // ── Medication catalog ───────────────────────────────────────────────────
  const addMedication = async (name: string): Promise<{ id: string; name: string }> => {
    const res = await fetch(`${API}/medications`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al crear el medicamento.');
    setMedicationsCatalog(prev => [...prev, data]);
    return data as { id: string; name: string };
  };

  const deleteMedication = async (id: string): Promise<void> => {
    const res = await fetch(`${API}/medications/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Error al eliminar el medicamento.');
    }
    setMedicationsCatalog(prev => prev.filter(m => m.id !== id));
  };

  // ── Specialist catalog ───────────────────────────────────────────────────
  const addSpecialist = async (name: string, profile?: EncProfileKey): Promise<{ id: string; name: string }> => {
    const normalizedName = normalizeTitleCaseText(name);
    const res = await fetch(`${API}/specialists`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name: normalizedName, profile }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al crear el especialista.');
    const normalized = { ...data, name: normalizeTitleCaseText(data.name) };
    setSpecialistsCatalog(prev => [...prev.filter(s => s.id !== normalized.id), normalized]);
    return normalized as { id: string; name: string };
  };

  const deleteSpecialist = async (id: string): Promise<void> => {
    const res = await fetch(`${API}/specialists/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Error al eliminar el especialista.');
    }
    setSpecialistsCatalog(prev => prev.filter(s => s.id !== id));
  };

  // ── Clinic catalog ────────────────────────────────────────────────────────
  const addClinic = async (name: string): Promise<string> => {
    const res = await fetch(`${API}/clinics`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al agregar la clínica.');
    await refreshClinics();
    return data.name as string;
  };

  // ── Receta clinics catalog (perfil completo: Recetas + Atestados) ──────────
  const addRecetaClinic = async (profile: ClinicProfile): Promise<string> => {
    const res = await fetch(`${API}/receta-clinics`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(profile),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al agregar la clínica.');
    await refreshRecetaClinics();
    return data.name as string;
  };

  // Varias entidades (Pedidos, Recetas, Encaminhamentos) reciben solo
  // `patientId` al crearse — el `patientName` para mostrar en la UI antes
  // de que el servidor responda (o mientras está offline) sale del
  // registro en memoria o en la caché si se acaba de crear sin conexión.
  const resolvePatientName = useCallback(async (patientId: string): Promise<string> => {
    const patient = patients.find(row => row.id === patientId);
    if (patient) return patient.name;
    const cached = await getOfflineDb().then(db => db.get('patients', patientId)).catch(() => undefined);
    return typeof cached?.name === 'string' ? cached.name : '';
  }, [patients]);

  // ── Orders ────────────────────────────────────────────────────────────────
  const addOrder = async (orderData: {
    patientId: string;
    date: string;
    codeCID: string;
    patientPhone?: string;
    clinicName?: string;
    clinicSecretaria?: string;
    clinicSistema?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    clinicCnpj?: string;
    observations?: string;
    status: OrderStatus;
    exams: string[];
    examDescriptions?: Record<string, string>;
    customExams?: Record<string, { id: string; name: string; category: string; categoryTitle?: string }>;
    printMode?: OrderPrintMode;
  }): Promise<Order> => {
    const tempId = newTempId();
    const optimistic: Order = {
      ...orderData,
      id: tempId,
      patientName: await resolvePatientName(orderData.patientId),
      createdBy: currentUser?.id ?? '',
    };
    return createWithOptimism<Order>({
      entity: 'orders',
      url: `${API}/orders`,
      body: orderData,
      tempId,
      optimistic,
      setState: setOrders,
      finalize: (data) => data as Order,
      errorFallback: 'Error al registrar pedido.',
    });
  };

  const updateOrder = async (updated: Order): Promise<void> => {
    // Send only the fields the backend expects — avoids sending stale/extra fields
    const payload = {
      date: updated.date,
      codeCID: updated.codeCID,
      clinicName: updated.clinicName || null,
      clinicSecretaria: updated.clinicSecretaria || null,
      clinicSistema: updated.clinicSistema || null,
      clinicAddress: updated.clinicAddress || null,
      clinicPhone: updated.clinicPhone || null,
      clinicCnpj: updated.clinicCnpj || null,
      observations: updated.observations || null,
      status: updated.status,
      exams: updated.exams,
      examDescriptions: updated.examDescriptions || null,
      customExams: updated.customExams || null,
      patientPhone: updated.patientPhone || null,
      printMode: updated.printMode || null,
    };
    await mutateWithOptimism<Order>({
      entity: 'orders',
      url: `${API}/orders/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic: updated,
      setState: setOrders,
      errorFallback: 'Error al actualizar pedido.',
    });
  };

  const deleteOrder = async (id: string): Promise<void> => {
    await deleteWithOptimism<Order>({
      entity: 'orders',
      url: `${API}/orders/${id}`,
      recordId: id,
      setState: setOrders,
      errorFallback: 'Error al eliminar pedido.',
    });
  };

  // ── Recetas ───────────────────────────────────────────────────────────────
  const addReceta = async (recetaData: {
    patientId: string;
    date?: string;
    clinicName?: string;
    clinicSecretaria?: string;
    clinicSistema?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    clinicCnpj?: string;
    patientAddress?: string;
    patientCpf?: string;
    via2?: boolean;
    patientPhone?: string;
    observations?: string;
    medications: MedicationLine[];
  }): Promise<Receta> => {
    const tempId = newTempId();
    const optimistic: Receta = {
      ...recetaData,
      id: tempId,
      patientName: await resolvePatientName(recetaData.patientId),
      createdBy: currentUser?.id ?? '',
    };
    return createWithOptimism<Receta>({
      entity: 'recetas',
      url: `${API}/recetas`,
      body: recetaData,
      tempId,
      optimistic,
      setState: setRecetas,
      finalize: (data) => data as Receta,
      errorFallback: 'Error al registrar receta.',
    });
  };

  const updateReceta = async (updated: Receta): Promise<void> => {
    const payload = {
      date: updated.date || null,
      clinicName: updated.clinicName || null,
      clinicSecretaria: updated.clinicSecretaria || null,
      clinicSistema: updated.clinicSistema || null,
      clinicAddress: updated.clinicAddress || null,
      clinicPhone: updated.clinicPhone || null,
      clinicCnpj: updated.clinicCnpj || null,
      patientAddress: updated.patientAddress || null,
      patientCpf: updated.patientCpf || null,
      observations: updated.observations || null,
      via2: updated.via2,
      medications: updated.medications,
      patientPhone: updated.patientPhone || null,
    };
    await mutateWithOptimism<Receta>({
      entity: 'recetas',
      url: `${API}/recetas/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic: updated,
      setState: setRecetas,
      errorFallback: 'Error al actualizar receta.',
    });
  };

  const deleteReceta = async (id: string): Promise<void> => {
    await deleteWithOptimism<Receta>({
      entity: 'recetas',
      url: `${API}/recetas/${id}`,
      recordId: id,
      setState: setRecetas,
      errorFallback: 'Error al eliminar receta.',
    });
  };

  // ── Encaminhamentos ───────────────────────────────────────────────────────
  const addEncaminhamento = async (data: {
    patientId: string;
    date?: string;
    patientAge?: string;
    patientPhone?: string;
    hd?: string;
    motivo?: string;
    clinicName?: string;
    clinicSecretaria?: string;
    clinicSistema?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    clinicCnpj?: string;
    templateId?: string;
    specialists: string[];
  }): Promise<Encaminhamento> => {
    const tempId = newTempId();
    const optimistic = {
      ...data,
      id: tempId,
      patientName: await resolvePatientName(data.patientId),
      createdBy: currentUser?.id ?? '',
    } as Encaminhamento;
    return createWithOptimism<Encaminhamento>({
      entity: 'encaminhamentos',
      url: `${API}/encaminhamentos`,
      body: data,
      tempId,
      optimistic,
      setState: setEncaminhamentos,
      finalize: (resData) => resData as Encaminhamento,
      errorFallback: 'Error al registrar encaminhamento.',
    });
  };

  const updateEncaminhamento = async (updated: Encaminhamento): Promise<void> => {
    const payload = {
      date: updated.date || null,
      patientAge: updated.patientAge || null,
      hd: updated.hd || null,
      motivo: updated.motivo || null,
      clinicName: updated.clinicName || null,
      clinicSecretaria: updated.clinicSecretaria || null,
      clinicSistema: updated.clinicSistema || null,
      clinicAddress: updated.clinicAddress || null,
      clinicPhone: updated.clinicPhone || null,
      clinicCnpj: updated.clinicCnpj || null,
      templateId: updated.templateId || 'neuromobius',
      specialists: updated.specialists,
      patientPhone: updated.patientPhone || null,
    };
    await mutateWithOptimism<Encaminhamento>({
      entity: 'encaminhamentos',
      url: `${API}/encaminhamentos/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic: updated,
      setState: setEncaminhamentos,
      errorFallback: 'Error al actualizar encaminhamento.',
    });
  };

  const deleteEncaminhamento = async (id: string): Promise<void> => {
    await deleteWithOptimism<Encaminhamento>({
      entity: 'encaminhamentos',
      url: `${API}/encaminhamentos/${id}`,
      recordId: id,
      setState: setEncaminhamentos,
      errorFallback: 'Error al eliminar encaminhamento.',
    });
  };

  // ── Atestados ─────────────────────────────────────────────────────────────
  const addAtestado = async (data: Omit<Atestado, 'id' | 'createdBy'>): Promise<Atestado> => {
    const tempId = newTempId();
    const optimistic: Atestado = { ...data, id: tempId, createdBy: currentUser?.id ?? '' };
    return createWithOptimism<Atestado>({
      entity: 'atestados',
      url: `${API}/atestados`,
      body: data,
      tempId,
      optimistic,
      setState: setAtestados,
      finalize: (resData) => resData as Atestado,
      errorFallback: 'Error al registrar atestado.',
    });
  };

  const updateAtestado = async (updated: Atestado): Promise<void> => {
    const payload: Record<string, unknown> = { ...updated };
    delete payload.id;
    delete payload.createdBy;
    await mutateWithOptimism<Atestado>({
      entity: 'atestados',
      url: `${API}/atestados/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic: updated,
      setState: setAtestados,
      errorFallback: 'Error al actualizar atestado.',
    });
  };

  const deleteAtestado = async (id: string): Promise<void> => {
    await deleteWithOptimism<Atestado>({
      entity: 'atestados',
      url: `${API}/atestados/${id}`,
      recordId: id,
      setState: setAtestados,
      errorFallback: 'Error al eliminar atestado.',
    });
  };

  // ── Recetas de Controle Especial (recetas controladas) ───────────────────────
  const addRecetaEspecial = async (data: Omit<RecetaEspecial, 'id' | 'createdBy'>): Promise<RecetaEspecial> => {
    const res = await fetch(`${API}/recetas-especiais`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(data),
    });
    const resData = await res.json();
    if (!res.ok) throw new Error(resData.error || 'Error al registrar receita.');
    const saved = normalizeRecetaEspecialMedicationFields(normalizePatientNameFields(resData)) as RecetaEspecial;
    setRecetasEspeciais(prev => [saved, ...prev.filter(record => record.id !== saved.id)]);
    return saved;
  };

  const updateRecetaEspecial = async (updated: RecetaEspecial): Promise<void> => {
    const payload: Record<string, unknown> = { ...updated };
    delete payload.id;
    delete payload.createdBy;
    const res = await fetch(`${API}/recetas-especiais/${updated.id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al actualizar receita.');
    const saved = normalizeRecetaEspecialMedicationFields(normalizePatientNameFields(data)) as RecetaEspecial;
    setRecetasEspeciais(prev => prev.map(record => record.id === saved.id ? saved : record));
  };

  const deleteRecetaEspecial = async (id: string): Promise<void> => {
    const res = await fetch(`${API}/recetas-especiais/${id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.error || 'Error al eliminar receita.');
    }
    setRecetasEspeciais(prev => prev.filter(r => r.id !== id));
  };

  // Abre el login gov.br en una pestaña nueva — ver server-php/api/sncr/README.md.
  // El round-trip OAuth2/OIDC con ANVISA requiere una navegación de página
  // completa (CAPTCHA incluido), no se puede hacer con fetch.
  const requestSncrNumeros = async (): Promise<void> => {
    const res = await fetch(`${API}/sncr/numeros/iniciar`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Error al solicitar números ANVISA.');
    window.open(data.loginUrl, '_blank', 'noopener');
  };

  // ── Fórmulas Infantis Especiais (ficha CNES/leite) ──────────────────────────
  const addFormulaLeite = async (data: Omit<FormulaLeite, 'id' | 'createdBy'>): Promise<FormulaLeite> => {
    const tempId = newTempId();
    const optimistic: FormulaLeite = { ...data, id: tempId, createdBy: currentUser?.id ?? '' };
    return createWithOptimism<FormulaLeite>({
      entity: 'formulaLeites',
      url: `${API}/formula-leite`,
      body: data,
      tempId,
      optimistic,
      setState: setFormulaLeites,
      finalize: (resData) => resData as FormulaLeite,
      errorFallback: 'Error al registrar la ficha.',
    });
  };

  const updateFormulaLeite = async (updated: FormulaLeite): Promise<void> => {
    const payload: Record<string, unknown> = { ...updated };
    delete payload.id;
    delete payload.createdBy;
    await mutateWithOptimism<FormulaLeite>({
      entity: 'formulaLeites',
      url: `${API}/formula-leite/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic: updated,
      setState: setFormulaLeites,
      errorFallback: 'Error al actualizar la ficha.',
    });
  };

  const deleteFormulaLeite = async (id: string): Promise<void> => {
    await deleteWithOptimism<FormulaLeite>({
      entity: 'formulaLeites',
      url: `${API}/formula-leite/${id}`,
      recordId: id,
      setState: setFormulaLeites,
      errorFallback: 'Error al eliminar la ficha.',
    });
  };

  // ── Receituário ──────────────────────────────────────────────────────────
  const addReceituario = async (data: {
    clinicName?: string;
    clinicSecretaria?: string;
    clinicSistema?: string;
    clinicAddress?: string;
    clinicPhone?: string;
    clinicCnpj?: string;
    patientName?: string;
    patientId?: string | null;
    patientAge?: string;
    patientAddress?: string;
    patientPhone?: string;
    date?: string;
    content: string;
  }): Promise<Receituario> => {
    const body = { ...data, patientName: data.patientName ? formatPatientName(data.patientName) : data.patientName };
    const tempId = newTempId();
    const optimistic: Receituario = { ...body, id: tempId, createdBy: currentUser?.id ?? '' };
    return createWithOptimism<Receituario>({
      entity: 'receituarios',
      url: `${API}/receituarios`,
      body,
      tempId,
      optimistic,
      setState: setReceituarios,
      finalize: (resData) => resData as Receituario,
      errorFallback: 'Error al registrar receituário.',
    });
  };

  const updateReceituario = async (updated: Receituario): Promise<void> => {
    const payload = {
      clinicName: updated.clinicName || null,
      clinicSecretaria: updated.clinicSecretaria || null,
      clinicSistema: updated.clinicSistema || null,
      clinicAddress: updated.clinicAddress || null,
      clinicPhone: updated.clinicPhone || null,
      clinicCnpj: updated.clinicCnpj || null,
      patientName: updated.patientName ? formatPatientName(updated.patientName) : null,
      patientId: updated.patientId ?? null,
      patientAge: updated.patientAge || null,
      patientAddress: updated.patientAddress || null,
      patientPhone: updated.patientPhone || null,
      date: updated.date || null,
      content: updated.content,
    };
    await mutateWithOptimism<Receituario>({
      entity: 'receituarios',
      url: `${API}/receituarios/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic: updated,
      setState: setReceituarios,
      errorFallback: 'Error al actualizar receituário.',
    });
  };

  const deleteReceituario = async (id: string): Promise<void> => {
    await deleteWithOptimism<Receituario>({
      entity: 'receituarios',
      url: `${API}/receituarios/${id}`,
      recordId: id,
      setState: setReceituarios,
      errorFallback: 'Error al eliminar receituário.',
    });
  };

  // ── Laudos (Laudo Pericial Médico por clínica) ───────────────────────────
  const addLaudo = async (data: Omit<Laudo, 'id' | 'createdBy'>): Promise<Laudo> => {
    const normalized = { ...data, patientName: formatPatientName(data.patientName) };
    const tempId = newTempId();
    const optimistic: Laudo = { ...normalized, id: tempId, createdBy: currentUser?.id ?? '' };
    return createWithOptimism<Laudo>({
      entity: 'laudos',
      url: `${API}/laudos`,
      body: normalized,
      tempId,
      optimistic,
      setState: setLaudos,
      finalize: (resData) => normalizePatientNameFields(resData) as Laudo,
      errorFallback: 'Error al registrar laudo.',
    });
  };

  const updateLaudo = async (updated: Laudo): Promise<void> => {
    const normalized = { ...updated, patientName: formatPatientName(updated.patientName) };
    const payload: Record<string, unknown> = { ...normalized };
    delete payload.id;
    delete payload.createdBy;
    await mutateWithOptimism<Laudo>({
      entity: 'laudos',
      url: `${API}/laudos/${updated.id}`,
      body: payload,
      recordId: updated.id,
      optimistic: normalized,
      setState: setLaudos,
      errorFallback: 'Error al actualizar laudo.',
    });
  };

  const deleteLaudo = async (id: string): Promise<void> => {
    await deleteWithOptimism<Laudo>({
      entity: 'laudos',
      url: `${API}/laudos/${id}`,
      recordId: id,
      setState: setLaudos,
      errorFallback: 'Error al eliminar laudo.',
    });
  };

  // ── Print isolation ──────────────────────────────────────────────────────
  // Cada sección (pedidos, recetas, encaminhamentos, atestados, fórmulas
  // infantis) imprime solo su propia plantilla. Además de limpiar el estado
  // de las otras, se marca en <body> cuál es el tipo activo
  // (`print-order|receta|encaminhamento|atestado|formula-leite`) y el CSS
  // solo revela el `.print-area` correspondiente — así un nodo obsoleto
  // jamás se imprime junto al actual.
  const setActivePrintTarget = (target: 'order' | 'receta' | 'encaminhamento' | 'atestado' | 'receta-especial' | 'formula-leite' | 'receituario' | 'laudo' | null) => {
    const body = document.body;
    body.classList.remove('print-order', 'print-receta', 'print-encaminhamento', 'print-atestado', 'print-receta-especial', 'print-formula-leite', 'print-receituario', 'print-laudo');
    if (target) body.classList.add(`print-${target}`);
  };

  // Precarga las imágenes del header de impresión para que la vista previa
  // se abra al instante y el logo nunca falte.
  useEffect(() => {
    [printCerebroImg, printMobiusImg].forEach(src => {
      const i = new Image();
      i.src = src;
    });
  }, []);

  // Espera a que React pinte la plantilla y a que sus imágenes terminen de
  // cargar — usado tanto por printAfterRender() (dispara window.print())
  // como por triggerSignAndPrint() (dispara una captura html2canvas en vez
  // de imprimir), que necesitan exactamente la misma espera.
  const waitForPrintAreaReady = (): Promise<void> => new Promise(resolve => {
    const run = () => {
      let done = false;
      const finish = () => { if (done) return; done = true; resolve(); };

      const pending = Array.from(document.querySelectorAll<HTMLImageElement>('.print-area img')).filter(img => !img.complete);
      if (pending.length === 0) { finish(); return; }

      let remaining = pending.length;
      const fallback = setTimeout(finish, 1500);
      const onDone = () => {
        remaining -= 1;
        if (remaining === 0) { clearTimeout(fallback); finish(); }
      };
      pending.forEach(img => {
        img.addEventListener('load', onDone, { once: true });
        img.addEventListener('error', onDone, { once: true });
      });
    };

    // La plantilla de impresión se carga de forma perezosa (lazy/Suspense,
    // ver App.tsx) — hay que esperar a que .print-area exista en el DOM
    // antes de revisar imágenes, si no la primera vez que se usa cada tipo
    // de documento en la sesión el chunk todavía no llegó y se imprime una
    // página vacía.
    const waitForPrintArea = (attemptsLeft: number) => {
      if (document.querySelector('.print-area') || attemptsLeft <= 0) {
        requestAnimationFrame(() => requestAnimationFrame(run));
        return;
      }
      requestAnimationFrame(() => waitForPrintArea(attemptsLeft - 1));
    };
    waitForPrintArea(300); // tope de seguridad ~5s a 60fps
  });

  // Espera a que React pinte la plantilla y a que sus imágenes terminen de cargar
  // antes de abrir el diálogo de impresión (evita vista previa vacía o sin logo).
  const printAfterRender = () => {
    void waitForPrintAreaReady().then(() => {
      try { window.focus(); } catch { /* noop */ }
      window.print();
    });
  };

  useEffect(() => {
    const clearPrintState = () => {
      setSelectedOrderForPrint(null);
      setSelectedRecetaForPrint(null);
      setSelectedEncaminhamentoForPrint(null);
      setSelectedAtestadoForPrint(null);
      setSelectedRecetaEspecialForPrint(null);
      setSelectedFormulaLeiteForPrint(null);
      setSelectedReceituarioForPrint(null);
      setSelectedLaudoForPrint(null);
      setRecetaPrintCopies(1);
      setActivePrintTarget(null);
    };
    window.addEventListener('afterprint', clearPrintState);
    return () => window.removeEventListener('afterprint', clearPrintState);
  }, []);

  const withClinicWatermark = async <T extends object>(
    record: T,
    clinicName?: string | null,
  ): Promise<PrintRecord<T>> => {
    if (!clinicName?.trim()) return record;
    try {
      const logo = await fetchClinicLogo(clinicName);
      return logo ? { ...record, printWatermark: logo } : record;
    } catch {
      // La impresión puede continuar cuando el logo no está disponible.
      return record;
    }
  };

  const triggerDirectPrintReceta = async (receta: Receta) => {
    setSelectedOrderForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedReceituarioForPrint(null);
    setOrderPendingPrintSelection(null);
    const branded = await withClinicWatermark(receta, receta.clinicName);
    setRecetaPrintCopies(receta.via2 ? 2 : 1);
    setSelectedRecetaForPrint(branded);
    setActivePrintTarget('receta');
    printAfterRender();
  };

  const triggerDirectPrintEncaminhamento = async (encaminhamento: Encaminhamento) => {
    setSelectedOrderForPrint(null);
    setSelectedRecetaForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedReceituarioForPrint(null);
    setOrderPendingPrintSelection(null);
    setSelectedEncaminhamentoForPrint(await withClinicWatermark(encaminhamento, encaminhamento.clinicName));
    setActivePrintTarget('encaminhamento');
    printAfterRender();
  };

  const triggerDirectPrintAtestado = async (atestado: Atestado) => {
    setSelectedOrderForPrint(null);
    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedReceituarioForPrint(null);
    setOrderPendingPrintSelection(null);
    setSelectedAtestadoForPrint(await withClinicWatermark(atestado, atestado.clinicName));
    setActivePrintTarget('atestado');
    printAfterRender();
  };

  const triggerDirectPrintRecetaEspecial = async (receta: RecetaEspecial) => {
    setSelectedOrderForPrint(null);
    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedReceituarioForPrint(null);
    setSelectedLaudoForPrint(null);
    setOrderPendingPrintSelection(null);

    // Resuelve el logo del membrete de la clínica ANTES de imprimir, para que
    // la plantilla lo pinte sincrónicamente (mismo criterio que el flujo de
    // firma, que pide info de verificación antes de capturar). Best-effort: si
    // no hay clínica o falla, imprime sin logo (cae al header del médico).
    const profile = findClinicProfile(clinicProfiles, receta.clinicName);
    let toPrint = {
      ...receta,
      clinicLogo: receta.clinicLogo || null,
      clinicAddress: receta.clinicAddress || profile?.address,
    };
    if (receta.clinicName) {
      try {
        const res = await fetch(`${API}/clinic-logo?name=${encodeURIComponent(receta.clinicName)}`, { headers: authHeaders() });
        if (res.ok) {
          const data = await res.json();
          toPrint = { ...toPrint, clinicLogo: data.logo || toPrint.clinicLogo };
        }
      } catch { /* sin logo: header del médico */ }
    }

    setRecetaPrintCopies(receta.via2 ? 2 : 1);
    setSelectedRecetaEspecialForPrint(toPrint);
    setActivePrintTarget('receta-especial');
    printAfterRender();
  };

  const triggerDirectPrintFormulaLeite = async (formulaLeite: FormulaLeite) => {
    setSelectedOrderForPrint(null);
    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedReceituarioForPrint(null);
    setOrderPendingPrintSelection(null);
    setSelectedFormulaLeiteForPrint(await withClinicWatermark(formulaLeite, formulaLeite.institutionName));
    setActivePrintTarget('formula-leite');
    printAfterRender();
  };

  const triggerDirectPrintReceituario = async (receituario: Receituario) => {
    setSelectedOrderForPrint(null);
    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedLaudoForPrint(null);
    setOrderPendingPrintSelection(null);
    setSelectedReceituarioForPrint(await withClinicWatermark(receituario, receituario.clinicName));
    setActivePrintTarget('receituario');
    printAfterRender();
  };

  const triggerDirectPrintLaudo = async (laudo: Laudo) => {
    setSelectedOrderForPrint(null);
    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedReceituarioForPrint(null);
    setOrderPendingPrintSelection(null);
    setSelectedLaudoForPrint(await withClinicWatermark(laudo, laudo.clinicName || laudo.templateId));
    setActivePrintTarget('laudo');
    printAfterRender();
  };

  const triggerDirectPrint = (order: Order) => {
    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedReceituarioForPrint(null);
    setSelectedLaudoForPrint(null);
    setOrderPendingPrintSelection(order);
  };

  const resolveOrderPrintHeader = async (order: Order, printMode: OrderPrintMode, header?: OrderPrintHeader): Promise<PrintRecord<Order>> => {
    let printClinicLogo: string | undefined;
    let clinicAddress = order.clinicAddress;
    const clinicName = order.clinicName?.trim();
    if (header === 'clinical' && clinicName && printMode !== 'justification') {
      const response = await fetch(API + "/clinic-logo?name=" + encodeURIComponent(clinicName), { headers: authHeaders() });
      if (!response.ok) throw new Error(i18n.t("order_header_logo_error"));
      const { logo } = await response.json();
      if (typeof logo === "string" && logo.trim()) {
        clinicAddress = clinicAddress?.trim() || findClinicProfile(clinicProfiles, clinicName)?.address;
        if (!clinicAddress?.trim()) throw new Error(i18n.t("order_header_missing_address"));
        printClinicLogo = logo;
      }
    }
    const printOrder = { ...order, clinicAddress, printClinicLogo };
    if (printClinicLogo) return { ...printOrder, printWatermark: printClinicLogo };
    if (printMode === 'justification') return printOrder;
    return withClinicWatermark(printOrder, clinicName);
  };

  const confirmPrintSelection = async (examIds: string[], printMode?: OrderPrintMode, header?: OrderPrintHeader) => {
    const pending = orderPendingPrintSelection;
    if (!pending) return;

    const mode: OrderPrintMode = printMode ?? pending.printMode ?? 'both';
    const printOrder = await resolveOrderPrintHeader(pending, mode, header);

    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedRecetaEspecialForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedReceituarioForPrint(null);
    setSelectedLaudoForPrint(null);
    setOrderPendingPrintSelection(null);

    // Persistir la elección para que las próximas reimpresiones la respeten.
    // No bloquea la impresión si falla: el PDF de esta vez ya la recibe.
    if (mode !== (pending.printMode ?? 'both')) {
      try { await updateOrder({ ...pending, printMode: mode }); }
      catch { /* la impresión no depende de que se guarde el modo */ }
    }

    setSelectedOrderForPrint({ ...printOrder, exams: examIds, printMode: mode });
    setActivePrintTarget('order');
    printAfterRender();
  };

  const cancelPrintSelection = () => setOrderPendingPrintSelection(null);

  // Descarga un PDF SIN firmar (sin llamar al servidor) de cualquiera de
  // los 5 documentos, capturando la plantilla real de impresión con
  // html2canvas — mismo mecanismo que triggerSignAndPrint(), pero sin el
  // paso de subir/firmar en el servidor: solo captura y descarga. Usado
  // por el botón "Enviar por WhatsApp" (ver New*.tsx): como wa.me no puede
  // adjuntar archivos automáticamente a un chat, se descarga el PDF a la
  // vez que se abre WhatsApp, para que el médico lo adjunte a mano.
  const triggerDownloadPdf = async (
    kind: 'order' | 'receta' | 'encaminhamento' | 'atestado' | 'formula-leite',
    record: Order | Receta | Encaminhamento | Atestado | FormulaLeite,
    filename: string
  ): Promise<void> => {
    setSelectedOrderForPrint(null);
    setSelectedRecetaForPrint(null);
    setSelectedEncaminhamentoForPrint(null);
    setSelectedAtestadoForPrint(null);
    setSelectedFormulaLeiteForPrint(null);
    setSelectedLaudoForPrint(null);
    setOrderPendingPrintSelection(null);

    if (kind === 'order') {
      setSelectedOrderForPrint(await withClinicWatermark(record as Order, (record as Order).clinicName));
    } else if (kind === 'receta') {
      setRecetaPrintCopies(1);
      setSelectedRecetaForPrint(await withClinicWatermark(record as Receta, (record as Receta).clinicName));
    } else if (kind === 'encaminhamento') {
      setSelectedEncaminhamentoForPrint(await withClinicWatermark(record as Encaminhamento, (record as Encaminhamento).clinicName));
    } else if (kind === 'atestado') {
      setSelectedAtestadoForPrint(await withClinicWatermark(record as Atestado, (record as Atestado).clinicName));
    } else {
      setSelectedFormulaLeiteForPrint(await withClinicWatermark(record as FormulaLeite, (record as FormulaLeite).institutionName));
    }

    document.body.classList.add(`capturing-${kind}`);
    try {
      await waitForPrintAreaReady();
      const { capturePrintAreaToPdf } = await import('../lib/pdfCapture');
      const { blob } = await capturePrintAreaToPdf(kind);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } finally {
      document.body.classList.remove(`capturing-${kind}`);
      setSelectedOrderForPrint(null);
      setSelectedRecetaForPrint(null);
      setSelectedEncaminhamentoForPrint(null);
      setSelectedAtestadoForPrint(null);
      setSelectedFormulaLeiteForPrint(null);
    }
  };

  // Pedidos y Recetas firman capturando la plantilla REAL de impresión con
  // html2canvas (en vez de reconstruir el diseño del lado del servidor con
  // TCPDF — ver src/lib/pdfCapture.ts y server-php/lib/signing.php para el
  // porqué). Selecciona el registro igual que triggerDirectPrint*/
  // confirmPrintSelection, pide el token de verificación (para el QR que
  // dibuja la propia plantilla), revela la plantilla fuera de pantalla
  // (`capturing-{kind}`), captura, y recién ahí sube el PDF para firmar.
  const triggerSignAndPrint = async (
    kind: 'order' | 'receta' | 'encaminhamento' | 'receituario',
    record: Order | Receta | Encaminhamento | Receituario,
    opts?: { examIds?: string[]; printMode?: OrderPrintMode; header?: OrderPrintHeader }
  ): Promise<void> => {
    // Todo el cuerpo (no solo la parte de red/captura) va dentro de este
    // try/finally: signPrintBusy tiene que resetearse pase lo que pase, para
    // que un throw temprano (antes de llegar al try interno de abajo) no
    // deje el overlay de "Firmando documento…" trabado para siempre
    // tapando toda la app (bug real: bloqueaba hasta el botón de firmar).
    if (signPrintBusy) return;
    setSignPrintBusy(true);
    try {
      // (Receituário ahora usa el flujo de captura estándar, igual que los
      // demás documentos con plantilla spec A4, para fidelidad visual.)

      setSelectedAtestadoForPrint(null);
      setSelectedFormulaLeiteForPrint(null);

      if (kind === 'order') {
        setSelectedRecetaForPrint(null);
        setSelectedEncaminhamentoForPrint(null);
        setSelectedReceituarioForPrint(null);
        const order = record as Order;
        const printMode = opts?.printMode ?? order.printMode ?? 'both';
        const printOrder = await resolveOrderPrintHeader(order, printMode, opts?.header);
        setOrderPendingPrintSelection(null);
        setSelectedOrderForPrint({
          ...printOrder,
          exams: opts?.examIds ?? order.exams,
          printMode,
        });
      } else if (kind === 'receta') {
        setSelectedOrderForPrint(null);
        setSelectedEncaminhamentoForPrint(null);
        setSelectedReceituarioForPrint(null);
        setSelectedRecetaForPrint(null);
      } else if (kind === 'encaminhamento') {
        setSelectedOrderForPrint(null);
        setSelectedRecetaForPrint(null);
        setSelectedReceituarioForPrint(null);
        setSelectedEncaminhamentoForPrint(null);
      } else {
        setSelectedOrderForPrint(null);
        setSelectedRecetaForPrint(null);
        setSelectedEncaminhamentoForPrint(null);
        setSelectedReceituarioForPrint(null);
      }
      setCaptureTarget(kind);

      const apiKind = kind === 'order' ? 'orders' : kind === 'receta' ? 'recetas' : kind === 'encaminhamento' ? 'encaminhamentos' : 'receituarios';

      try {
        // Se dispara en paralelo con fetchVerificationInfo/waitForPrintAreaReady
        // (en vez de esperar a este punto) para que la descarga del chunk
        // (html2canvas + jsPDF) se solape con esa espera de red en vez de
        // sumarse como latencia extra recién acá.
        const pdfCaptureModule = import('../lib/pdfCapture');

        const { token, qrContent, clinicLogo } = await fetchVerificationInfo(apiKind, record.id);
        if (kind === 'receta' || kind === 'receituario') {
          const clinicName = (record as Receta | Receituario).clinicName;
          const hasLogo = typeof clinicLogo === 'string' && Boolean(clinicLogo.trim());
          const logoNotConfigured = clinicLogo === null && !isClinicaDaCidade(clinicName);
          if (clinicName?.trim() && !hasLogo && !logoNotConfigured) {
            throw new Error(i18n.t('receta_sign_clinic_logo_error'));
          }
          if (kind === 'receta') {
            setRecetaPrintCopies((record as Receta).via2 ? 2 : 1);
            setSelectedRecetaForPrint({ ...(record as Receta), printWatermark: clinicLogo || undefined });
          } else {
            setSelectedReceituarioForPrint({ ...(record as Receituario), printWatermark: clinicLogo || undefined });
          }
        }
        if (kind === 'encaminhamento') {
          const enc = record as Encaminhamento;
          if (enc.templateId === 'neuroisbe' && enc.clinicName?.trim() && clinicLogo === undefined) {
            throw new Error(i18n.t('encaminhamento_clinic_logo_error'));
          }
          setSelectedEncaminhamentoForPrint({ ...enc, printWatermark: clinicLogo || undefined });
        }
        setVerificationQr(qrContent);
        setVerificationToken(token);

        document.body.classList.add(`capturing-${kind}`);
        await waitForPrintAreaReady();

        const { capturePrintAreaToPdf } = await pdfCaptureModule;
        const pages = Array.from(document.querySelectorAll(`.print-area-${kind} > div`));
        const clinicWatermarkEmbedded = pages.length > 0 && pages.every((page) => {
          const image = page.querySelector<HTMLImageElement>('.print-clinic-watermark img');
          return !!image && image.complete && image.naturalWidth > 0;
        });

        let captured: Awaited<ReturnType<typeof capturePrintAreaToPdf>>;
        try {
          const needsClinicHeader = kind === 'receta' || kind === 'receituario'
            || (kind === 'encaminhamento' && (record as Encaminhamento).templateId === 'neuroisbe');
          if (needsClinicHeader) {
            const headers = pages.map(page => page.querySelector<HTMLImageElement>(`[data-${kind}-clinic-logo]`));
            if (clinicLogo && (!headers.length || headers.some(image => !image || !image.complete || image.naturalWidth === 0))) {
              throw new Error(i18n.t(kind === 'encaminhamento' ? 'encaminhamento_clinic_logo_error' : 'receta_sign_clinic_logo_error'));
            }
          }
          captured = await capturePrintAreaToPdf(kind);
        } finally {
          document.body.classList.remove(`capturing-${kind}`);
          setVerificationQr(null);
          setVerificationToken(null);
          setCaptureTarget(null);
        }

        const signQuery: Record<string, string> = {
          contentHeights: captured.pageHeightsMm.map(h => h.toFixed(1)).join(','),
        };
        if (clinicWatermarkEmbedded) signQuery.clinicWatermark = 'embedded';
        if (captured.signaturePanels?.some(Boolean)) {
          signQuery.signaturePanels = JSON.stringify(captured.signaturePanels);
        }
        // El servidor necesita la lista ORDENADA de exámenes del pedido para
        // saber dónde intercalar los documentos especiales (Dinamômetro/
        // Estesiômetro/Equilíbrio, generados de cero con TCPDF) entre las
        // páginas capturadas de los demás exámenes — ver api/orders/signed-pdf.php.
        if (kind === 'order') {
          signQuery.examIds = (opts?.examIds ?? (record as Order).exams).join(',');
          signQuery.printMode = opts?.printMode ?? (record as Order).printMode ?? 'both';
        }
        const signedBlob = await uploadAndSignPdf(apiKind, record.id, captured.blob, signQuery);
        await printPdfBlob(signedBlob);
      } finally {
        setSelectedOrderForPrint(null);
        setSelectedRecetaForPrint(null);
        setSelectedEncaminhamentoForPrint(null);
        setSelectedReceituarioForPrint(null);
        setCaptureTarget(null);
        setVerificationQr(null);
        setVerificationToken(null);
        document.body.classList.remove('capturing-order', 'capturing-receta', 'capturing-encaminhamento', 'capturing-receituario');
      }
    } finally {
      setSignPrintBusy(false);
    }
  };

  const value = useMemo(() => ({
    currentView, setCurrentView,
    currentUser, setCurrentUser,
    patientHistory, openPatientHistory, draftReceituarioPatientId, setDraftReceituarioPatientId,
    recipeHistoryPatientId, setRecipeHistoryPatientId, fetchPatientRecetas, fetchPatientRecetasEspeciais,
    patients, searchPatients, findPatientMatches, orders, fetchOrdersPage, fetchDocumentPage, recetas, encaminhamentos, atestados, recetasEspeciais, sncrPoolStatus, formulaLeites, receituarios, laudos,
    exams: EXAMS,
    clinics,
    clinicProfiles,
    laudoClinics,
    customExamsCatalog, customExamFolders, saveCustomExamFolder, deleteCustomExamFolder, moveCustomExam,
    laudoConclusoesCatalog,
    medicationsCatalog,
    specialistsCatalog,
    loading,
    isOnline, isSyncing, pendingSyncCount,
    selectedOrderForPrint, setSelectedOrderForPrint,
    orderPendingPrintSelection, confirmPrintSelection, cancelPrintSelection,
    activeOrderForEdit, setActiveOrderForEdit,
    activeRecetaForEdit, setActiveRecetaForEdit,
    selectedRecetaForPrint, triggerDirectPrintReceta,
    recetaPrintCopies, setRecetaPrintCopies,
    activeEncaminhamentoForEdit, setActiveEncaminhamentoForEdit,
    selectedEncaminhamentoForPrint, triggerDirectPrintEncaminhamento,
    activeAtestadoForEdit, setActiveAtestadoForEdit,
    selectedAtestadoForPrint, triggerDirectPrintAtestado,
    activeRecetaEspecialForEdit, setActiveRecetaEspecialForEdit,
    recetaEspecialTemplate, setRecetaEspecialTemplate,
    selectedRecetaEspecialForPrint, triggerDirectPrintRecetaEspecial,
    activeFormulaLeiteForEdit, setActiveFormulaLeiteForEdit,
    selectedFormulaLeiteForPrint, triggerDirectPrintFormulaLeite,
    selectedReceituarioForPrint, triggerDirectPrintReceituario,
    activeReceituarioForEdit, setActiveReceituarioForEdit,
    selectedLaudoForPrint, triggerDirectPrintLaudo,
    activeLaudoForEdit, setActiveLaudoForEdit,
    addReceituario, updateReceituario, deleteReceituario,
    addLaudo, updateLaudo, deleteLaudo,
    activeEncProfile, setActiveEncProfile,
    lastClinicName, setLastClinicName,
    refreshPatients, refreshOrders, refreshRecetas, refreshEncaminhamentos, refreshAtestados, refreshRecetasEspeciais, refreshFormulaLeite, refreshReceituarios, refreshLaudos, refreshLaudoClinics, refreshSncrPoolStatus,
    addOrder, updateOrder, deleteOrder,
    addReceta, updateReceta, deleteReceta,
    addEncaminhamento, updateEncaminhamento, deleteEncaminhamento,
    addAtestado, updateAtestado, deleteAtestado,
    addRecetaEspecial, updateRecetaEspecial, deleteRecetaEspecial, requestSncrNumeros,
    addFormulaLeite, updateFormulaLeite, deleteFormulaLeite,
    addPatient, updatePatient, getLastKnownPatientPhone, getLastKnownPatientAddress, addCustomExam, deleteCustomExam,
    addLaudoConclusao, renameLaudoConclusao, deleteLaudoConclusao,
    addMedication, deleteMedication,
    addSpecialist, deleteSpecialist,
    addClinic, addRecetaClinic, saveLaudoClinicProfile,
    logout, triggerDirectPrint,
    captureTarget, verificationQr, verificationToken, triggerSignAndPrint, signPrintBusy, setSignPrintBusy,
    triggerDownloadPdf,
  }), [
    currentView, setCurrentView, currentUser, setCurrentUser,
    patientHistory, openPatientHistory, draftReceituarioPatientId, setDraftReceituarioPatientId,
    recipeHistoryPatientId, setRecipeHistoryPatientId, fetchPatientRecetas, fetchPatientRecetasEspeciais,
    patients, searchPatients, findPatientMatches, orders, fetchOrdersPage, fetchDocumentPage, recetas, encaminhamentos, atestados, recetasEspeciais, sncrPoolStatus, formulaLeites, receituarios, laudos,
    clinics, clinicProfiles, laudoClinics, customExamsCatalog, customExamFolders, laudoConclusoesCatalog, medicationsCatalog, specialistsCatalog, loading,
    isOnline, isSyncing, pendingSyncCount,
    selectedOrderForPrint, setSelectedOrderForPrint, orderPendingPrintSelection, confirmPrintSelection, cancelPrintSelection,
    activeOrderForEdit, setActiveOrderForEdit, activeRecetaForEdit, setActiveRecetaForEdit,
    selectedRecetaForPrint, triggerDirectPrintReceta, recetaPrintCopies, setRecetaPrintCopies,
    activeEncaminhamentoForEdit, setActiveEncaminhamentoForEdit, selectedEncaminhamentoForPrint, triggerDirectPrintEncaminhamento,
    activeAtestadoForEdit, setActiveAtestadoForEdit, selectedAtestadoForPrint, triggerDirectPrintAtestado,
    activeRecetaEspecialForEdit, setActiveRecetaEspecialForEdit, recetaEspecialTemplate, setRecetaEspecialTemplate, selectedRecetaEspecialForPrint, triggerDirectPrintRecetaEspecial,
    activeFormulaLeiteForEdit, setActiveFormulaLeiteForEdit, selectedFormulaLeiteForPrint, triggerDirectPrintFormulaLeite,
    selectedReceituarioForPrint, triggerDirectPrintReceituario, activeReceituarioForEdit, setActiveReceituarioForEdit,
    selectedLaudoForPrint, triggerDirectPrintLaudo, activeLaudoForEdit, setActiveLaudoForEdit,
    addReceituario, updateReceituario, deleteReceituario, addLaudo, updateLaudo, deleteLaudo,
    activeEncProfile, setActiveEncProfile, lastClinicName, setLastClinicName,
    refreshPatients, refreshOrders, refreshRecetas, refreshEncaminhamentos, refreshAtestados, refreshRecetasEspeciais, refreshFormulaLeite, refreshReceituarios, refreshLaudos, refreshLaudoClinics, refreshSncrPoolStatus,
    addOrder, updateOrder, deleteOrder, addReceta, updateReceta, deleteReceta,
    addEncaminhamento, updateEncaminhamento, deleteEncaminhamento, addAtestado, updateAtestado, deleteAtestado,
    addRecetaEspecial, updateRecetaEspecial, deleteRecetaEspecial, requestSncrNumeros,
    addFormulaLeite, updateFormulaLeite, deleteFormulaLeite,
    addPatient, updatePatient, getLastKnownPatientPhone, getLastKnownPatientAddress, addCustomExam, deleteCustomExam,
    addLaudoConclusao, renameLaudoConclusao, deleteLaudoConclusao,
    addMedication, deleteMedication, addSpecialist, deleteSpecialist,
    addClinic, addRecetaClinic, saveLaudoClinicProfile,
    logout, triggerDirectPrint,
    captureTarget, verificationQr, verificationToken, triggerSignAndPrint, signPrintBusy, setSignPrintBusy,
    triggerDownloadPdf,
  ]);

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- hook is colocated with its provider by design
export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within an AppProvider');
  return ctx;
};

