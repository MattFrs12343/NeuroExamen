import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/button';

interface Props {
  loading: boolean;
  failed: boolean;
  retry: () => void;
  hasItems: boolean;
  children: ReactNode;
}

export function DocumentPageStatus({ loading, failed, retry, hasItems, children }: Props) {
  const { t } = useTranslation();

  return (
    <>
      {failed && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-950">
          <span>{t('document_list_load_error')}</span>
          <Button type="button" variant="ghost" onClick={retry}>{t('ord_page_retry')}</Button>
        </div>
      )}
      {loading && !hasItems && (
        <p role="status" className="py-12 text-center text-sm text-slate-600">{t('loading')}</p>
      )}
      {(hasItems || (!loading && !failed)) && children}
    </>
  );
}
