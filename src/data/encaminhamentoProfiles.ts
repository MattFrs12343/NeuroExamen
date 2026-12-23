import NeuroCerebroImg from '../assets/print-neurocerebro.webp';
import NeuroMobiusImg from '../assets/print-neuomobius.webp';
import CerebroImg from '../assets/cerebro.svg';

// ── Perfiles de documento de la sección Encaminhamentos ─────────────────────
// Cada clínica es un "tema" completo: identidad en el UI de la sección y en la
// plantilla de impresión. Todo lo que varía por clínica vive aquí.

export type EncProfileKey = 'neuromobius' | 'neuroisbe';

export interface EncProfile {
  key: EncProfileKey;
  label: string;
  // UI de la sección
  primary: string;
  primaryDark: string;
  primaryMid: string;
  // Plantilla de impresión
  printDark: string;
  printPrimary: string;
  printPrimaryMid: string;
  printSurface: string;
  printSurfaceBorder: string;
  printLine: string;
  printBody: string;
  printSecondary: string;
  printMuted: string;
  printQrDark: string;
  printHeaderVariant: 'flat' | 'gradient';
  // Degradado del encabezado y de la onda del footer
  gradientFrom: string;
  gradientMid: string;
  gradientTo: string;
  /** Emblema principal del encabezado (izquierda). */
  mainLogo: string;
  /** Logotipo institucional que algunos perfiles muestran a la derecha. */
  logo: string;
  logoAlt: string;
  /** Muestra contactos (teléfono/email) y QR en el pie de impresión. */
  footerContacts: boolean;
  /** Muestra el logotipo secundario a la derecha del encabezado. */
  headerRightLogo: boolean;
  headerSpecialties: string[];
  phone: string;
  email: string;
  whatsappUrl: string;
}

const CONTACTS = {
  phone: '(11) 96860-6652',
  email: 'neuromobiusclinic@gmail.com',
  whatsappUrl: 'https://wa.me/5511968606652',
};

const SPECIALTIES = [
  'NEUROLOGIA',
  'PSIQUIATRIA',
  'NEUROPEDIATRIA',
  'PSIQUIATRIA DA INFÂNCIA E ADOLESCÊNCIA',
];

export const DEFAULT_ENC_PROFILE: EncProfileKey = 'neuromobius';

export const ENC_PROFILES: Record<EncProfileKey, EncProfile> = {
  // NeuroMobius: diseño original tal cual producción
  neuromobius: {
    key: 'neuromobius',
    label: 'NeuroMobius',
    primary: '#5146B8',
    primaryDark: '#4A3FA8',
    primaryMid: '#9C93D8',
    printDark: '#4A3FA8',
    printPrimary: '#5146B8',
    printPrimaryMid: '#9C93D8',
    printSurface: '#F4F2FB',
    printSurfaceBorder: '#DFDBF2',
    printLine: '#E3E1EC',
    printBody: '#26262F',
    printSecondary: '#6E6E85',
    printMuted: '#A0A0B4',
    printQrDark: '#9C93D8',
    printHeaderVariant: 'flat',
    gradientFrom: '#5146B8',
    gradientMid: '#9C93D8',
    gradientTo: '#F4F2FB',
    mainLogo: NeuroCerebroImg,
    logo: NeuroMobiusImg,
    logoAlt: 'NeuroMobius',
    footerContacts: true,
    headerRightLogo: true,
    headerSpecialties: SPECIALTIES,
    ...CONTACTS,
  },
  // NeuroIsbe: nuevo diseño (especificación documentación)
  neuroisbe: {
    key: 'neuroisbe',
    label: 'Encaminhamento Médico',
    primary: '#1E4A5C',
    primaryDark: '#163848',
    primaryMid: '#4F5A68',
    printDark: '#1E4A5C',
    printPrimary: '#1E4A5C',
    printPrimaryMid: '#4F5A68',
    printSurface: '#F4F6F8',
    printSurfaceBorder: '#D5DAE1',
    printLine: '#E3E7EC',
    printBody: '#141A22',
    printSecondary: '#4F5A68',
    printMuted: '#767676',
    printQrDark: '#1E4A5C',
    printHeaderVariant: 'flat',
    gradientFrom: '#1E4A5C',
    gradientMid: '#4F5A68',
    gradientTo: '#F4F6F8',
    mainLogo: CerebroImg,
    logo: NeuroMobiusImg,
    logoAlt: 'Encaminhamento Médico',
    footerContacts: false,
    headerRightLogo: false,
    headerSpecialties: SPECIALTIES,
    ...CONTACTS,
  },
};

export const getEncProfile = (templateId?: string | null): EncProfile =>
  templateId === 'neuroisbe' ? ENC_PROFILES.neuroisbe : ENC_PROFILES.neuromobius;

export const ENC_PROFILE_KEYS = Object.keys(ENC_PROFILES) as EncProfileKey[];

// Convierte #RRGGBB + alpha a un rgba() usable en estilos inline.
export const withAlpha = (hex: string, alpha: number): string => {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

// Clases Tailwind literales por perfil (Tailwind solo genera las que ve escritas
// en el código, por eso se componen strings completos por clínica).
export const encUi = (profileKey: EncProfileKey) => {
  const purple = profileKey === 'neuromobius';
  return {
    iconBox: purple ? 'bg-[#5146B8]/8 border border-[#5146B8]/15' : 'bg-[#1E4A5C]/8 border border-[#1E4A5C]/15',
    iconCls: purple ? 'text-[#5146B8]' : 'text-[#1E4A5C]',
    solidBtn: purple ? 'bg-[#5146B8] hover:bg-[#4A3FA8]' : 'bg-[#1E4A5C] hover:bg-[#163848]',
    solidBadge: purple ? 'bg-[#5146B8]' : 'bg-[#1E4A5C]',
    checkedOption: purple
      ? 'bg-[#5146B8]/8 border-[#5146B8]/30 text-[#5146B8]'
      : 'bg-[#1E4A5C]/8 border-[#1E4A5C]/30 text-[#1E4A5C]',
    accentInput: purple ? 'accent-[#5146B8]' : 'accent-[#1E4A5C]',
    focusBorder: purple ? 'focus:border-[#5146B8]/50' : 'focus:border-[#1E4A5C]/50',
    avatar: purple ? 'bg-[#5146B8]/10 text-[#5146B8]' : 'bg-[#1E4A5C]/10 text-[#1E4A5C]',
    dot: purple ? 'bg-[#5146B8]' : 'bg-[#1E4A5C]',
    hoverIcon: purple ? 'hover:text-[#5146B8] hover:bg-[#5146B8]/8' : 'hover:text-[#1E4A5C] hover:bg-[#1E4A5C]/8',
    pageActive: purple ? 'bg-[#5146B8] text-white border-[#5146B8]' : 'bg-[#1E4A5C] text-white border-[#1E4A5C]',
  };
};
