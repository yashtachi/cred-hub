import { useEffect, useState } from 'react';
import { getProcessSteps } from '../firebase/firestore';
import type { ProcessStep } from '../api/types';

export default function Process() {
  const [steps, setSteps] = useState<ProcessStep[] | null>(null);

  useEffect(() => {
    getProcessSteps().then(setSteps);
  }, []);

  if (!steps) return <div className="spinner-wrap">Loading…</div>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="display">General Process</h1>
          <p className="page-sub">Standard operating procedures for enrollment and credentialing.</p>
        </div>
      </div>
      {steps.map((s) => (
        <div className="rule-card" key={s.id}>
          <div className="rule-num">{s.code}</div>
          <div>
            <h4>{s.title}</h4>
            <p>{s.description}</p>
          </div>
        </div>
      ))}
    </>
  );
}
