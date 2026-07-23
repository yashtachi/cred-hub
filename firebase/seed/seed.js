/**
 * Seeds Firestore + Firebase Authentication with demo data for H2 Health / CredentialHub.
 *
 * Setup:
 *   1. In the Firebase console: Project Settings > Service Accounts > Generate new private key.
 *      Save the downloaded file as serviceAccountKey.json in this folder (firebase/seed/).
 *   2. npm install
 *   3. node seed.js
 *
 * This script is destructive and idempotent: it wipes all H2 Health demo data (and the demo
 * Auth users) before recreating everything, so it's safe to re-run any time you want a clean slate.
 */

const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const path = require('path');

let serviceAccount;
try {
  serviceAccount = require(path.join(__dirname, 'serviceAccountKey.json'));
} catch {
  console.error(
    '\nMissing serviceAccountKey.json in firebase/seed/.\n' +
    'Download one from Firebase Console > Project Settings > Service Accounts > Generate new private key,\n' +
    'save it as firebase/seed/serviceAccountKey.json, and re-run this script.\n'
  );
  process.exit(1);
}

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();
const auth = getAuth();

const ORG_ID = 'h2-health';
const ORG_NAME = 'H2 Health';
const DEMO_PASSWORD = 'password123';
const EMAIL_DOMAIN = 'h2health.demo';

const USERS = [
  { key: 'priya', first: 'Priya', last: 'Malhotra', role: 'manager' },
  { key: 'vikram', first: 'Vikram', last: 'Shah', role: 'team_lead' },
  { key: 'arjun', first: 'Arjun', last: 'Kumar', role: 'agent' },
  { key: 'rahul', first: 'Rahul', last: 'Desai', role: 'agent' },
  { key: 'sameera', first: 'Sameera', last: 'Qureshi', role: 'quality' },
  { key: 'divya', first: 'Divya', last: 'Rao', role: 'manager' },
  { key: 'yeshwanth', first: 'Yeshwanth', last: 'S', role: 'team_lead' },
];

const PAYERS = [
  { id: 'blue-cross', code: 'PYR-001', name: 'Blue Cross', description: 'Commercial payer covering most H2 Health provider groups.' },
  { id: 'aetna', code: 'PYR-002', name: 'Aetna', description: 'National commercial payer with strict revalidation windows.' },
  { id: 'united-healthcare', code: 'PYR-003', name: 'United Healthcare', description: 'Largest commercial payer by application volume.' },
  { id: 'cigna', code: 'PYR-004', name: 'Cigna', description: 'Commercial payer, low rejection rate historically.' },
  { id: 'humana', code: 'PYR-005', name: 'Humana', description: 'Medicare Advantage heavy payer.' },
  { id: 'medicare', code: 'PYR-006', name: 'Medicare', description: 'Federal payer via PECOS.' },
  { id: 'medicaid', code: 'PYR-007', name: 'Medicaid', description: 'State-administered payer, rules vary by state.' },
  { id: 'molina', code: 'PYR-008', name: 'Molina', description: 'Medicaid managed care payer.' },
];

function daysFromNow(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

async function deleteCollectionWhereOrg(collectionName) {
  const snap = await db.collection(collectionName).where('organizationId', '==', ORG_ID).get();
  const batch = db.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  if (!snap.empty) await batch.commit();
  return snap.docs.map((d) => d.id);
}

async function deleteUpdatesDeep() {
  const snap = await db.collection('updates').where('organizationId', '==', ORG_ID).get();
  for (const updateDoc of snap.docs) {
    for (const sub of ['comments', 'readReceipts', 'acknowledgements', 'attachments']) {
      const subSnap = await updateDoc.ref.collection(sub).get();
      const batch = db.batch();
      subSnap.docs.forEach((d) => batch.delete(d.ref));
      if (!subSnap.empty) await batch.commit();
    }
    await updateDoc.ref.delete();
  }
}

async function deletePayers() {
  const snap = await db.collection('payers').where('organizationId', '==', ORG_ID).get();
  const batch = db.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  if (!snap.empty) await batch.commit();
}

async function deleteDemoUsers() {
  for (const u of USERS) {
    const email = `${u.key}@${EMAIL_DOMAIN}`;
    try {
      const existing = await auth.getUserByEmail(email);
      await auth.deleteUser(existing.uid);
      await db.collection('profiles').doc(existing.uid).delete().catch(() => {});
    } catch {
      // user doesn't exist yet, nothing to delete
    }
  }
}

async function main() {
  console.log('Wiping existing H2 Health demo data...');
  await deleteDemoUsers();
  await deleteUpdatesDeep();
  await deletePayers();
  for (const c of [
    'documents', 'knownIssues', 'repositoryDocuments', 'checklistItems',
    'bestPractices', 'trainingMaterials', 'faqs', 'announcements', 'processSteps', 'qualityRules',
  ]) {
    await deleteCollectionWhereOrg(c);
  }

  console.log('Creating organization...');
  await db.collection('organizations').doc(ORG_ID).set({ name: ORG_NAME });

  console.log('Creating demo users...');
  const uids = {};
  for (const u of USERS) {
    const email = `${u.key}@${EMAIL_DOMAIN}`;
    const displayName = `${u.first} ${u.last}`;
    const userRecord = await auth.createUser({ email, password: DEMO_PASSWORD, displayName });
    uids[u.key] = userRecord.uid;
    await db.collection('profiles').doc(userRecord.uid).set({
      uid: userRecord.uid, email, displayName, role: u.role, organizationId: ORG_ID,
    });
  }
  console.log(`Created ${USERS.length} users (password: ${DEMO_PASSWORD})`);

  console.log('Creating payers...');
  for (const p of PAYERS) {
    await db.collection('payers').doc(p.id).set({
      organizationId: ORG_ID, code: p.code, name: p.name, description: p.description,
    });
  }

  console.log('Creating updates...');
  const now = FieldValue.serverTimestamp();

  const u1Ref = db.collection('updates').doc();
  await u1Ref.set({
    organizationId: ORG_ID, payerId: 'blue-cross', payerName: 'Blue Cross', payerCode: 'PYR-001',
    title: 'New application form replaces XYZ-114',
    body: '<p>Blue Cross has updated its provider enrollment application. Form XYZ-114 will no longer be accepted for any new submissions starting the effective date below. All agents must switch to form XYZ-118, which adds a supervising-physician attestation section for group practices.</p><p>Applications submitted on the old form after the effective date will be returned by QC without review, adding a minimum 5-day delay.</p>',
    category: 'Application', priority: 'high', status: 'published',
    affectedTeams: 'Agent, Quality', actionRequired: 'Use form XYZ-118 for all new submissions',
    ackRequired: true, effectiveDate: daysFromNow(6), expiryDate: null, supersedesId: null,
    createdBy: uids.priya, createdByName: 'Priya Malhotra', createdAt: now, updatedAt: now,
  });
  await u1Ref.collection('comments').add({ body: 'Does this apply to Texas group applications too, or only individual NPIs?', authorName: 'Arjun Kumar', authorRole: 'agent', authorInitials: 'AK', createdAt: now });
  await u1Ref.collection('comments').add({ body: 'Applies to all states — no exceptions for Texas.', authorName: 'Divya Rao', authorRole: 'manager', authorInitials: 'DR', createdAt: now });
  await u1Ref.collection('comments').add({ body: 'Acknowledged — QC will start rejecting XYZ-114 on the cutover date, not before.', authorName: 'Sameera Qureshi', authorRole: 'quality', authorInitials: 'SQ', createdAt: now });
  for (const key of ['priya', 'arjun', 'sameera', 'divya', 'vikram']) {
    await u1Ref.collection('readReceipts').doc(uids[key]).set({ viewedAt: now });
  }
  for (const key of ['priya', 'sameera']) {
    await u1Ref.collection('acknowledgements').doc(uids[key]).set({ acknowledgedAt: now });
  }

  const u2Ref = db.collection('updates').doc();
  await u2Ref.set({
    organizationId: ORG_ID, payerId: 'aetna', payerName: 'Aetna', payerCode: 'PYR-002',
    title: 'Revalidation window shortened to 45 days',
    body: "<p>Aetna has reduced the revalidation response window from 60 to 45 days for all provider groups under H2 Health's TIN. Any revalidation notice received after the effective date follows the new, shorter window.</p>",
    category: 'Revalidation', priority: 'medium', status: 'published',
    affectedTeams: 'Agent, Team Lead', actionRequired: 'Track 45-day SLA on all new notices',
    ackRequired: true, effectiveDate: daysFromNow(13), expiryDate: null, supersedesId: null,
    createdBy: uids.divya, createdByName: 'Divya Rao', createdAt: now, updatedAt: now,
  });
  for (const key of ['priya', 'vikram', 'arjun']) {
    await u2Ref.collection('readReceipts').doc(uids[key]).set({ viewedAt: now });
  }

  const u3Ref = db.collection('updates').doc();
  await u3Ref.set({
    organizationId: ORG_ID, payerId: 'united-healthcare', payerName: 'United Healthcare', payerCode: 'PYR-003',
    title: 'CAQH attestation cycle moved up',
    body: '<p>United Healthcare now cross-checks CAQH attestation dates weekly instead of monthly, so stale attestations surface faster in application reviews.</p>',
    category: 'CAQH', priority: 'high', status: 'published',
    affectedTeams: 'Agent', actionRequired: "Re-attest CAQH proactively, don't wait for the 120-day mark",
    ackRequired: true, effectiveDate: daysFromNow(2), expiryDate: null, supersedesId: null,
    createdBy: uids.vikram, createdByName: 'Vikram Shah', createdAt: now, updatedAt: now,
  });
  await u3Ref.collection('readReceipts').doc(uids.priya).set({ viewedAt: now });

  await db.collection('updates').add({
    organizationId: ORG_ID, payerId: 'medicare', payerName: 'Medicare', payerCode: 'PYR-006',
    title: 'PECOS portal maintenance window posted',
    body: '<p>PECOS will be unavailable for scheduled maintenance this weekend. Plan submissions accordingly to avoid missing internal SLA targets.</p>',
    category: 'System', priority: 'low', status: 'published',
    affectedTeams: 'Agent', actionRequired: '', ackRequired: false,
    effectiveDate: null, expiryDate: null, supersedesId: null,
    createdBy: uids.priya, createdByName: 'Priya Malhotra', createdAt: now, updatedAt: now,
  });

  await db.collection('updates').add({
    organizationId: ORG_ID, payerId: 'cigna', payerName: 'Cigna', payerCode: 'PYR-004',
    title: 'Document checklist updated (v3)',
    body: '<p>The Cigna document checklist now includes a malpractice insurance face sheet as a required attachment for all new group applications.</p>',
    category: 'Documents', priority: 'medium', status: 'published',
    affectedTeams: 'Agent, Quality', actionRequired: 'Attach malpractice face sheet to new submissions',
    ackRequired: true, effectiveDate: daysFromNow(-3), expiryDate: null, supersedesId: null,
    createdBy: uids.sameera, createdByName: 'Sameera Qureshi', createdAt: now, updatedAt: now,
  });

  await db.collection('updates').add({
    organizationId: ORG_ID, payerId: 'humana', payerName: 'Humana', payerCode: 'PYR-005',
    title: 'New credentialing SOP: multi-NPI providers',
    body: '<p>Providers with multiple NPIs under one TIN now require a single combined application rather than one per NPI, reversing prior guidance.</p>',
    category: 'Process', priority: 'medium', status: 'published',
    affectedTeams: 'Agent, Team Lead', actionRequired: '', ackRequired: false,
    effectiveDate: null, expiryDate: null, supersedesId: null,
    createdBy: uids.divya, createdByName: 'Divya Rao', createdAt: now, updatedAt: now,
  });

  console.log('Creating per-payer documents and known issues...');
  const documents = [
    ['blue-cross', 'Provider Enrollment Application', 'v3', 'Current application form (XYZ-118). Replaces XYZ-114.', true, 'Priya Malhotra'],
    ['blue-cross', 'Provider Enrollment Application', 'v2', 'Superseded application form (XYZ-114).', false, 'Priya Malhotra'],
    ['blue-cross', 'Document Checklist', 'v1', 'Standard supporting-document checklist for new group applications.', true, 'Sameera Qureshi'],
    ['aetna', 'Revalidation Notice Template', 'v1', 'Template used to log incoming revalidation notices and their due dates.', true, 'Divya Rao'],
    ['cigna', 'Document Checklist', 'v3', 'Adds malpractice insurance face sheet as a required attachment.', true, 'Sameera Qureshi'],
  ];
  for (const [payerId, title, version, description, isCurrent, uploadedByName] of documents) {
    await db.collection('documents').add({ organizationId: ORG_ID, payerId, title, version, description, isCurrent, uploadedByName, uploadedAt: now });
  }

  const knownIssues = [
    ['blue-cross', 'Portal times out on large PDF uploads', 'Files over 15MB frequently fail to attach through the payer portal. Split into smaller files or use the mail-in fallback.', 'monitoring', 'Vikram Shah'],
    ['united-healthcare', 'Duplicate confirmation emails', 'Some submissions trigger two confirmation emails a few minutes apart. Cosmetic only — does not indicate a duplicate application.', 'open', 'Arjun Kumar'],
    ['medicare', 'PECOS session drops after 10 minutes idle', 'Save work frequently; PECOS logs out without warning after roughly 10 minutes of inactivity.', 'resolved', 'Priya Malhotra'],
  ];
  for (const [payerId, title, description, status, reportedByName] of knownIssues) {
    await db.collection('knownIssues').add({ organizationId: ORG_ID, payerId, title, description, status, reportedByName, createdAt: now });
  }

  console.log('Creating Documents Repository, Quality Center content, FAQs, announcements...');
  const repoDocs = [
    ['New Provider Enrollment SOP', 'process', 'Step-by-step walkthrough of the intake-to-submission process for new providers.', 'Divya Rao'],
    ['Revalidation Tracking Guide', 'process', 'How to log and track payer revalidation notices and deadlines.', 'Priya Malhotra'],
    ['Blue Cross Application Form (XYZ-118)', 'payer_forms', 'Current Blue Cross provider enrollment form.', 'Priya Malhotra'],
    ['Aetna Revalidation Notice Form', 'payer_forms', 'Standard form used to respond to Aetna revalidation notices.', 'Divya Rao'],
    ['CAQH Attestation Field Reference', 'reference', 'Field-by-field reference for completing a CAQH ProView attestation.', 'Sameera Qureshi'],
    ['Payer Contact Directory', 'reference', 'Phone numbers and portal links for all active payers.', 'Vikram Shah'],
    ['Rebuttal Letter Template', 'templates', 'Starting template for filing a rebuttal against a QC rejection.', 'Sameera Qureshi'],
    ['New Update Announcement Template', 'templates', 'Standard format for drafting a new payer update post.', 'Divya Rao'],
    ['Approved Blue Cross Application (Redacted Sample)', 'quality_sample', 'A first-pass-approved Blue Cross application, redacted, for reference.', 'Sameera Qureshi'],
    ['Approved CAQH Attestation (Redacted Sample)', 'quality_sample', 'Example of a clean CAQH attestation with no follow-up required.', 'Sameera Qureshi'],
  ];
  for (const [title, category, description, uploadedByName] of repoDocs) {
    await db.collection('repositoryDocuments').add({ organizationId: ORG_ID, title, category, description, fileUrl: null, uploadedByName, uploadedAt: now });
  }

  const checklistItems = [
    "Form version matches the payer's current effective version",
    'NPI and TIN match CAQH exactly, including formatting',
    'Supervising physician attestation attached where required',
    'All required supporting documents are present and legible',
    'Effective dates on any cited payer update have been checked',
  ];
  for (let i = 0; i < checklistItems.length; i++) {
    await db.collection('checklistItems').add({ organizationId: ORG_ID, text: checklistItems[i], order: i });
  }

  const bestPractices = [
    ['Check the payer page before submitting', "Open the payer's Updates tab for anything effective in the next 14 days before finalizing an application."],
    ['Attach evidence, not just claims', 'When citing a payer update in a rebuttal, attach a screenshot or the update itself rather than describing it from memory.'],
    ['Flag ambiguity early', "If a payer update's wording is unclear, comment on the update itself so Quality can clarify for everyone at once, not just you."],
    ['Re-attest CAQH proactively', "Don't wait for the 120-day expiry warning — stale attestations are the single most common cause of avoidable delay."],
  ];
  for (let i = 0; i < bestPractices.length; i++) {
    await db.collection('bestPractices').add({ organizationId: ORG_ID, title: bestPractices[i][0], description: bestPractices[i][1], order: i });
  }

  const trainingMaterials = [
    ['New Agent Onboarding: Credentialing Basics', 'A written walkthrough of the enrollment lifecycle for new hires.', ''],
    ['CAQH ProView Walkthrough', 'Screen-by-screen guide to completing an attestation correctly the first time.', ''],
    ['Rebuttal Writing Workshop (recording)', 'Recorded session on writing rebuttals that cite the right update and rule.', ''],
  ];
  for (let i = 0; i < trainingMaterials.length; i++) {
    await db.collection('trainingMaterials').add({ organizationId: ORG_ID, title: trainingMaterials[i][0], description: trainingMaterials[i][1], url: trainingMaterials[i][2], order: i });
  }

  const generalFaqs = [
    ['How do I submit a CAQH re-attestation?', "Log into CAQH ProView, confirm demographic and practice data are current, then submit the attestation. It's valid for 120 days from the submission date."],
    ['What if a provider has multiple NPIs?', "File a separate application per NPI unless the payer's page explicitly allows a combined submission. Check the payer's overview before filing."],
    ["Who approves a rebuttal before it's sent?", "The assigned Quality Analyst reviews and signs off before any rebuttal is sent to the payer. Team Leads are cc'd for visibility, not approval."],
    ['Where do I find the current form version for a payer?', "Open the payer's page and check the Documents tab — the active version is always pinned to the top, with prior versions kept in History."],
  ];
  for (let i = 0; i < generalFaqs.length; i++) {
    await db.collection('faqs').add({ organizationId: ORG_ID, question: generalFaqs[i][0], answer: generalFaqs[i][1], topic: 'general', order: i });
  }

  const qualityFaqs = [
    ['What counts as a rebuttal-worthy rejection?', "Any rejection citing a rule that conflicts with the current payer update on file. Cite the update's effective date in the rebuttal."],
    ['How long does a QC review take?', 'Standard queue is 1 business day. Applications flagged high-priority by an active payer update are reviewed same-day where possible.'],
    ['Can an Agent self-correct a hold instead of a full rejection?', 'Yes — holds for formatting or minor mismatches can be corrected by the Agent without going back through full QC intake.'],
  ];
  for (let i = 0; i < qualityFaqs.length; i++) {
    await db.collection('faqs').add({ organizationId: ORG_ID, question: qualityFaqs[i][0], answer: qualityFaqs[i][1], topic: 'quality', order: i });
  }

  const processSteps = [
    ['SOP-01', 'Provider Enrollment — Intake', 'Collect NPI, TIN, license, and CAQH ID before opening a payer application. Expected timeline: 1 business day.'],
    ['SOP-02', 'CAQH Attestation', 'Attest every 120 days regardless of payer requirements. Expected timeline: same day once documents are current.'],
    ['SOP-03', 'Revalidation', "Track payer-specific windows from each payer's page. Expected timeline: 45-90 days depending on payer."],
    ['SOP-04', 'Rebuttals', 'File within 5 business days of a QC rejection, citing the specific rule or update referenced. Expected timeline: 3-7 days for payer response.'],
  ];
  for (let i = 0; i < processSteps.length; i++) {
    await db.collection('processSteps').add({ organizationId: ORG_ID, code: processSteps[i][0], title: processSteps[i][1], description: processSteps[i][2], order: i });
  }

  const qualityRules = [
    ['Rule 01', 'Form version must match effective date', "Reject any application using a form version superseded before its submission date. Reference the payer's version history.", false],
    ['Rule 02', 'NPI and TIN must match CAQH exactly', 'Mismatches, including formatting differences, are an automatic hold — not a rejection. Route to the agent for correction first.', false],
    ['Rule 03', 'Supervising physician attestation', 'Required for all group applications where the rendering provider has under 12 months of independent practice history.', false],
    ['Common-01', 'Old form version submitted after cutover', 'Most frequent rejection this month — traced mainly to Blue Cross and United Healthcare applications.', true],
  ];
  for (let i = 0; i < qualityRules.length; i++) {
    await db.collection('qualityRules').add({ organizationId: ORG_ID, code: qualityRules[i][0], title: qualityRules[i][1], description: qualityRules[i][2], isCommonError: qualityRules[i][3], order: i });
  }

  const announcements = [
    ["Shift timing change starting next month", "The evening shift will move earlier by an hour to align with Aetna and Blue Cross's updated East Coast business hours.", 'Policy', 'medium', uids.divya, 'Divya Rao'],
    ['Weekly credentialing sync — notes', 'Reviewed SLA slippage on United Healthcare applications; root cause traced to the CAQH cycle change from last month.', 'Meeting notes', 'low', uids.divya, 'Divya Rao'],
  ];
  for (const [title, body, category, priority, createdBy, createdByName] of announcements) {
    await db.collection('announcements').add({ organizationId: ORG_ID, title, body, category, priority, createdBy, createdByName, createdAt: now });
  }

  console.log('\nSeed complete!');
  console.log(`Log in with any of: ${USERS.map((u) => `${u.key}@${EMAIL_DOMAIN}`).join(', ')}`);
  console.log(`Password for all: ${DEMO_PASSWORD}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
