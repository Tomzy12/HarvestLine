import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  { experimentalAutoDetectLongPolling: true },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isFirestoreOfflineError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('network-request-failed')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please retry.'
): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  let inner = raw;
  let opContext = '';
  try {
    const parsed = JSON.parse(raw) as {
      error?: unknown;
      operationType?: unknown;
      path?: unknown;
    };
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      inner = parsed.error.trim();
    }
    const op = typeof parsed?.operationType === 'string' ? parsed.operationType : '';
    const p = typeof parsed?.path === 'string' ? parsed.path : '';
    if (op || p) {
      opContext = ` (${[op, p].filter(Boolean).join(' ')})`;
    }
  } catch {
    // Not a JSON-wrapped Firestore error
  }
  const lower = inner.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return `You do not have permission to complete this action${opContext}. Make sure you are signed in with the right account and refresh the page.`;
  }
  if (
    lower.includes('client is offline') ||
    lower.includes('could not reach cloud firestore') ||
    lower.includes('network-request-failed') ||
    lower.includes('unavailable')
  ) {
    return `Connection lost while contacting the server${opContext}. Check your internet signal and try again.`;
  }
  if (lower.includes('no document to update') || lower.includes('not-found')) {
    return `This record could not be found on the server${opContext}. Refresh the page and try again.`;
  }
  return `${inner || fallback}${opContext}`;
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        console.warn('Firestore is offline; continuing in offline mode until connectivity returns.');
      } else {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

void testConnection();

