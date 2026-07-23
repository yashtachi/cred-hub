import { useEffect, useState } from 'react';
import { getFAQs } from '../firebase/firestore';
import type { FAQ as FAQType } from '../api/types';

export default function FAQ() {
  const [faqs, setFaqs] = useState<FAQType[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    getFAQs('general').then((data) => {
      setFaqs(data);
      if (data.length) setOpenId(data[0].id);
    });
  }, []);

  if (!faqs) return <div className="spinner-wrap">Loading…</div>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">FAQs</h1>
          <p className="page-sub">Answers to the questions Leads get asked most.</p>
        </div>
      </div>
      <div className="card-box" style={{ padding: '4px 16px' }}>
        {faqs.map((f) => {
          const isOpen = openId === f.id;
          return (
            <div className="faq-item" key={f.id}>
              <div className="faq-q" onClick={() => setOpenId(isOpen ? null : f.id)}>
                {f.question}
                <span className={`chev${isOpen ? ' open' : ''}`}>⌄</span>
              </div>
              {isOpen && <div className="faq-a">{f.answer}</div>}
            </div>
          );
        })}
      </div>
    </>
  );
}
