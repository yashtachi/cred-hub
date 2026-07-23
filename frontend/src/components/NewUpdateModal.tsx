import { useRef, useState } from 'react';
import { createUpdate, uploadAttachments } from '../firebase/firestore';
import { useAuth } from '../context/AuthContext';
import type { NewUpdatePayload } from '../api/types';

interface Props {
  payerId: string;
  onClose: () => void;
  onCreated: () => void;
}

interface PendingFile {
  file: File;
  previewUrl: string | null;
}

function isImageFile(file: File) {
  return file.type.startsWith('image/');
}

export default function NewUpdateModal({ payerId, onClose, onCreated }: Props) {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [affectedTeams, setAffectedTeams] = useState('');
  const [actionRequired, setActionRequired] = useState('');
  const [ackRequired, setAckRequired] = useState(true);
  const [effectiveDate, setEffectiveDate] = useState('');
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [saving, setSaving] = useState<'draft' | 'publish' | null>(null);
  const [error, setError] = useState('');
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function exec(command: string) {
    document.execCommand(command, false);
    editorRef.current?.focus();
  }

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const next = files.map((file) => ({
      file,
      previewUrl: isImageFile(file) ? URL.createObjectURL(file) : null,
    }));
    setPendingFiles((prev) => [...prev, ...next]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function removeFile(index: number) {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(status: 'draft' | 'published') {
    if (!user) return;
    const body = editorRef.current?.innerHTML.trim() ?? '';
    const plainText = editorRef.current?.innerText.trim() ?? '';
    if (!title.trim() || !plainText) {
      setError('Please add a title and some description before saving.');
      return;
    }
    setSaving(status === 'draft' ? 'draft' : 'publish');
    setError('');
    const payload: NewUpdatePayload = {
      payerId,
      title: title.trim(),
      body,
      category: category.trim(),
      priority,
      status,
      affectedTeams: affectedTeams.trim(),
      actionRequired: actionRequired.trim(),
      ackRequired,
      effectiveDate: effectiveDate || null,
    };
    try {
      const created = await createUpdate(payload, user.uid, user.displayName);
      if (pendingFiles.length > 0) {
        try {
          await uploadAttachments(created.id, pendingFiles.map((p) => p.file), user.uid, user.displayName);
        } catch {
          // The update itself saved fine — only the attachment upload failed (most likely
          // because Firebase Storage hasn't been set up yet, e.g. Blaze plan not enabled).
          window.alert(
            'The update saved, but attachments could not be uploaded. This usually means Firebase ' +
            "Storage isn't set up yet on this project — you can add attachments later once it is."
          );
        }
      }
      onCreated();
    } catch {
      setError('Could not save this update. Please check the fields and try again.');
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 className="display">New payer update</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {error && <div className="login-error">{error}</div>}

        <div className="field">
          <label>Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </div>

        <div className="field">
          <label>Description</label>
          <div className="editor-toolbar">
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('bold')}><b>B</b></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('italic')}><i>I</i></button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertUnorderedList')}>• List</button>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertOrderedList')}>1. List</button>
          </div>
          <div
            ref={editorRef}
            className="rich-editor"
            contentEditable
            suppressContentEditableWarning
            data-placeholder="Describe the update in detail…"
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label>Category</label>
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Application" />
          </div>
          <div className="field">
            <label>Priority</label>
            <select value={priority} onChange={(e) => setPriority(e.target.value as 'high' | 'medium' | 'low')}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Affected teams</label>
            <input value={affectedTeams} onChange={(e) => setAffectedTeams(e.target.value)} placeholder="Agent, Quality" />
          </div>
          <div className="field">
            <label>Effective date</label>
            <input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Action required</label>
          <input value={actionRequired} onChange={(e) => setActionRequired(e.target.value)} placeholder="e.g. Use new form for all submissions" />
        </div>
        <div className="field" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input type="checkbox" id="ackreq" checked={ackRequired} onChange={(e) => setAckRequired(e.target.checked)} style={{ width: 16, height: 16 }} />
          <label htmlFor="ackreq" style={{ margin: 0 }}>Require team acknowledgement</label>
        </div>

        <div className="field">
          <label>Supporting evidence (screenshots, PDFs, Word docs)</label>
          <button type="button" className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
            + Attach files
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.doc,.docx"
            style={{ display: 'none' }}
            onChange={handleFilesSelected}
          />
          {pendingFiles.length > 0 && (
            <div className="attach-preview-grid">
              {pendingFiles.map((pf, i) => (
                <div className="attach-preview-item" key={i}>
                  {pf.previewUrl ? (
                    <img src={pf.previewUrl} alt={pf.file.name} />
                  ) : (
                    <div className="attach-file-icon">📄</div>
                  )}
                  <div className="attach-filename">{pf.file.name}</div>
                  <button type="button" className="attach-remove" onClick={() => removeFile(i)}>✕</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-secondary" disabled={saving !== null} onClick={() => handleSubmit('draft')}>
            {saving === 'draft' ? 'Saving…' : 'Save as draft'}
          </button>
          <button type="button" className="ack-btn" disabled={saving !== null} onClick={() => handleSubmit('published')}>
            {saving === 'publish' ? 'Publishing…' : 'Publish update'}
          </button>
        </div>
      </div>
    </div>
  );
}
