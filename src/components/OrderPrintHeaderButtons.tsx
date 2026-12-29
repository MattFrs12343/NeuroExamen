import { useTranslation } from 'react-i18next';
import type { OrderPrintHeader } from '../types';
import { Button } from './ui/button';

const STORAGE_KEY = 'neuro_order_print_header';

export function readOrderPrintHeader(): OrderPrintHeader {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'clinical' ? 'clinical' : 'private';
  } catch {
    return 'private';
  }
}

export function rememberOrderPrintHeader(header: OrderPrintHeader) {
  try { localStorage.setItem(STORAGE_KEY, header); } catch { /* storage unavailable */ }
}

interface Props {
  header: OrderPrintHeader;
  clinicName?: string;
  onChange: (header: OrderPrintHeader) => void;
}

export function OrderPrintHeaderButtons({ header, clinicName, onChange }: Props) {
  const { t } = useTranslation();
  const selected = clinicName?.trim() ? header : 'private';

  return (
    <div className="space-y-2" role="group" aria-label={t('order_header_title')}>
      <p className="text-xs font-semibold text-slate-600">{t('order_header_title')}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant={selected === 'private' ? 'default' : 'outline'}
          aria-pressed={selected === 'private'} onClick={() => onChange('private')}>
          {t('order_header_private')}
        </Button>
        <Button type="button" variant={selected === 'clinical' ? 'default' : 'outline'}
          aria-pressed={selected === 'clinical'} disabled={!clinicName?.trim()} onClick={() => onChange('clinical')}>
          {t('order_header_clinical')}
        </Button>
      </div>
      {selected === 'clinical' && <p className="text-xs text-slate-600">{clinicName}</p>}
    </div>
  );
}
