import { useEffect, useState } from 'react';
import { getAnnouncements } from '../firebase/firestore';
import type { Announcement as AnnouncementType } from '../api/types';

function formatDate(d: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function Announcements() {
  const [items, setItems] = useState<AnnouncementType[] | null>(null);

  useEffect(() => {
    getAnnouncements().then(setItems);
  }, []);

  if (!items) return <div className="spinner-wrap">Loading…</div>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Announcements</h1>
          <p className="page-sub">Notices from management.</p>
        </div>
      </div>
      {items.length === 0 && (
        <div className="empty-state card-box">
          <div className="glyph">—</div>
          No announcements yet.
        </div>
      )}
      {items.map((a) => (
        <div className="update-card single" key={a.id}>
          <div className="update-main">
            <div className="top-row">
              <span className="payer-chip">Management</span>
              <span className={`priority-tag priority-${a.priority}`}>{a.category || a.priority}</span>
            </div>
            <h3>{a.title}</h3>
            <p>{a.body}</p>
            <div className="meta-row">
              <span>Posted by <b>{a.authorName || 'Ops Admin'}</b></span>
              <span className="mono">{formatDate(a.createdAt)}</span>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
