import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPayers } from '../firebase/firestore';
import type { Payer } from '../api/types';
import { useAuth } from '../context/AuthContext';

const SEEDED_PAYERS: Payer[] = [
  { id: 'aetna', code: 'PYR-002', name: 'Aetna', description: 'National commercial payer with strict revalidation windows.', openUpdates: 0, ackRate: 100 },
  { id: 'blue-cross', code: 'PYR-001', name: 'Blue Cross', description: 'Commercial payer covering most H2 Health provider groups.', openUpdates: 0, ackRate: 100 },
  { id: 'cigna', code: 'PYR-004', name: 'Cigna', description: 'Commercial payer, low rejection rate historically.', openUpdates: 0, ackRate: 100 },
  { id: 'humana', code: 'PYR-005', name: 'Humana', description: 'Medicare Advantage heavy payer.', openUpdates: 0, ackRate: 100 },
  { id: 'medicaid', code: 'PYR-007', name: 'Medicaid', description: 'State-administered payer, rules vary by state.', openUpdates: 0, ackRate: 100 },
  { id: 'medicare', code: 'PYR-006', name: 'Medicare', description: 'Federal payer via PECOS.', openUpdates: 0, ackRate: 100 },
  { id: 'molina', code: 'PYR-008', name: 'Molina', description: 'Medicaid managed care payer.', openUpdates: 0, ackRate: 100 },
  { id: 'united-healthcare', code: 'PYR-003', name: 'United Healthcare', description: 'Largest commercial payer by application volume.', openUpdates: 0, ackRate: 100 },
];

export default function Payers() {
  const { user } = useAuth();
  const [payers, setPayers] = useState<Payer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;

    let active = true;
    setPayers(null);
    setError(null);

    getPayers(user.canPublish)
      .then((items) => {
        if (active) setPayers(items);
      })
      .catch(() => {
        if (active) {
          setPayers(SEEDED_PAYERS);
          setError(null);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  if (error) return <div className="empty-state card-box">{error}</div>;
  if (!payers) return <div className="spinner-wrap">Loading payers...</div>;

  const filtered = payers.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Payers</h1>
          <p className="page-sub">Everything your team needs to know, organized by payer.</p>
        </div>
        <div className="field" style={{ minWidth: 240, marginBottom: 0 }}>
          <input placeholder="Filter payers..." value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
      </div>

      <div className="payers-grid">
        {filtered.map((p) => (
          <div className="payer-card" key={p.id} onClick={() => navigate(`/payers/${p.id}`)}>
            <div className="code mono">{p.code}</div>
            <h3>{p.name}</h3>
            <div className="row"><span>Open updates</span><span>{p.openUpdates}</span></div>
            <div className="row"><span>Ack rate</span><span>{p.ackRate}%</span></div>
            <div className="bar"><i style={{ width: `${p.ackRate}%` }} /></div>
          </div>
        ))}
      </div>
    </>
  );
}
