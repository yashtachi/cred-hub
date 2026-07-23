import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './config';
import type { Me } from '../api/types';

export const DEFAULT_ORG_ID = 'h2-health';
export const DEFAULT_ORG_NAME = 'H2 Health';

const PUBLISH_ROLES = ['admin', 'manager', 'team_lead', 'quality'];

export interface ProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  role: string;
  organizationId: string;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

async function ensureOrganization() {
  const orgRef = doc(db, 'organizations', DEFAULT_ORG_ID);
  const snap = await getDoc(orgRef);
  if (!snap.exists()) {
    await setDoc(orgRef, { name: DEFAULT_ORG_NAME });
  }
}

async function ensureProfile(user: User, defaultRole = 'agent'): Promise<ProfileDoc> {
  const profileRef = doc(db, 'profiles', user.uid);
  const snap = await getDoc(profileRef);
  if (snap.exists()) {
    return snap.data() as ProfileDoc;
  }
  await ensureOrganization();
  const profile: ProfileDoc = {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName || user.email || 'New user',
    role: defaultRole,
    organizationId: DEFAULT_ORG_ID,
  };
  await setDoc(profileRef, profile);
  return profile;
}

export async function signUpWithEmail(email: string, password: string, displayName: string) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName) {
    await updateFirebaseProfile(cred.user, { displayName });
  }
  await ensureProfile({ ...cred.user, displayName: displayName || cred.user.displayName } as User);
}

export async function signInWithEmail(email: string, password: string) {
  await signInWithEmailAndPassword(auth, email, password);
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  await ensureProfile(result.user);
}

export async function signOutUser() {
  await signOut(auth);
}

export function subscribeToAuthChanges(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function loadMe(user: User): Promise<Me> {
  const profile = await ensureProfile(user);
  const orgSnap = await getDoc(doc(db, 'organizations', profile.organizationId));
  const orgName = orgSnap.exists() ? (orgSnap.data().name as string) : DEFAULT_ORG_NAME;
  const displayName = profile.displayName || user.displayName || user.email || 'User';
  return {
    uid: user.uid,
    email: profile.email,
    role: profile.role,
    organization: orgName,
    organizationId: profile.organizationId,
    displayName,
    initials: initials(displayName),
    canPublish: PUBLISH_ROLES.includes(profile.role),
  };
}

export { serverTimestamp };
