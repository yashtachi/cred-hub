import { useEffect, useState } from 'react';
import { getRepositoryDocuments } from '../firebase/firestore';
import type { RepositoryCategory, RepositoryDocument } from '../api/types';

const CATEGORIES: { key: RepositoryCategory | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'process', label: 'Process Documents' },
  { key: 'payer_forms', label: 'Payer Forms' },
  { key: 'reference', label: 'Reference Files' },
  { key: 'templates', label: 'Templates' },
  { key: 'quality_sample', label: 'Sample Approved Documents' },
];

function formatDate(d: string) {
  return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function Repository() {
  const [docs, setDocs] = useState<RepositoryDocument[] | null>(null);
  const [active, setActive] = useState<RepositoryCategory | 'all'>('all');

  useEffect(() => {
    getRepositoryDocuments().then(setDocs);
  }, []);

  if (!docs) return <div className="spinner-wrap">Loading documents…</div>;

  const filtered = active === 'all' ? docs : docs.filter((d) => d.category === active);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Documents Repository</h1>
          <p className="page-sub">Payer forms, process guides, templates, and reference documents in one place.</p>
        </div>
      </div>

      <div className="section-tabs">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            className={`section-tab${active === c.key ? ' active' : ''}`}
            onClick={() => setActive(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="card-box" style={{ padding: '4px 16px' }}>
        {filtered.length === 0 && (
          <div className="empty-state"><div className="glyph">—</div>No documents in this category yet.</div>
        )}
        {filtered.map((d) => (
          <div className="doc-row" key={d.id}>
            <div>
              <div className="title">{d.title}</div>
              {d.description && <div className="desc">{d.description}</div>}
              <div className="meta">
                {d.categoryLabel} · Added by {d.uploadedByName || 'Unknown'} · {formatDate(d.uploadedAt)}
              </div>
            </div>
            {d.isSample ? (
              <span className="sample-badge">Sample · no file yet</span>
            ) : (
              <a href={d.fileUrl ?? '#'} target="_blank" rel="noreferrer" className="doc-version current">Download</a>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
