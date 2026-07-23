import { useNavigate } from 'react-router-dom';
import type { UpdateItem } from '../api/types';

function formatDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function stripHtml(html: string) {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div.textContent || div.innerText || '';
}

export default function UpdateCard({ update }: { update: UpdateItem }) {
  const navigate = useNavigate();
  const plainBody = stripHtml(update.body);

  return (
    <div className="update-card" onClick={() => navigate(`/updates/${update.id}`)}>
      <div className="update-main">
        <div className="top-row">
          <span className="payer-chip">{update.payerName}</span>
          <span className={`priority-tag priority-${update.priority}`}>
            {update.priority === 'high' ? 'High priority' : update.priority === 'medium' ? 'Medium' : 'Low'}
          </span>
          {update.status === 'draft' && <span className="draft-badge">Draft</span>}
          {update.isAcknowledged && <span className="priority-tag priority-low">Acknowledged</span>}
        </div>
        <h3>{update.title}</h3>
        <p>{plainBody.slice(0, 180)}{plainBody.length > 180 ? '…' : ''}</p>
        <div className="meta-row">
          <span className="mono">Effective {formatDate(update.effectiveDate)}</span>
          <span>{update.seenCount} seen</span>
          {update.attachmentCount > 0 && <span>📎 {update.attachmentCount}</span>}
        </div>
      </div>
      <div className="impact-stamp">
        <div className="eyebrow">Impact matrix</div>
        <div className="row"><span>Affected</span><b>{update.affectedTeams || '—'}</b></div>
        <div className="row"><span>Action</span><b>{update.actionRequired || '—'}</b></div>
        <div className="row"><span>Ack required</span><b>{update.ackRequired ? 'Yes' : 'No'}</b></div>
      </div>
    </div>
  );
}
