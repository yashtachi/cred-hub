import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { acknowledgeUpdate, getUpdate, postComment, publishUpdate } from '../firebase/firestore';
import { downloadUpdatePdf } from '../firebase/pdf';
import type { UpdateDetail as UpdateDetailType } from '../api/types';
import { useAuth } from '../context/AuthContext';

function formatDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function UpdateDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [update, setUpdate] = useState<UpdateDetailType | null>(null);
  const [ackChecked, setAckChecked] = useState(false);
  const [acking, setAcking] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [commentBody, setCommentBody] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!id || !user) return;
    setUpdate(null);
    getUpdate(id, user.uid).then(setUpdate);
  }, [id, user]);

  async function handleAck() {
    if (!id || !ackChecked || !user) return;
    setAcking(true);
    try {
      await acknowledgeUpdate(id, user.uid);
      const fresh = await getUpdate(id, user.uid);
      setUpdate(fresh);
    } finally {
      setAcking(false);
    }
  }

  async function handlePublish() {
    if (!id || !user) return;
    setPublishing(true);
    try {
      const fresh = await publishUpdate(id, user.uid);
      setUpdate(fresh);
    } finally {
      setPublishing(false);
    }
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !commentBody.trim() || !user) return;
    setPosting(true);
    try {
      await postComment(id, commentBody.trim(), user.displayName, user.role, user.initials);
      setCommentBody('');
      const fresh = await getUpdate(id, user.uid);
      setUpdate(fresh);
    } finally {
      setPosting(false);
    }
  }

  if (!update) return <div className="spinner-wrap">Loading update…</div>;

  const seenPct = update.totalMembers ? Math.round((update.seenCount / update.totalMembers) * 100) : 0;

  return (
    <>
      <div className="breadcrumb">
        <a onClick={() => navigate(`/payers/${update.payerId}`)} style={{ cursor: 'pointer' }}>{update.payerName}</a> / <span>Update</span>
      </div>

      <div className="detail-panel">
        <div className="top-row" style={{ marginBottom: 10, justifyContent: 'space-between' }}>
          <div className="top-row" style={{ marginBottom: 0 }}>
            <span className={`priority-tag priority-${update.priority}`}>
              {update.priority === 'high' ? 'High priority' : update.priority === 'medium' ? 'Medium priority' : 'Low priority'}
            </span>
            {update.category && <span className="payer-chip">{update.category}</span>}
            {update.status === 'draft' && <span className="draft-badge">Draft</span>}
          </div>
          <button className="btn-secondary" onClick={() => downloadUpdatePdf(update)}>Download PDF</button>
        </div>
        <h3 className="dt">{update.title}</h3>
        {update.createdByName && (
          <p className="page-sub" style={{ marginTop: -8, marginBottom: 14 }}>Posted by {update.createdByName}</p>
        )}
        <div className="rich-content" dangerouslySetInnerHTML={{ __html: update.body }} />

        {update.attachments.length > 0 && (
          <>
            <div className="section-title" style={{ margin: '20px 0 4px 0' }}>
              <h2 style={{ fontSize: 12 }}>Supporting Evidence ({update.attachments.length})</h2>
            </div>
            <div className="attachments-section">
              {update.attachments.map((a) => (
                <a key={a.id} className="attachment-card" href={a.fileUrl} target="_blank" rel="noreferrer">
                  {a.isImage ? (
                    <img src={a.fileUrl} alt={a.filename} />
                  ) : (
                    <div className="file-box">📄</div>
                  )}
                  <div className="fname">{a.filename}</div>
                </a>
              ))}
            </div>
          </>
        )}

        <div className="impact-matrix-block">
          <div className="head">
            <span>Impact Matrix</span>
            <span>{update.supersedesTitle ? `Supersedes: ${update.supersedesTitle}` : 'New update'}</span>
          </div>
          <div className="grid">
            <div className="cell"><div className="l">Affected teams</div><div className="v">{update.affectedTeams || '—'}</div></div>
            <div className="cell"><div className="l">Effective from</div><div className="v red">{formatDate(update.effectiveDate)}</div></div>
            <div className="cell"><div className="l">Priority</div><div className={`v ${update.priority === 'high' ? 'red' : ''}`}>{update.priority}</div></div>
            <div className="cell"><div className="l">Ack required</div><div className="v">{update.ackRequired ? 'Yes' : 'No'}</div></div>
          </div>
        </div>

        {update.status === 'draft' && user?.canPublish && (
          <div className="ack-box">
            <label>This update is still a draft — only publish-capable roles can see it.</label>
            <button className="ack-btn" disabled={publishing} onClick={handlePublish}>
              {publishing ? 'Publishing…' : 'Publish now'}
            </button>
          </div>
        )}

        {update.ackRequired && update.status === 'published' && (
          <div className="ack-box">
            {update.isAcknowledged ? (
              <>
                <label style={{ color: 'var(--accent)', fontWeight: 600 }}>✓ You've acknowledged this update.</label>
                <button className="ack-btn done" disabled>Acknowledged</button>
              </>
            ) : (
              <>
                <label>
                  <input type="checkbox" checked={ackChecked} onChange={(e) => setAckChecked(e.target.checked)} />
                  I have read and understood this update.
                </label>
                <button className="ack-btn" disabled={!ackChecked || acking} onClick={handleAck}>
                  {acking ? 'Saving…' : 'Acknowledge'}
                </button>
              </>
            )}
          </div>
        )}

        <div className="section-title" style={{ margin: '22px 0 8px 0' }}>
          <h2 style={{ fontSize: 12 }}>Read receipts — {update.seenCount} of {update.totalMembers} seen</h2>
        </div>
        <div className="rr-bar"><i style={{ width: `${seenPct}%` }} /></div>
        <div className="rr-list">
          {update.readBy.map((r, i) => <span className="rr-chip" key={`r${i}`}>✔ {r.name}</span>)}
          {update.notReadBy.map((r, i) => <span className="rr-chip no" key={`n${i}`}>✕ {r.name}</span>)}
        </div>

        <div className="section-title" style={{ marginTop: 28 }}>
          <h2 style={{ fontSize: 12 }}>Discussion ({update.comments.length})</h2>
        </div>
        {update.comments.map((c) => (
          <div className="comment" key={c.id}>
            <div className="avatar">{c.authorInitials}</div>
            <div>
              <span className="who">{c.authorName}<span className="role-tag">{c.authorRole.replace('_', ' ')}</span></span>
              <div className="txt">{c.body}</div>
            </div>
          </div>
        ))}
        <form className="comment-form" onSubmit={handleComment}>
          <textarea
            placeholder="Add a comment…"
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            rows={1}
          />
          <button disabled={!commentBody.trim() || posting}>{posting ? 'Posting…' : 'Post'}</button>
        </form>
      </div>
    </>
  );
}
