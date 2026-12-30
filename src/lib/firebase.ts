/**
 * CINEVERSE Firebase Initialization & Connection Verification
 * (Firebase Authentication & Cloud Firestore)
 */

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '@/firebase-applet-config.json';

export const DEFAULT_FIRESTORE_DATABASE_ID =
  'ai-studio-cineverse-3f134967-5e9f-46c9-a48b-ceeffbb9e0be';

const app = initializeApp(firebaseConfig);
const databaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  DEFAULT_FIRESTORE_DATABASE_ID;

export const db = getFirestore(app, databaseId);
export const auth = getAuth(app);

export const firebaseProjectId = firebaseConfig.projectId;
export const firestoreDatabaseId = databaseId;

// Startup connection test function using getDocFromServer
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error: any) {
    const code = typeof error?.code === 'string' ? error.code : '';
    const message = error instanceof Error ? error.message : String(error);

    // 'permission-denied' proves the active Firestore database exists and rules responded
    if (code === 'permission-denied' || message.toLowerCase().includes('missing or insufficient permissions')) {
      return true;
    }

    if (message.includes('the client is offline') || code === 'not-found' || code === 'unavailable') {
      console.error('Please check your Firebase configuration.', { databaseId, code, message });
      return false;
    }

    console.warn('Firestore connection test note:', error);
    return false;
  }
}
