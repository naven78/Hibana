'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, FileUp, History } from 'lucide-react';
import { useDisplayLanguage } from '@/shared/hooks/generic/useDisplayLanguage';
import {
  createProgressBackup,
  parseProgressBackup,
  readSavedSessions,
  restoreProgressBackup,
  type ProgressBackupFile,
  type SavedSession,
} from '@/features/Progress/lib/progressBackupFile';

function saveFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const dateStamp = () => new Date().toISOString().slice(0, 10);
const actionStyle = 'inline-flex cursor-pointer items-center gap-2 rounded-lg border border-(--border-color) px-3 py-2 text-sm font-medium hover:bg-(--border-color) disabled:opacity-50';

export default function ProgressFiles() {
  const vi = useDisplayLanguage() === 'vi';
  const input = useRef<HTMLInputElement>(null);
  const [sessions, setSessions] = useState<SavedSession[]>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<ProgressBackupFile>();

  useEffect(() => {
    let active = true;
    void readSavedSessions()
      .then(value => { if (active) setSessions(value); })
      .catch(() => { if (active) setMessage(vi ? 'Không đọc được lịch sử.' : 'Could not read session history.'); });
    return () => { active = false; };
  }, [vi]);

  async function exportBackup() {
    setBusy(true);
    try {
      const data = await createProgressBackup();
      saveFile('hibana-progress-' + dateStamp() + '.json', JSON.stringify(data, null, 2), 'application/json');
      setMessage(vi ? 'Đã tải file sao lưu.' : 'Backup downloaded.');
    } catch {
      setMessage(vi ? 'Không tạo được file sao lưu.' : 'Could not create a backup.');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    if (!sessions?.length) return;
    const header = 'ended_at,dojo,session_type,duration_seconds,correct,wrong,accuracy_percent';
    const rows = sessions.map(({ endedAt, dojoType, sessionType, durationMs, summary }) =>
      [new Date(endedAt).toISOString(), dojoType, sessionType, Math.round(durationMs / 1000),
        summary.correct, summary.wrong, (summary.accuracy * 100).toFixed(1)].join(','),
    );
    saveFile('hibana-sessions-' + dateStamp() + '.csv', '\uFEFF' + [header, ...rows].join('\r\n'), 'text/csv;charset=utf-8');
    setMessage(vi ? 'Đã tải báo cáo CSV.' : 'CSV report downloaded.');
  }

  async function inspectFile(file: File) {
    setPending(undefined);
    try {
      setPending(parseProgressBackup(JSON.parse(await file.text())));
      setMessage('');
    } catch {
      setMessage(vi ? 'File sao lưu không hợp lệ.' : 'Invalid progress backup file.');
    }
  }

  async function restore() {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreProgressBackup(pending);
      window.location.reload();
    } catch {
      setMessage(vi ? 'Không khôi phục được bản sao lưu.' : 'Could not restore the backup.');
      setBusy(false);
    }
  }

  return (
    <section className='flex flex-col gap-5 rounded-xl border border-(--border-color) bg-(--card-color) p-4 sm:p-5'>
      <div>
        <h2 className='flex items-center gap-2 text-lg font-semibold'><History size={20} />{vi ? 'Lịch sử và sao lưu tiến độ' : 'Session history and backup'}</h2>
        <div className='mt-3 flex flex-wrap gap-2'>
          <button type='button' className={actionStyle} onClick={() => void exportBackup()} disabled={busy}><Download size={16} />{vi ? 'Sao lưu JSON' : 'Download JSON backup'}</button>
          <button type='button' className={actionStyle} onClick={exportCsv} disabled={!sessions?.length || busy}><Download size={16} />{vi ? 'Xuất lịch sử CSV' : 'Export sessions CSV'}</button>
          <button type='button' className={actionStyle} disabled={busy} onClick={() => input.current?.click()}><FileUp size={16} />{vi ? 'Chọn file khôi phục' : 'Choose backup file'}</button>
          <input ref={input} type='file' accept='.json,application/json' hidden onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void inspectFile(file);
          }} />
        </div>
        {message && <p role='status' className='mt-2 text-sm'>{message}</p>}
        {pending && (
          <div className='mt-3 rounded-lg border border-(--border-color) p-3'>
            <p className='text-sm'>{vi ? 'Khôi phục sẽ thay thế tiến độ hiện tại trên trình duyệt này.' : 'Restoring will replace the current progress in this browser.'}</p>
            <div className='mt-2 flex flex-wrap gap-2'>
              <button type='button' className={actionStyle} disabled={busy} onClick={() => void restore()}>{vi ? 'Xác nhận khôi phục' : 'Confirm restore'}</button>
              <button type='button' className={actionStyle} disabled={busy} onClick={() => setPending(undefined)}>{vi ? 'Hủy' : 'Cancel'}</button>
            </div>
          </div>
        )}
      </div>
      {sessions && (
        <div>
          <h3 className='font-semibold'>{vi ? 'Buổi học gần đây' : 'Recent sessions'}</h3>
          {sessions.length === 0 ? <p className='mt-2 text-sm text-(--secondary-color)'>{vi ? 'Chưa có buổi học đã lưu.' : 'No saved sessions yet.'}</p> : (
            <ul className='mt-2 divide-y divide-(--border-color)'>
              {sessions.slice(0, 5).map((entry, index) => (
                <li key={index} className='flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm'>
                  <span className='capitalize'>{vi && entry.dojoType === 'vocabulary' ? 'Từ vựng' : entry.dojoType} · {entry.gameMode}</span>
                  <span>{entry.summary.correct}/{entry.summary.correct + entry.summary.wrong} · {Math.round(entry.summary.accuracy * 100)}%</span>
                  <time dateTime={new Date(entry.endedAt).toISOString()} className='text-(--secondary-color)'>
                    {new Date(entry.endedAt).toLocaleDateString(vi ? 'vi-VN' : 'en')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
