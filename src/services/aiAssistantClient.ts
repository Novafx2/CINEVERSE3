import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type {
  GeneratedMovieDetailsResult,
  GeneratedPosterBriefResult,
  GeneratedResearchPostResult,
  GroundingSourceLink
} from './serverGeminiAssistant';

export type {
  GeneratedMovieDetailsResult,
  GeneratedPosterBriefResult,
  GeneratedResearchPostResult,
  GroundingSourceLink
};

export interface AssistantCapabilities {
  groqConfigured?: boolean;
  geminiConfigured: boolean;
  textProvider?: 'groq' | 'gemini' | 'none';
  textModel: string;
  posterGeneration: {
    available: boolean;
    provider?: string;
    model: string;
    requiresPaidKey: boolean;
    reason: string;
  };
}

export interface GeneratedPosterUploadResult {
  posterUrl: string;
  publicId?: string;
  width?: number;
  height?: number;
  model: string;
  promptUsed: string;
}

export interface ResearchPostDraft {
  id: string;
  topic: string;
  seoTitle: string;
  seoDescription: string;
  introduction: string;
  movieInfo: string;
  storyOverview: string;
  castAndProduction: string;
  interestingFacts: string[];
  conclusion: string;
  keywords: string[];
  sources: GroundingSourceLink[];
  status: 'draft' | 'ready' | 'archived';
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminActivityEntry {
  id: string;
  action: string;
  category: 'content' | 'ai' | 'seo' | 'users' | 'media' | 'settings' | 'membership';
  summary: string;
  targetId?: string;
  actorUid: string;
  actorEmail?: string;
  createdAt: string;
}

export interface AssistantFormDraft {
  targetType: 'movie' | 'tv' | 'web_series';
  title?: string;
  releaseYear?: number;
  synopsis?: string;
  genres?: string[];
  language?: string;
  runtime?: string;
  director?: string;
  cast?: Array<{ name: string; role: string; avatar: string }>;
  imdbRating?: number;
  posterUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Administrator sign-in is required.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };
}

async function parseAssistantResponse<T>(resp: Response, endpoint: string, fallbackPrefix: string): Promise<T> {
  const rawText = await resp.text().catch(() => '');
  let data: Record<string, any> | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, any>;
    } catch {
      data = null;
    }
  }

  if (!resp.ok) {
    if (data && typeof data.message === 'string' && data.message.trim()) {
      throw new Error(data.message);
    }
    if (resp.status === 404) {
      throw new Error(
        `Assistant endpoint "${endpoint}" was not found (404). Ensure the backend API / Netlify Functions are deployed.`
      );
    }
    throw new Error(`${fallbackPrefix} (${resp.status})`);
  }

  if (!data) {
    throw new Error(`Assistant endpoint "${endpoint}" returned an unexpected non-JSON response.`);
  }

  return data as T;
}

async function postAssistantJson<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
  const headers = await getAdminAuthHeaders();
  let resp: Response;
  try {
    resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('Network error while contacting the AI Assistant server. Please try again.');
  }

  return parseAssistantResponse<T>(resp, endpoint, 'Assistant request failed');
}

export async function fetchAssistantCapabilities(): Promise<AssistantCapabilities> {
  const headers = await getAdminAuthHeaders();
  let resp: Response;
  try {
    resp = await fetch('/api/assistant/capabilities', { headers });
  } catch {
    throw new Error('Unable to reach the AI Assistant server.');
  }
  return parseAssistantResponse<AssistantCapabilities>(
    resp,
    '/api/assistant/capabilities',
    'Unable to check AI assistant status'
  );
}

export async function requestMovieDetailsFromAssistant(input: {
  query: string;
  contentType: 'movie' | 'tv' | 'web_series';
  languageHint?: string;
}): Promise<GeneratedMovieDetailsResult> {
  return postAssistantJson<GeneratedMovieDetailsResult>('/api/assistant/movie-details', input);
}

export async function requestPosterBriefFromAssistant(input: {
  movieName: string;
  description: string;
  visualStyle?: string;
}): Promise<GeneratedPosterBriefResult> {
  return postAssistantJson<GeneratedPosterBriefResult>('/api/assistant/poster-brief', input);
}

export async function requestCloudflarePosterFromAssistant(input: {
  movieTitle: string;
  visualPrompt: string;
  visualStyle?: string;
}): Promise<GeneratedPosterUploadResult> {
  return postAssistantJson<GeneratedPosterUploadResult>('/api/assistant/movie-poster', input);
}

export async function requestResearchPostFromAssistant(input: {
  topicOrMovie: string;
  focusAngle?: string;
}): Promise<GeneratedResearchPostResult> {
  return postAssistantJson<GeneratedResearchPostResult>('/api/assistant/research-post', input);
}

export async function saveResearchPostDraft(
  draft: Omit<ResearchPostDraft, 'id' | 'authorUid' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<ResearchPostDraft> {
  const user = auth.currentUser;
  if (!user) throw new Error('Administrator sign-in is required to save drafts.');

  const now = new Date().toISOString();
  const id = draft.id || `post_${Date.now()}`;
  const existingSnap = await getDocs(query(collection(db, 'researchPosts'), limit(1))).catch(() => null);
  void existingSnap;

  const payload: ResearchPostDraft = {
    id,
    topic: (draft.topic || 'Untitled Topic').trim().slice(0, 200),
    seoTitle: (draft.seoTitle || draft.topic || 'Untitled Research Post').trim().slice(0, 200),
    seoDescription: (draft.seoDescription || '').trim().slice(0, 400),
    introduction: (draft.introduction || '').trim().slice(0, 4000),
    movieInfo: (draft.movieInfo || '').trim().slice(0, 4000),
    storyOverview: (draft.storyOverview || '').trim().slice(0, 4000),
    castAndProduction: (draft.castAndProduction || '').trim().slice(0, 4000),
    interestingFacts: (draft.interestingFacts || []).slice(0, 20),
    conclusion: (draft.conclusion || '').trim().slice(0, 3000),
    keywords: (draft.keywords || []).slice(0, 25),
    sources: (draft.sources || []).slice(0, 20),
    status: draft.status || 'draft',
    authorUid: user.uid,
    createdAt: now,
    updatedAt: now
  };

  await setDoc(doc(db, 'researchPosts', id), payload, { merge: true });
  return payload;
}

export async function listResearchPostDrafts(): Promise<ResearchPostDraft[]> {
  const snap = await getDocs(
    query(collection(db, 'researchPosts'), orderBy('updatedAt', 'desc'), limit(40))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResearchPostDraft, 'id'>) }));
}

export async function deleteResearchPostDraft(postId: string): Promise<void> {
  await deleteDoc(doc(db, 'researchPosts', postId));
}

export async function logAdminActivity(input: {
  action: string;
  category: AdminActivityEntry['category'];
  summary: string;
  targetId?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;

  const id = `act_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const entry: AdminActivityEntry = {
    id,
    action: input.action.slice(0, 80),
    category: input.category,
    summary: input.summary.slice(0, 300),
    ...(input.targetId ? { targetId: input.targetId.slice(0, 128) } : {}),
    actorUid: user.uid,
    ...(user.email ? { actorEmail: user.email.slice(0, 200) } : {}),
    createdAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'adminActivity', id), entry);
  } catch {
    // Activity logging is best-effort and must never block primary admin workflows
  }
}

export async function listAdminActivity(maxItems = 25): Promise<AdminActivityEntry[]> {
  const snap = await getDocs(
    query(collection(db, 'adminActivity'), orderBy('createdAt', 'desc'), limit(maxItems))
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminActivityEntry, 'id'>) }));
}
