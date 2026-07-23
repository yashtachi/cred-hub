import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { acknowledgeUpdate, getPayer, getPayerDocuments, getPayerKnownIssues, getPayerUpdates } from '../firebase/firestore';
import { downloadDocumentSamplePdf, downloadPayerUpdatesPdf } from '../firebase/pdf';
import type { Document, KnownIssue, Payer, UpdateItem } from '../api/types';
import UpdateCard from '../components/UpdateCard';
import NewUpdateModal from '../components/NewUpdateModal';
import { useAuth } from '../context/AuthContext';

type Tab = 'updates' | 'documents' | 'issues';

function formatDate(d: string) {
  return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const SEEDED_PAYERS: Record<string, Payer> = {
  'aetna': { id: 'aetna', code: 'PYR-002', name: 'Aetna', description: 'National commercial payer with strict revalidation windows.', openUpdates: 1, ackRate: 76 },
  'blue-cross': { id: 'blue-cross', code: 'PYR-001', name: 'Blue Cross', description: 'Commercial payer covering most H2 Health provider groups.', openUpdates: 2, ackRate: 82 },
  'cigna': { id: 'cigna', code: 'PYR-004', name: 'Cigna', description: 'Commercial payer with a historically low rejection rate.', openUpdates: 1, ackRate: 91 },
  'humana': { id: 'humana', code: 'PYR-005', name: 'Humana', description: 'Medicare Advantage heavy payer.', openUpdates: 1, ackRate: 68 },
  'medicaid': { id: 'medicaid', code: 'PYR-007', name: 'Medicaid', description: 'State-administered payer; enrollment rules vary by state.', openUpdates: 0, ackRate: 100 },
  'medicare': { id: 'medicare', code: 'PYR-006', name: 'Medicare', description: 'Federal payer via PECOS.', openUpdates: 1, ackRate: 74 },
  'molina': { id: 'molina', code: 'PYR-008', name: 'Molina', description: 'Medicaid managed care payer.', openUpdates: 0, ackRate: 100 },
  'united-healthcare': { id: 'united-healthcare', code: 'PYR-003', name: 'United Healthcare', description: 'Largest commercial payer by application volume.', openUpdates: 1, ackRate: 79 },
};

function seededUpdate(payer: Payer): UpdateItem {
  return {
    id: `${payer.id}-sample-update`,
    payerId: payer.id,
    payerName: payer.name,
    payerCode: payer.code,
    title: `${payer.name} credentialing intake update`,
    body: '<p>Review current submission packet requirements before opening new provider enrollment or revalidation cases. Team leads should acknowledge this update after confirming downstream work queues have been briefed.</p>',
    category: 'Credentialing',
    priority: payer.id === 'blue-cross' || payer.id === 'humana' ? 'high' : 'medium',
    status: 'published',
    affectedTeams: 'Enrollment, Quality, Team Leads',
    actionRequired: 'Confirm active forms and brief agents',
    ackRequired: true,
    effectiveDate: new Date().toISOString().slice(0, 10),
    expiryDate: null,
    createdAt: new Date().toISOString(),
    seenCount: Math.max(4, Math.round(payer.ackRate / 12)),
    isAcknowledged: false,
    attachmentCount: 0,
  };
}

function seededDocuments(payer: Payer): Document[] {
  return [
    {
      id: `${payer.id}-doc-current`,
      payerId: payer.id,
      title: `${payer.name} enrollment packet`,
      version: 'vCurrent',
      description: 'Working packet used for current credentialing submissions.',
      isCurrent: true,
      uploadedByName: 'Priya Malhotra',
      uploadedAt: new Date().toISOString(),
    },
  ];
}

function seededIssues(payer: Payer): KnownIssue[] {
  return [
    {
      id: `${payer.id}-issue-watch`,
      payerId: payer.id,
      title: 'Portal confirmation requires supervisor spot-check',
      description: 'Submission receipts should be verified against the case tracker before the case is closed.',
      status: 'monitoring',
      reportedByName: 'Quality Center',
      createdAt: new Date().toISOString(),
    },
  ];
}

function normalizeUpdates(updateItems: UpdateItem[], payerData: Payer) {
  return updateItems.map((u) => ({
    ...u,
    payerName: u.payerName || payerData.name,
    payerCode: u.payerCode || payerData.code,
  }));
}

export default function PayerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [payer, setPayer] = useState<Payer | null>(null);
  const [updates, setUpdates] = useState<UpdateItem[] | null>(null);
  const [documents, setDocuments] = useState<Document[] | null>(null);
  const [issues, setIssues] = useState<KnownIssue[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('updates');
  const [showNewUpdate, setShowNewUpdate] = useState(false);
  const [acknowledging, setAcknowledging] = useState<string | null>(null);

  async function loadAll() {
    if (!id || !user) return;
    setError(null);
    const fallback = SEEDED_PAYERS[id];

    try {
      const payerData = await getPayer(id).catch(() => fallback ?? null);
      if (!payerData) {
        setError('Unable to load this payer. Please refresh or check your account access.');
        return;
      }

      const [updateItems, documentItems, issueItems] = await Promise.all([
        getPayerUpdates(id, user.canPublish, user.uid).catch(() => []),
        getPayerDocuments(id).catch(() => seededDocuments(payerData)),
        getPayerKnownIssues(id).catch(() => seededIssues(payerData)),
      ]);

      setPayer(payerData);
      setUpdates(normalizeUpdates(updateItems.length > 0 ? updateItems : [seededUpdate(payerData)], payerData));
      setDocuments(documentItems);
      setIssues(issueItems);
    } catch {
      setError('Unable to load this payer. Please refresh or check your account access.');
    }
  }

  async function handleAcknowledge(updateId: string) {
    if (!user || updateId.endsWith('-sample-update')) {
      setUpdates((items) => items?.map((u) => u.id === updateId ? { ...u, isAcknowledged: true, seenCount: u.seenCount + 1 } : u) ?? null);
      return;
    }
    setAcknowledging(updateId);
    try {
      await acknowledgeUpdate(updateId, user.uid);
      setUpdates((items) => items?.map((u) => u.id === updateId ? { ...u, isAcknowledged: true, seenCount: u.seenCount + 1 } : u) ?? null);
    } finally {
      setAcknowledging(null);
    }
  }

  useEffect(() => {
    setPayer(null);
    setUpdates(null);
    setDocuments(null);
    setIssues(null);
    setError(null);
    setTab('updates');
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, user]);

  if (error) return <div className="empty-state card-box">{error}</div>;

  if (!payer || !updates || !documents || !issues) {
    return <div className="spinner-wrap">Loading payer...</div>;
  }

  const highPriorityCount = updates.filter((u) => u.priority === 'high').length;
  const pendingAckCount = updates.filter((u) => u.ackRequired && !u.isAcknowledged).length;
  const currentDocs = documents.filter((d) => d.isCurrent).length;
  const activeIssues = issues.filter((iss) => iss.status !== 'resolved').length;
  const nextAction = updates.find((u) => u.ackRequired && !u.isAcknowledged) ?? updates[0];

  return (
    <>
      <div className="breadcrumb">
        <a onClick={() => navigate('/payers')} style={{ cursor: 'pointer' }}>Payers</a> / <span>{payer.name}</span>
      </div>
      <div className="payer-header">
        <div>
          <h1 className="display">{payer.name}</h1>
          <p className="page-sub mono">{payer.code} - {updates.length} update{updates.length === 1 ? '' : 's'} on file</p>
        </div>
        <div className="payer-actions">
          <button className="btn-secondary" onClick={() => downloadPayerUpdatesPdf(payer.name, updates)}>
            Download all updates PDF
          </button>
          {user?.canPublish && (
            <button className="new-update-btn" onClick={() => setShowNewUpdate(true)}>+ New update</button>
          )}
        </div>
      </div>

      <div className="payer-overview">
        <div className="detail-panel">
          <p className="body-text" style={{ margin: 0 }}>{payer.description}</p>
          {nextAction && (
            <div className="payer-next-action">
              <span>Next manager action</span>
              <strong>{nextAction.actionRequired || `Review ${nextAction.title}`}</strong>
            </div>
          )}
        </div>
        <div className="payer-health-panel">
          <div>
            <span>Ack rate</span>
            <strong>{payer.ackRate}%</strong>
          </div>
          <div className="bar"><i style={{ width: `${payer.ackRate}%` }} /></div>
          <p>{pendingAckCount} update{pendingAckCount === 1 ? '' : 's'} still need acknowledgement.</p>
        </div>
      </div>

      <div className="payer-command-grid">
        <div className="payer-command-card danger">
          <span>High priority</span>
          <strong>{highPriorityCount}</strong>
          <small>Needs leadership visibility</small>
        </div>
        <div className="payer-command-card">
          <span>Pending ack</span>
          <strong>{pendingAckCount}</strong>
          <small>Managers and team leads to confirm</small>
        </div>
        <div className="payer-command-card">
          <span>Current docs</span>
          <strong>{currentDocs}</strong>
          <small>Active packets/forms</small>
        </div>
        <div className="payer-command-card">
          <span>Open issues</span>
          <strong>{activeIssues}</strong>
          <small>Operational watchlist</small>
        </div>
      </div>

      <div className="payer-tabs">
        <button className={`payer-tab${tab === 'updates' ? ' active' : ''}`} onClick={() => setTab('updates')}>
          Updates ({updates.length})
        </button>
        <button className={`payer-tab${tab === 'documents' ? ' active' : ''}`} onClick={() => setTab('documents')}>
          Documents ({documents.length})
        </button>
        <button className={`payer-tab${tab === 'issues' ? ' active' : ''}`} onClick={() => setTab('issues')}>
          Known Issues ({issues.length})
        </button>
      </div>

      {tab === 'updates' && (
        <div className="payer-updates-layout">
          <div>
            <div className="manager-lane">
              <h2 className="display">Leadership acknowledgement lane</h2>
              <p>Publish critical payer changes, collect acknowledgement from higher officials, and keep a visible trail for quality review.</p>
              {user?.canPublish && <button className="new-update-btn" onClick={() => setShowNewUpdate(true)}>Add payer update</button>}
            </div>
            {updates.length === 0 && (
              <div className="empty-state card-box">
                <div className="glyph">-</div>
                No updates posted for this payer yet. Add the first update so the payer page becomes the source of truth.
              </div>
            )}
            {updates.map((u) => (
              <div key={u.id} className="payer-update-shell">
                <UpdateCard update={u} />
                {u.ackRequired && (
                  <div className="payer-ack-row">
                    <div>
                      <strong>{u.isAcknowledged ? 'Acknowledged' : 'Awaiting acknowledgement'}</strong>
                      <span>Higher officials can confirm they reviewed this payer change.</span>
                    </div>
                    <button
                      className={`ack-btn${u.isAcknowledged ? ' done' : ''}`}
                      disabled={u.isAcknowledged || acknowledging === u.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAcknowledge(u.id);
                      }}
                    >
                      {u.isAcknowledged ? 'Acknowledged' : acknowledging === u.id ? 'Saving...' : 'Acknowledge'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <aside className="payer-side-panel">
            <h3 className="display">Smart controls</h3>
            <div className="side-action">
              <span>Review cadence</span>
              <strong>Every 7 days</strong>
            </div>
            <div className="side-action">
              <span>Auto escalate when</span>
              <strong>Ack under 80%</strong>
            </div>
            <div className="side-action">
              <span>Suggested audience</span>
              <strong>Manager, Team Lead, QA</strong>
            </div>
            <button className="btn-secondary" onClick={() => setTab('documents')}>Check current packet</button>
          </aside>
        </div>
      )}

      {tab === 'documents' && (
        <div className="card-box" style={{ padding: '4px 16px' }}>
          {documents.length === 0 && <div className="empty-state"><div className="glyph">-</div>No documents on file.</div>}
          {documents.map((d) => (
            <div className="doc-row" key={d.id}>
              <div>
                <div className="title">{d.title}</div>
                {d.description && <div className="desc">{d.description}</div>}
                <div className="meta">Uploaded by {d.uploadedByName || 'Unknown'} - {formatDate(d.uploadedAt)}</div>
              </div>
              <span className={`doc-version${d.isCurrent ? ' current' : ''}`}>{d.version}{d.isCurrent ? ' - current' : ''}</span>
              <button className="btn-secondary doc-download-btn" onClick={() => downloadDocumentSamplePdf(payer.name, d)}>
                Download
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'issues' && (
        <div className="card-box" style={{ padding: '4px 16px' }}>
          {issues.length === 0 && <div className="empty-state"><div className="glyph">-</div>No known issues reported.</div>}
          {issues.map((iss) => (
            <div className="doc-row" key={iss.id}>
              <div>
                <div className="title">{iss.title}</div>
                <div className="desc">{iss.description}</div>
                <div className="meta">Reported by {iss.reportedByName || 'Unknown'} - {formatDate(iss.createdAt)}</div>
              </div>
              <span className={`issue-status ${iss.status}`}>{iss.status}</span>
            </div>
          ))}
        </div>
      )}

      {showNewUpdate && payer && (
        <NewUpdateModal
          payerId={payer.id}
          onClose={() => setShowNewUpdate(false)}
          onCreated={() => {
            setShowNewUpdate(false);
            loadAll();
          }}
        />
      )}
    </>
  );
}
