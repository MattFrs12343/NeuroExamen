import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cn } from '../lib/utils';
import type { CustomExam, CustomExamFolder } from '../types';

interface Props {
  selected: string[];
  onToggle: (id: string) => void;
  onDelete: (id: string) => Promise<void>;
}

export function CustomExamFolders({ selected, onToggle, onDelete }: Props) {
  const { t } = useTranslation();
  const { customExamsCatalog, customExamFolders, saveCustomExamFolder, deleteCustomExamFolder, moveCustomExam } = useApp();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<{ id?: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const folders = [...customExamFolders].sort((a, b) => a.name.localeCompare(b.name));
  const folderIds = new Set(folders.map(folder => folder.id));

  const mutate = async (action: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const renderExam = (exam: CustomExam) => (
    <div key={exam.id} className={cn(
      'rounded-xl border p-3 text-xs',
      selected.includes(exam.id) ? 'border-[#1E4A5C]/30 bg-[#1E4A5C]/8' : 'border-slate-200 bg-white'
    )}>
      <div className="flex items-start gap-2">
        <label className="flex min-w-0 flex-1 items-start gap-2 break-words font-medium">
          <input type="checkbox" checked={selected.includes(exam.id)} onChange={() => onToggle(exam.id)}
            className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#1E4A5C]" />
          <span className="min-w-0">{exam.name}</span>
        </label>
        <button type="button" onClick={() => void mutate(() => onDelete(exam.id))} disabled={busy}
          className="shrink-0 p-1 text-slate-500 hover:text-red-600" title={t('custom_exam_delete_title')}>
          <X size={12} />
        </button>
      </div>
      {folders.length > 0 && (
        <select aria-label={t('custom_exam_move_for', { name: exam.name })} value="" disabled={busy}
          onChange={e => {
            const destination = e.target.value;
            if (destination) void mutate(() => moveCustomExam(exam.id, destination === 'unfiled' ? null : destination));
          }}
          className="mt-2 w-full min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-slate-700">
          <option value="" disabled>{t('custom_exam_move')}</option>
          {exam.folderId && <option value="unfiled">{t('custom_exam_unfiled')}</option>}
          {folders.filter(folder => folder.id !== exam.folderId).map(folder => (
            <option key={folder.id} value={folder.id}>{folder.name}</option>
          ))}
        </select>
      )}
    </div>
  );

  const renderGroup = (folder: CustomExamFolder | null, exams: CustomExam[]) => {
    const id = folder?.id ?? 'unfiled';
    const name = folder?.name ?? t('custom_exam_unfiled');
    const open = !collapsed[id];
    return (
      <div key={id} className="rounded-xl border border-slate-200 p-2">
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" aria-expanded={open}
            onClick={() => setCollapsed(prev => ({ ...prev, [id]: open }))}
            className="flex min-w-0 flex-1 items-center gap-1.5 p-1.5 text-left text-xs font-semibold text-[#1E4A5C]">
            {open ? <ChevronDown size={14} className="shrink-0" /> : <ChevronRight size={14} className="shrink-0" />}
            <span className="min-w-0 break-words">{name}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5">{exams.length}</span>
          </button>
          {folder && (
            <div className="flex basis-full flex-wrap justify-end gap-1 text-xs sm:basis-auto">
              <button type="button" disabled={busy} className="p-1.5 text-[#1E4A5C]"
                onClick={() => setDraft(folder)}>{t('custom_exam_folder_rename')}</button>
              <button type="button" disabled={busy} className="p-1.5 text-red-700" onClick={() => {
                if (window.confirm(t('custom_exam_folder_confirm', { name }))) {
                  void mutate(async () => {
                    await deleteCustomExamFolder(id);
                    if (draft?.id === id) setDraft(null);
                    setCollapsed(prev => ({ ...prev, unfiled: false }));
                  });
                }
              }}>{t('custom_exam_folder_delete')}</button>
            </div>
          )}
        </div>
        {open && exams.length > 0 && <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">{exams.map(renderExam)}</div>}
      </div>
    );
  };

  const saveDraft = () => {
    if (!draft?.name.trim() || busy) return;
    void mutate(async () => {
      await saveCustomExamFolder(draft.name.trim(), draft.id);
      setDraft(null);
    });
  };

  return (
    <div className="space-y-2">
      <button type="button" disabled={busy} onClick={() => setDraft({ name: '' })}
        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#1E4A5C]">
        {t('custom_exam_folder_new')}
      </button>
      {draft && (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label={t('custom_exam_folder_name')} placeholder={t('custom_exam_folder_name')}
            value={draft.name} maxLength={120} disabled={busy}
            onChange={e => setDraft({ ...draft, name: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveDraft(); } }}
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
          <button type="button" disabled={busy || !draft.name.trim()} onClick={saveDraft}
            className="rounded-md bg-[#1E4A5C] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">{t('med_modal_save')}</button>
          <button type="button" disabled={busy} onClick={() => setDraft(null)}
            className="px-2 py-1.5 text-xs text-slate-700">{t('cancel')}</button>
        </div>
      )}
      {failed && <p role="alert" className="text-xs text-red-700">{t('custom_exam_folder_error')}</p>}
      {folders.map(folder => renderGroup(folder, customExamsCatalog.filter(exam => exam.folderId === folder.id)))}
      {renderGroup(null, customExamsCatalog.filter(exam => !exam.folderId || !folderIds.has(exam.folderId)))}
    </div>
  );
}
