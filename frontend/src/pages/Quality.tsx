import { useEffect, useState } from 'react';
import {
  getBestPractices, getChecklistItems, getFAQs, getQualityRules, getRepositoryDocuments, getTrainingMaterials,
} from '../firebase/firestore';
import type {
  BestPractice, FAQ, QualityRule, RepositoryDocument, ReviewChecklistItem, TrainingMaterial,
} from '../api/types';

type Tab = 'guidelines' | 'checklist' | 'samples' | 'errors' | 'practices' | 'faqs' | 'training';

const TABS: { key: Tab; label: string }[] = [
  { key: 'guidelines', label: 'Quality Guidelines' },
  { key: 'checklist', label: 'Review Checklist' },
  { key: 'samples', label: 'Sample Approved Documents' },
  { key: 'errors', label: 'Common Errors' },
  { key: 'practices', label: 'Best Practices' },
  { key: 'faqs', label: 'Quality FAQs' },
  { key: 'training', label: 'Training Materials' },
];

export default function Quality() {
  const [rules, setRules] = useState<QualityRule[] | null>(null);
  const [checklist, setChecklist] = useState<ReviewChecklistItem[] | null>(null);
  const [samples, setSamples] = useState<RepositoryDocument[] | null>(null);
  const [practices, setPractices] = useState<BestPractice[] | null>(null);
  const [faqs, setFaqs] = useState<FAQ[] | null>(null);
  const [training, setTraining] = useState<TrainingMaterial[] | null>(null);
  const [tab, setTab] = useState<Tab>('guidelines');
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);

  useEffect(() => {
    getQualityRules().then(setRules);
    getChecklistItems().then(setChecklist);
    getRepositoryDocuments('quality_sample').then(setSamples);
    getBestPractices().then(setPractices);
    getFAQs('quality').then((data) => {
      setFaqs(data);
      if (data.length) setOpenFaqId(data[0].id);
    });
    getTrainingMaterials().then(setTraining);
  }, []);

  if (!rules || !checklist || !samples || !practices || !faqs || !training) {
    return <div className="spinner-wrap">Loading Quality Center…</div>;
  }

  const standard = rules.filter((r) => !r.isCommonError);
  const common = rules.filter((r) => r.isCommonError);

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">Quality Center</h1>
          <p className="page-sub">Guidelines, checklists, and training to keep review standards consistent.</p>
        </div>
      </div>

      <div className="section-tabs">
        {TABS.map((t) => (
          <button key={t.key} className={`section-tab${tab === t.key ? ' active' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'guidelines' && standard.map((r) => (
        <div className="rule-card" key={r.id}>
          <div className="rule-num">{r.code}</div>
          <div><h4>{r.title}</h4><p>{r.description}</p></div>
        </div>
      ))}

      {tab === 'checklist' && (
        <div className="card-box" style={{ padding: '4px 16px' }}>
          {checklist.map((c) => (
            <div className="checklist-item" key={c.id}>
              <span className="box" />
              {c.text}
            </div>
          ))}
        </div>
      )}

      {tab === 'samples' && (
        <div className="card-box" style={{ padding: '4px 16px' }}>
          {samples.length === 0 && <div className="empty-state"><div className="glyph">—</div>No sample documents yet.</div>}
          {samples.map((d) => (
            <div className="doc-row" key={d.id}>
              <div>
                <div className="title">{d.title}</div>
                {d.description && <div className="desc">{d.description}</div>}
              </div>
              {d.isSample ? <span className="sample-badge">Sample · no file yet</span> : (
                <a href={d.fileUrl ?? '#'} target="_blank" rel="noreferrer" className="doc-version current">Download</a>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'errors' && common.map((r) => (
        <div className="rule-card" key={r.id}>
          <div className="rule-num">✕</div>
          <div><h4>{r.title}</h4><p>{r.description}</p></div>
        </div>
      ))}

      {tab === 'practices' && practices.map((p) => (
        <div className="rule-card" key={p.id}>
          <div className="rule-num">✓</div>
          <div><h4>{p.title}</h4><p>{p.description}</p></div>
        </div>
      ))}

      {tab === 'faqs' && (
        <div className="card-box" style={{ padding: '4px 16px' }}>
          {faqs.map((f) => {
            const isOpen = openFaqId === f.id;
            return (
              <div className="faq-item" key={f.id}>
                <div className="faq-q" onClick={() => setOpenFaqId(isOpen ? null : f.id)}>
                  {f.question}
                  <span className={`chev${isOpen ? ' open' : ''}`}>⌄</span>
                </div>
                {isOpen && <div className="faq-a">{f.answer}</div>}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'training' && training.map((t) => (
        <div className="rule-card" key={t.id}>
          <div className="rule-num">▶</div>
          <div>
            <h4>{t.title}</h4>
            {t.description && <p>{t.description}</p>}
            {t.url && <a className="training-link" href={t.url} target="_blank" rel="noreferrer">Open material →</a>}
          </div>
        </div>
      ))}
    </>
  );
}
