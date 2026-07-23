import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDashboard } from '../firebase/firestore';
import type { Dashboard } from '../api/types';
import { useAuth } from '../context/AuthContext';
import UpdateCard from '../components/UpdateCard';

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

export default function Home() {
  const { user } = useAuth();
  const [data, setData] = useState<Dashboard | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    getDashboard(user.uid, user.canPublish).then(setData);
  }, [user]);

  const firstName = user?.displayName?.split(' ')[0] ?? '';
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  if (!data) return <div className="spinner-wrap">Loading dashboard…</div>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Good morning, {firstName}</h1>
          <p className="page-sub">
            {today} — {data.pendingAck} update{data.pendingAck === 1 ? '' : 's'} need{data.pendingAck === 1 ? 's' : ''} your acknowledgement
          </p>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-card flag"><div className="n">{data.newUpdates}</div><div className="l">New payer updates</div></div>
        <div className="stat-card"><div className="n">{data.announcements}</div><div className="l">Management announcements</div></div>
        <div className="stat-card flag"><div className="n">{data.pendingAck}</div><div className="l">Process changes pending ack</div></div>
        <div className="stat-card"><div className="n">{data.teamAckRate}%</div><div className="l">Team acknowledgement rate</div></div>
      </div>

      <div className="section-title">
        <h2>Needs your attention</h2>
        <a className="see-all" onClick={() => navigate('/payers')}>View all payers →</a>
      </div>
      {data.needsAttention.length === 0 && (
        <div className="empty-state card-box">
          <div className="glyph">✓</div>
          Nothing pending acknowledgement right now.
        </div>
      )}
      {data.needsAttention.map((u) => <UpdateCard key={u.id} update={u} />)}

      <div className="section-title">
        <h2>Recent activity</h2>
      </div>
      <div className="card-box">
        {data.recentActivity.map((u) => (
          <div className="simple-row" key={u.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/updates/${u.id}`)}>
            <div className="left">
              <span className={`dot ${u.priority === 'high' ? 'high' : u.priority === 'medium' ? 'medium' : ''}`} />
              {u.payerName} — {u.title}
            </div>
            <div className="right">{timeAgo(u.createdAt)}</div>
          </div>
        ))}
      </div>
    </>
  );
}
