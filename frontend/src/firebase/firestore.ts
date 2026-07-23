import {
  addDoc, collection, doc, getCountFromServer, getDoc, getDocs,
  query, serverTimestamp, setDoc, Timestamp, updateDoc, where,
  type QueryConstraint,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './config';
import { DEFAULT_ORG_ID } from './auth';
import type {
  Announcement, Attachment, BestPractice, Comment, Dashboard, Document, FAQ, KnownIssue,
  NewUpdatePayload, Payer, ProcessStep, QualityRule, RepositoryCategory, RepositoryDocument,
  ReviewChecklistItem, TrainingMaterial, UpdateDetail, UpdateItem,
} from '../api/types';

const CATEGORY_LABELS: Record<RepositoryCategory, string> = {
  process: 'Process Documents',
  payer_forms: 'Payer Forms',
  reference: 'Reference Files',
  templates: 'Templates',
  quality_sample: 'Sample Approved Documents',
};

const PAYER_FALLBACKS: Record<string, { code: string; name: string; description: string }> = {
  'aetna': { code: 'PYR-002', name: 'Aetna', description: 'National commercial payer with strict revalidation windows.' },
  'blue-cross': { code: 'PYR-001', name: 'Blue Cross', description: 'Commercial payer covering most H2 Health provider groups.' },
  'cigna': { code: 'PYR-004', name: 'Cigna', description: 'Commercial payer with a historically low rejection rate.' },
  'humana': { code: 'PYR-005', name: 'Humana', description: 'Medicare Advantage heavy payer.' },
  'medicaid': { code: 'PYR-007', name: 'Medicaid', description: 'State-administered payer; enrollment rules vary by state.' },
  'medicare': { code: 'PYR-006', name: 'Medicare', description: 'Federal payer via PECOS.' },
  'molina': { code: 'PYR-008', name: 'Molina', description: 'Medicaid managed care payer.' },
  'united-healthcare': { code: 'PYR-003', name: 'United Healthcare', description: 'Largest commercial payer by application volume.' },
};

function tsToIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return null;
}

// ---------------------------------------------------------------- Payers ---

function visibleUpdateConstraints(canPublish: boolean): QueryConstraint[] {
  return canPublish ? [] : [where('status', '==', 'published')];
}

function visibleOrgUpdateConstraints(canPublish: boolean): QueryConstraint[] {
  return [where('organizationId', '==', DEFAULT_ORG_ID), ...visibleUpdateConstraints(canPublish)];
}

export async function getPayers(canPublish: boolean): Promise<Payer[]> {
  const snap = await getDocs(query(collection(db, 'payers'), where('organizationId', '==', DEFAULT_ORG_ID)));
  const payers = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
  payers.sort((a, b) => a.name.localeCompare(b.name));

  const totalMembersSnap = await getCountFromServer(
    query(collection(db, 'profiles'), where('organizationId', '==', DEFAULT_ORG_ID))
  );
  const totalMembers = totalMembersSnap.data().count || 1;

  const results: Payer[] = [];
  for (const p of payers) {
    const updatesSnap = await getDocs(
      query(
        collection(db, 'updates'),
        ...visibleOrgUpdateConstraints(canPublish),
        where('payerId', '==', p.id),
        where('ackRequired', '==', true)
      )
    );
    let totalAcks = 0;
    for (const u of updatesSnap.docs) {
      const c = await getCountFromServer(collection(db, 'updates', u.id, 'acknowledgements'));
      totalAcks += c.data().count;
    }
    const totalPossible = updatesSnap.size * totalMembers;
    const ackRate = totalPossible ? Math.round((totalAcks / totalPossible) * 100) : 100;
    results.push({
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description ?? '',
      openUpdates: updatesSnap.size,
      ackRate,
    });
  }
  return results;
}

export async function getPayer(id: string): Promise<Payer> {
  const snap = await getDoc(doc(db, 'payers', id));
  const data = snap.data() as any;
  const fallback = PAYER_FALLBACKS[id];
  if (!data && !fallback) throw new Error(`Payer ${id} was not found`);
  return {
    id: snap.id,
    code: data?.code ?? fallback.code,
    name: data?.name ?? fallback.name,
    description: data?.description ?? fallback.description,
    openUpdates: 0,
    ackRate: 100,
  };
}

async function toUpdateItem(id: string, data: any, currentUid: string): Promise<UpdateItem> {
  const seenCount = (await getCountFromServer(collection(db, 'updates', id, 'readReceipts'))).data().count;
  const ackSnap = await getDoc(doc(db, 'updates', id, 'acknowledgements', currentUid));
  const attachmentCount = (await getCountFromServer(collection(db, 'updates', id, 'attachments'))).data().count;
  return {
    id,
    payerId: data.payerId,
    payerName: data.payerName,
    payerCode: data.payerCode,
    title: data.title,
    body: data.body,
    category: data.category ?? '',
    priority: data.priority,
    status: data.status ?? 'published',
    affectedTeams: data.affectedTeams ?? '',
    actionRequired: data.actionRequired ?? '',
    ackRequired: !!data.ackRequired,
    effectiveDate: data.effectiveDate ?? null,
    expiryDate: data.expiryDate ?? null,
    createdAt: tsToIso(data.createdAt) ?? new Date().toISOString(),
    seenCount,
    isAcknowledged: ackSnap.exists(),
    attachmentCount,
  };
}

export async function getPayerUpdates(payerId: string, canPublish: boolean, currentUid: string): Promise<UpdateItem[]> {
  const snap = await getDocs(
    query(collection(db, 'updates'), ...visibleOrgUpdateConstraints(canPublish), where('payerId', '==', payerId))
  );
  const docs = snap.docs;
  const items = await Promise.all(docs.map((d) => toUpdateItem(d.id, d.data(), currentUid)));
  items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return items;
}

export async function getUpdate(id: string, currentUid: string): Promise<UpdateDetail> {
  const ref2 = doc(db, 'updates', id);
  const snap = await getDoc(ref2);
  const data = snap.data() as any;

  // Mark as read (get_or_create semantics)
  const rrRef = doc(db, 'updates', id, 'readReceipts', currentUid);
  const rrSnap = await getDoc(rrRef);
  if (!rrSnap.exists()) {
    await setDoc(rrRef, { viewedAt: serverTimestamp() });
  }

  const base = await toUpdateItem(id, data, currentUid);

  const commentsSnap = await getDocs(collection(db, 'updates', id, 'comments'));
  const comments: Comment[] = commentsSnap.docs
    .map((c) => {
      const cd = c.data() as any;
      return {
        id: c.id,
        body: cd.body,
        createdAt: tsToIso(cd.createdAt) ?? new Date().toISOString(),
        authorName: cd.authorName,
        authorRole: cd.authorRole,
        authorInitials: cd.authorInitials,
      };
    })
    .sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1));

  const attachmentsSnap = await getDocs(collection(db, 'updates', id, 'attachments'));
  const attachments: Attachment[] = attachmentsSnap.docs.map((a) => {
    const ad = a.data() as any;
    return {
      id: a.id,
      fileUrl: ad.fileUrl,
      filename: ad.filename,
      contentType: ad.contentType,
      isImage: !!ad.isImage,
      uploadedByName: ad.uploadedByName,
      uploadedAt: tsToIso(ad.uploadedAt) ?? new Date().toISOString(),
    };
  });

  const profilesSnap = await getDocs(query(collection(db, 'profiles'), where('organizationId', '==', DEFAULT_ORG_ID)));
  const totalMembers = profilesSnap.size;
  const readReceiptsSnap = await getDocs(collection(db, 'updates', id, 'readReceipts'));
  const seenUids = new Set(readReceiptsSnap.docs.map((d) => d.id));
  const readBy: { name: string; role: string }[] = [];
  const notReadBy: { name: string; role: string }[] = [];
  profilesSnap.docs.forEach((p) => {
    const pd = p.data() as any;
    const entry = { name: pd.displayName, role: pd.role };
    if (seenUids.has(p.id)) readBy.push(entry);
    else notReadBy.push(entry);
  });

  let supersedesTitle: string | null = null;
  if (data.supersedesId) {
    const supSnap = await getDoc(doc(db, 'updates', data.supersedesId));
    if (supSnap.exists()) supersedesTitle = (supSnap.data() as any).title;
  }

  return {
    ...base,
    comments,
    attachments,
    totalMembers,
    readBy: readBy.slice(0, 8),
    notReadBy: notReadBy.slice(0, 8),
    supersedesTitle,
    createdByName: data.createdByName ?? '',
  };
}

export async function acknowledgeUpdate(id: string, uid: string) {
  const ref2 = doc(db, 'updates', id, 'acknowledgements', uid);
  const snap = await getDoc(ref2);
  if (!snap.exists()) {
    await setDoc(ref2, { acknowledgedAt: serverTimestamp() });
  }
}

export async function publishUpdate(id: string, currentUid: string): Promise<UpdateDetail> {
  await updateDoc(doc(db, 'updates', id), { status: 'published' });
  return getUpdate(id, currentUid);
}

export async function postComment(
  updateId: string, body: string, authorName: string, authorRole: string, authorInitials: string
): Promise<Comment> {
  const docRef = await addDoc(collection(db, 'updates', updateId, 'comments'), {
    body, authorName, authorRole, authorInitials, createdAt: serverTimestamp(),
  });
  return { id: docRef.id, body, createdAt: new Date().toISOString(), authorName, authorRole, authorInitials };
}

export async function createUpdate(
  payload: NewUpdatePayload, uid: string, displayName: string
): Promise<{ id: string }> {
  const payerSnap = await getDoc(doc(db, 'payers', payload.payerId));
  const payerData = payerSnap.data() as any;
  const fallback = PAYER_FALLBACKS[payload.payerId];
  const docRef = await addDoc(collection(db, 'updates'), {
    organizationId: DEFAULT_ORG_ID,
    payerId: payload.payerId,
    payerName: payerData?.name ?? fallback?.name ?? '',
    payerCode: payerData?.code ?? fallback?.code ?? '',
    title: payload.title,
    body: payload.body,
    category: payload.category,
    priority: payload.priority,
    status: payload.status,
    affectedTeams: payload.affectedTeams,
    actionRequired: payload.actionRequired,
    ackRequired: payload.ackRequired,
    effectiveDate: payload.effectiveDate,
    expiryDate: null,
    supersedesId: null,
    createdBy: uid,
    createdByName: displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return { id: docRef.id };
}

export async function uploadAttachments(
  updateId: string, files: File[], uid: string, displayName: string
): Promise<Attachment[]> {
  const results: Attachment[] = [];
  for (const file of files) {
    const path = `attachments/${updateId}/${Date.now()}_${file.name}`;
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file);
    const fileUrl = await getDownloadURL(storageRef);
    const isImage = file.type.startsWith('image/');
    const docRef = await addDoc(collection(db, 'updates', updateId, 'attachments'), {
      fileUrl, filename: file.name, contentType: file.type, isImage,
      uploadedBy: uid, uploadedByName: displayName, uploadedAt: serverTimestamp(),
    });
    results.push({
      id: docRef.id, fileUrl, filename: file.name, contentType: file.type, isImage,
      uploadedByName: displayName, uploadedAt: new Date().toISOString(),
    });
  }
  return results;
}

// ------------------------------------------------------- Payer sub-pages ---

export async function getPayerDocuments(payerId: string): Promise<Document[]> {
  const snap = await getDocs(query(collection(db, 'documents'), where('payerId', '==', payerId)));
  const docs = snap.docs.map((d) => {
    const data = d.data() as any;
    return {
      id: d.id, payerId: data.payerId, title: data.title, version: data.version,
      description: data.description ?? '', isCurrent: !!data.isCurrent,
      uploadedByName: data.uploadedByName ?? '', uploadedAt: tsToIso(data.uploadedAt) ?? '',
    };
  });
  docs.sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1));
  return docs;
}

export async function getPayerKnownIssues(payerId: string): Promise<KnownIssue[]> {
  const snap = await getDocs(query(collection(db, 'knownIssues'), where('payerId', '==', payerId)));
  const issues = snap.docs.map((d) => {
    const data = d.data() as any;
    return {
      id: d.id, payerId: data.payerId, title: data.title, description: data.description,
      status: data.status, reportedByName: data.reportedByName ?? '', createdAt: tsToIso(data.createdAt) ?? '',
    };
  });
  issues.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return issues;
}

// ------------------------------------------------------------- Org pages ---

async function getOrgCollectionOrdered<T>(name: string, mapper: (id: string, data: any) => T): Promise<T[]> {
  const snap = await getDocs(query(collection(db, name), where('organizationId', '==', DEFAULT_ORG_ID)));
  const items = snap.docs.map((d) => mapper(d.id, d.data()));
  return items;
}

export async function getProcessSteps(): Promise<ProcessStep[]> {
  const items = await getOrgCollectionOrdered<ProcessStep>('processSteps', (id, d) => ({
    id, code: d.code, title: d.title, description: d.description, order: d.order ?? 0,
  }));
  return items.sort((a, b) => a.order - b.order);
}

export async function getQualityRules(): Promise<QualityRule[]> {
  const items = await getOrgCollectionOrdered<QualityRule>('qualityRules', (id, d) => ({
    id, code: d.code, title: d.title, description: d.description, isCommonError: !!d.isCommonError, order: d.order ?? 0,
  }));
  return items.sort((a, b) => a.order - b.order);
}

export async function getFAQs(topic?: 'general' | 'quality'): Promise<FAQ[]> {
  let items = await getOrgCollectionOrdered<FAQ>('faqs', (id, d) => ({
    id, question: d.question, answer: d.answer, topic: d.topic ?? 'general', order: d.order ?? 0,
  }));
  if (topic) items = items.filter((f) => f.topic === topic);
  return items.sort((a, b) => a.order - b.order);
}

export async function getAnnouncements(): Promise<Announcement[]> {
  const items = await getOrgCollectionOrdered<Announcement>('announcements', (id, d) => ({
    id, title: d.title, body: d.body, category: d.category ?? '', priority: d.priority ?? 'low',
    createdAt: tsToIso(d.createdAt) ?? '', authorName: d.authorName ?? d.createdByName ?? '',
  }));
  return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getRepositoryDocuments(category?: RepositoryCategory): Promise<RepositoryDocument[]> {
  let items = await getOrgCollectionOrdered<RepositoryDocument>('repositoryDocuments', (id, d) => ({
    id, title: d.title, category: d.category, categoryLabel: CATEGORY_LABELS[d.category as RepositoryCategory] ?? d.category,
    description: d.description ?? '', fileUrl: d.fileUrl ?? null, isSample: !d.fileUrl,
    uploadedByName: d.uploadedByName ?? '', uploadedAt: tsToIso(d.uploadedAt) ?? '',
  }));
  if (category) items = items.filter((r) => r.category === category);
  return items.sort((a, b) => a.title.localeCompare(b.title));
}

export async function getChecklistItems(): Promise<ReviewChecklistItem[]> {
  const items = await getOrgCollectionOrdered<ReviewChecklistItem>('checklistItems', (id, d) => ({
    id, text: d.text, order: d.order ?? 0,
  }));
  return items.sort((a, b) => a.order - b.order);
}

export async function getBestPractices(): Promise<BestPractice[]> {
  const items = await getOrgCollectionOrdered<BestPractice>('bestPractices', (id, d) => ({
    id, title: d.title, description: d.description, order: d.order ?? 0,
  }));
  return items.sort((a, b) => a.order - b.order);
}

export async function getTrainingMaterials(): Promise<TrainingMaterial[]> {
  const items = await getOrgCollectionOrdered<TrainingMaterial>('trainingMaterials', (id, d) => ({
    id, title: d.title, description: d.description ?? '', url: d.url ?? '', order: d.order ?? 0,
  }));
  return items.sort((a, b) => a.order - b.order);
}

// ------------------------------------------------------------- Dashboard ---

export async function getDashboard(currentUid: string, canPublish: boolean): Promise<Dashboard> {
  const snap = await getDocs(
    query(
      collection(db, 'updates'),
      where('organizationId', '==', DEFAULT_ORG_ID),
      ...visibleUpdateConstraints(canPublish)
    )
  );
  const docs = snap.docs;

  const items = await Promise.all(docs.map((d) => toUpdateItem(d.id, d.data(), currentUid)));
  items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const readFlags = await Promise.all(items.map(async (it) => {
    const rr = await getDoc(doc(db, 'updates', it.id, 'readReceipts', currentUid));
    return rr.exists();
  }));
  const newUpdates = readFlags.filter((seen) => !seen).length;

  const announcementsSnap = await getCountFromServer(
    query(collection(db, 'announcements'), where('organizationId', '==', DEFAULT_ORG_ID))
  );

  const ackRequiredItems = items.filter((it) => it.ackRequired);
  const pendingAck = ackRequiredItems.filter((it) => !it.isAcknowledged).length;

  const totalMembersSnap = await getCountFromServer(
    query(collection(db, 'profiles'), where('organizationId', '==', DEFAULT_ORG_ID))
  );
  const totalMembers = totalMembersSnap.data().count || 1;
  let totalAcks = 0;
  for (const it of ackRequiredItems) {
    const c = await getCountFromServer(collection(db, 'updates', it.id, 'acknowledgements'));
    totalAcks += c.data().count;
  }
  const totalPossible = ackRequiredItems.length * totalMembers;
  const teamAckRate = totalPossible ? Math.round((totalAcks / totalPossible) * 100) : 100;

  return {
    newUpdates,
    announcements: announcementsSnap.data().count,
    pendingAck,
    teamAckRate,
    needsAttention: ackRequiredItems.slice(0, 4),
    recentActivity: items.slice(0, 6),
  };
}
