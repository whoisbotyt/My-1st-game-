import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { MatchHistoryRecord, PlayerProfile } from '../game/types.ts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;

try {
  if (firebaseConfig && firebaseConfig.projectId) {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
    auth = getAuth(app);
  }
} catch (err) {
  console.error('Firebase initialization failed:', err);
}

export { auth, db };

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  if (!auth) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User | null> {
  if (!auth) return null;
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export interface CloudUserRecord {
  ownerUid: string;
  displayName: string;
  avatar: string;
  wins: number;
  losses: number;
  draws: number;
}

export async function fetchUserProfile(uid: string): Promise<CloudUserRecord | null> {
  if (!db || !auth?.currentUser) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ownerUid: String(data.ownerUid || uid),
      displayName: String(data.displayName || 'Player').slice(0, 40),
      avatar: String(data.avatar || 'crown').slice(0, 16),
      wins: Number(data.wins || 0),
      losses: Number(data.losses || 0),
      draws: Number(data.draws || 0),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  profile: PlayerProfile,
  counts?: { wins: number; losses: number; draws: number },
): Promise<void> {
  if (!db || !auth?.currentUser) return;
  const path = `users/${uid}`;
  const cleanName = (profile.name || 'Player').trim().slice(0, 40) || 'Player';
  const cleanAvatar = (profile.avatar || 'crown').trim().slice(0, 16) || 'crown';
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        ownerUid: uid,
        displayName: cleanName,
        avatar: cleanAvatar,
        wins: Math.max(0, Math.min(100000, Math.round(counts?.wins ?? 0))),
        losses: Math.max(0, Math.min(100000, Math.round(counts?.losses ?? 0))),
        draws: Math.max(0, Math.min(100000, Math.round(counts?.draws ?? 0))),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMatchToCloud(record: MatchHistoryRecord): Promise<void> {
  const uid = auth?.currentUser?.uid;
  if (!db || !uid) return;
  const safeId = record.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  const path = `matches/${safeId}`;
  try {
    await setDoc(doc(db, 'matches', safeId), {
      ownerUid: uid,
      mode: record.mode,
      ...(record.roomId ? { roomId: String(record.roomId).slice(0, 16) } : {}),
      redName: String(record.redName || 'Red').slice(0, 40),
      purpleName: String(record.purpleName || 'Purple').slice(0, 40),
      winner: record.winner,
      endReason: record.endReason || 'elimination',
      redRemaining: Math.max(0, Math.min(12, Math.round(record.redRemaining))),
      purpleRemaining: Math.max(0, Math.min(12, Math.round(record.purpleRemaining))),
      redPoints: Math.max(0, Math.min(500, Math.round(record.redPoints))),
      purplePoints: Math.max(0, Math.min(500, Math.round(record.purplePoints))),
      redCaptured: Math.max(0, Math.min(12, Math.round(record.redCaptured))),
      purpleCaptured: Math.max(0, Math.min(12, Math.round(record.purpleCaptured))),
      durationSec: Math.max(0, Math.min(86400, Math.round(record.durationSec))),
      playedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadCloudMatches(uid: string): Promise<MatchHistoryRecord[]> {
  if (!db || !auth?.currentUser) return [];
  const path = 'matches';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      orderBy('playedAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts =
        data.playedAt && typeof data.playedAt.toMillis === 'function'
          ? data.playedAt.toMillis()
          : Date.now();
      return {
        id: d.id,
        mode: data.mode === 'online' ? 'online' : 'offline',
        roomId: data.roomId ? String(data.roomId) : undefined,
        redName: String(data.redName || 'Red'),
        purpleName: String(data.purpleName || 'Purple'),
        winner: data.winner === 'red' || data.winner === 'purple' ? data.winner : 'draw',
        endReason:
          data.endReason === 'elimination' ||
          data.endReason === 'resignation' ||
          data.endReason === 'draw' ||
          data.endReason === 'abandoned'
            ? data.endReason
            : 'elimination',
        redRemaining: Number(data.redRemaining || 0),
        purpleRemaining: Number(data.purpleRemaining || 0),
        redPoints: Number(data.redPoints || 0),
        purplePoints: Number(data.purplePoints || 0),
        redCaptured: Number(data.redCaptured || 0),
        purpleCaptured: Number(data.purpleCaptured || 0),
        durationSec: Number(data.durationSec || 0),
        playedAt: ts,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
