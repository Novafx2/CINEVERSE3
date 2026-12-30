import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { MovieItem } from '../types/movie';
import {
  CommunityRatingStats,
  EnrichedUserReview,
  ReviewContentType,
  ReviewReply,
  ReviewReport,
  ReviewReportReason,
  ReviewReportStatus,
  ReviewSortOption,
  ReviewStatus,
  ReviewVote,
  ReviewVoteType,
  StarDistributionBucket,
  UserReview
} from '../types/review';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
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

function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function reportSnapshotFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  onError?: (message: string) => void
): void {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (onError) {
    onError(error instanceof Error ? error.message : 'Unable to load reviews from Firestore.');
  }
}

export function sanitizeContentKey(rawMovieId: string): string {
  const clean = (rawMovieId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return (clean || 'title').slice(0, 128);
}

export function resolveReviewContentType(movie: MovieItem): ReviewContentType {
  if (movie.type === 'movie') return 'movie';
  if (
    movie.contentFormat === 'web_series' ||
    (movie.genres || []).some((g) => g.toLowerCase().includes('web series')) ||
    (movie.filmIndustry || '').toLowerCase().includes('web series')
  ) {
    return 'web_series';
  }
  return 'tv';
}

export function buildReviewId(movieId: string, userId: string): string {
  return `${sanitizeContentKey(movieId)}_${userId}`.slice(0, 260);
}

export function buildVoteId(reviewId: string, userId: string): string {
  return `${reviewId}_${userId}`.slice(0, 260);
}

export function buildReportId(reviewId: string, userId: string): string {
  return `${reviewId}_${userId}`.slice(0, 260);
}

export function toTimestampMs(val: any): number {
  if (!val) return 0;
  if (typeof val?.toMillis === 'function') return val.toMillis();
  if (typeof val?.seconds === 'number') return val.seconds * 1000;
  if (typeof val === 'string' || typeof val === 'number') {
    const parsed = new Date(val).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function formatReviewDate(val: any): string {
  const ms = toTimestampMs(val);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

export function ratingToFiveStarBucket(rating1To10: number): 5 | 4 | 3 | 2 | 1 {
  const clamped = Math.min(10, Math.max(1, Math.round(rating1To10)));
  if (clamped >= 9) return 5;
  if (clamped >= 7) return 4;
  if (clamped >= 5) return 3;
  if (clamped >= 3) return 2;
  return 1;
}

export function computeCommunityRatingStats(
  reviews: UserReview[],
  votes: ReviewVote[]
): CommunityRatingStats {
  const activeReviews = reviews.filter((r) => r.status === 'active');
  const activeReviewIds = new Set(activeReviews.map((r) => r.id));
  const totalRatings = activeReviews.length;

  let ratingSum = 0;
  const bucketCounts: Record<1 | 2 | 3 | 4 | 5, number> = {
    5: 0,
    4: 0,
    3: 0,
    2: 0,
    1: 0
  };

  for (const rev of activeReviews) {
    const safeRating = Math.min(10, Math.max(1, Math.round(Number(rev.rating) || 0)));
    ratingSum += safeRating;
    const starBucket = ratingToFiveStarBucket(safeRating);
    bucketCounts[starBucket] += 1;
  }

  const exactMeanOutOf10 = totalRatings > 0 ? ratingSum / totalRatings : 0;
  const communityRatingOutOf10 =
    totalRatings > 0 ? Number(exactMeanOutOf10.toFixed(1)) : 0;
  const averageStarsOutOf5 =
    totalRatings > 0 ? Number((exactMeanOutOf10 / 2).toFixed(1)) : 0;

  const distribution: StarDistributionBucket[] = ([5, 4, 3, 2, 1] as const).map((stars) => {
    const count = bucketCounts[stars];
    const percentage = totalRatings > 0 ? Math.round((count / totalRatings) * 100) : 0;
    return {
      stars,
      label: `${stars} ${stars === 1 ? 'Star' : 'Stars'}`,
      count,
      percentage
    };
  });

  let helpfulVotes = 0;
  let notHelpfulVotes = 0;
  for (const v of votes) {
    if (!activeReviewIds.has(v.reviewId)) continue;
    if (v.vote === 'helpful') helpfulVotes += 1;
    else if (v.vote === 'not_helpful') notHelpfulVotes += 1;
  }

  const totalVotes = helpfulVotes + notHelpfulVotes;
  const helpfulPercentage = totalVotes > 0 ? Math.round((helpfulVotes / totalVotes) * 100) : 0;
  const dislikePercentage = totalVotes > 0 ? 100 - helpfulPercentage : 0;

  return {
    communityRatingOutOf10,
    averageStarsOutOf5,
    totalRatings,
    totalReviews: totalRatings,
    helpfulVotes,
    notHelpfulVotes,
    totalVotes,
    helpfulPercentage,
    dislikePercentage,
    distribution
  };
}

export function buildEnrichedReviews(
  reviews: UserReview[],
  votes: ReviewVote[],
  replies: ReviewReply[],
  currentUserId?: string | null,
  currentUserReportedReviewIds?: Set<string>
): EnrichedUserReview[] {
  const votesByReview = new Map<string, { helpful: number; notHelpful: number; mine: ReviewVoteType | null }>();
  for (const v of votes) {
    const entry = votesByReview.get(v.reviewId) || { helpful: 0, notHelpful: 0, mine: null };
    if (v.vote === 'helpful') entry.helpful += 1;
    else if (v.vote === 'not_helpful') entry.notHelpful += 1;
    if (currentUserId && v.userId === currentUserId) {
      entry.mine = v.vote;
    }
    votesByReview.set(v.reviewId, entry);
  }

  const repliesByReview = new Map<string, ReviewReply[]>();
  for (const rep of replies) {
    const list = repliesByReview.get(rep.reviewId) || [];
    list.push(rep);
    repliesByReview.set(rep.reviewId, list);
  }

  repliesByReview.forEach((list) => {
    list.sort((a, b) => toTimestampMs(a.createdAt) - toTimestampMs(b.createdAt));
  });

  return reviews
    .filter((r) => r.status === 'active')
    .map((review) => {
      const voteMeta = votesByReview.get(review.id) || { helpful: 0, notHelpful: 0, mine: null };
      return {
        review,
        helpfulCount: voteMeta.helpful,
        notHelpfulCount: voteMeta.notHelpful,
        currentUserVote: voteMeta.mine,
        replies: repliesByReview.get(review.id) || [],
        reportedByCurrentUser: Boolean(currentUserReportedReviewIds?.has(review.id)),
        createdAtMs: toTimestampMs(review.createdAt),
        updatedAtMs: toTimestampMs(review.updatedAt)
      };
    });
}

export function sortEnrichedReviews(
  items: EnrichedUserReview[],
  sortBy: ReviewSortOption
): EnrichedUserReview[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (sortBy === 'recent') {
      return b.createdAtMs - a.createdAtMs;
    }
    if (sortBy === 'highest') {
      if (b.review.rating !== a.review.rating) return b.review.rating - a.review.rating;
      if (b.helpfulCount !== a.helpfulCount) return b.helpfulCount - a.helpfulCount;
      return b.createdAtMs - a.createdAtMs;
    }
    if (sortBy === 'lowest') {
      if (a.review.rating !== b.review.rating) return a.review.rating - b.review.rating;
      if (b.helpfulCount !== a.helpfulCount) return b.helpfulCount - a.helpfulCount;
      return b.createdAtMs - a.createdAtMs;
    }
    if (sortBy === 'helpful') {
      if (b.helpfulCount !== a.helpfulCount) return b.helpfulCount - a.helpfulCount;
      const netA = a.helpfulCount - a.notHelpfulCount;
      const netB = b.helpfulCount - b.notHelpfulCount;
      if (netB !== netA) return netB - netA;
      return b.createdAtMs - a.createdAtMs;
    }
    // 'top': balanced quality score combining net helpfulness, helpful volume, and rating
    const scoreA = (a.helpfulCount - a.notHelpfulCount) * 2 + a.helpfulCount * 0.5 + a.review.rating * 0.25;
    const scoreB = (b.helpfulCount - b.notHelpfulCount) * 2 + b.helpfulCount * 0.5 + b.review.rating * 0.25;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.createdAtMs - a.createdAtMs;
  });
  return copy;
}

export interface TitleReviewsSubscriptionCallbacks {
  onReviews: (reviews: UserReview[]) => void;
  onVotes: (votes: ReviewVote[]) => void;
  onReplies: (replies: ReviewReply[]) => void;
  onOwnReports: (reportedReviewIds: Set<string>) => void;
  onError?: (message: string) => void;
}

export function subscribeToTitleReviewsBundle(
  rawMovieId: string,
  currentUserId: string | null | undefined,
  callbacks: TitleReviewsSubscriptionCallbacks
): () => void {
  const movieId = sanitizeContentKey(rawMovieId);

  const reviewsQuery = query(
    collection(db, 'reviews'),
    where('movieId', '==', movieId),
    where('status', '==', 'active'),
    limit(150)
  );
  const unsubReviews = onSnapshot(
    reviewsQuery,
    (snap) => {
      const list: UserReview[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<UserReview, 'id'>) });
      });
      callbacks.onReviews(list);
    },
    (err) => reportSnapshotFirestoreError(err, OperationType.LIST, 'reviews', callbacks.onError)
  );

  const votesQuery = query(
    collection(db, 'reviewVotes'),
    where('movieId', '==', movieId),
    limit(500)
  );
  const unsubVotes = onSnapshot(
    votesQuery,
    (snap) => {
      const list: ReviewVote[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<ReviewVote, 'id'>) });
      });
      callbacks.onVotes(list);
    },
    (err) => reportSnapshotFirestoreError(err, OperationType.LIST, 'reviewVotes', callbacks.onError)
  );

  const repliesQuery = query(
    collection(db, 'reviewReplies'),
    where('movieId', '==', movieId),
    limit(500)
  );
  const unsubReplies = onSnapshot(
    repliesQuery,
    (snap) => {
      const list: ReviewReply[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...(d.data() as Omit<ReviewReply, 'id'>) });
      });
      callbacks.onReplies(list);
    },
    (err) => reportSnapshotFirestoreError(err, OperationType.LIST, 'reviewReplies', callbacks.onError)
  );

  let unsubReports: (() => void) | null = null;
  if (currentUserId) {
    const ownReportsQuery = query(
      collection(db, 'reviewReports'),
      where('reporterUid', '==', currentUserId),
      where('movieId', '==', movieId),
      limit(50)
    );
    unsubReports = onSnapshot(
      ownReportsQuery,
      (snap) => {
        const ids = new Set<string>();
        snap.forEach((d) => {
          const data = d.data() as Partial<ReviewReport>;
          if (data.reviewId) ids.add(data.reviewId);
        });
        callbacks.onOwnReports(ids);
      },
      (err) => reportSnapshotFirestoreError(err, OperationType.LIST, 'reviewReports', callbacks.onError)
    );
  } else {
    callbacks.onOwnReports(new Set<string>());
  }

  return () => {
    unsubReviews();
    unsubVotes();
    unsubReplies();
    if (unsubReports) unsubReports();
  };
}

export async function submitOrUpdateUserReview(params: {
  movie: MovieItem;
  userId: string;
  userName: string;
  userAvatar?: string;
  emailVerified: boolean;
  rating: number;
  comment: string;
}): Promise<{ created: boolean; reviewId: string }> {
  const movieId = sanitizeContentKey(params.movie.id);
  const reviewId = buildReviewId(movieId, params.userId);
  const reviewPath = `reviews/${reviewId}`;
  const reviewRef = doc(db, 'reviews', reviewId);

  const safeRating = Math.min(10, Math.max(1, Math.round(params.rating)));
  const cleanComment = params.comment.trim().slice(0, 2000);
  if (!cleanComment) {
    throw new Error('Please write a review before submitting.');
  }

  const safeTitle = (params.movie.title || 'Untitled').trim().slice(0, 200) || 'Untitled';
  const safeName = (params.userName || 'Cineverse Member').trim().slice(0, 120) || 'Cineverse Member';
  const safeAvatar = (params.userAvatar || '').trim().slice(0, 1000);
  const safeVerified = Boolean(params.emailVerified);
  const contentType = resolveReviewContentType(params.movie);

  try {
    let created = true;
    await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(reviewRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as Partial<UserReview>;
        if (existingData.status === 'hidden') {
          throw new Error('This review was hidden by a moderator and cannot be edited.');
        }
        created = false;
        tx.update(reviewRef, {
          rating: safeRating,
          comment: cleanComment,
          userName: safeName,
          userAvatar: safeAvatar,
          userVerified: safeVerified,
          updatedAt: serverTimestamp()
        });
      } else {
        created = true;
        tx.set(reviewRef, {
          id: reviewId,
          movieId,
          contentTitle: safeTitle,
          contentType,
          userId: params.userId,
          userName: safeName,
          userAvatar: safeAvatar,
          userVerified: safeVerified,
          rating: safeRating,
          comment: cleanComment,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    });
    return { created, reviewId };
  } catch (error) {
    if (error instanceof Error && error.message.includes('hidden by a moderator')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, reviewPath);
  }
}

export async function deleteOwnReview(reviewId: string): Promise<void> {
  const path = `reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function castReviewVote(params: {
  reviewId: string;
  reviewAuthorUid: string;
  movieId: string;
  userId: string;
  vote: ReviewVoteType;
}): Promise<'added' | 'updated' | 'removed'> {
  if (params.reviewAuthorUid === params.userId) {
    throw new Error('You cannot vote on your own review.');
  }

  const movieId = sanitizeContentKey(params.movieId);
  const voteId = buildVoteId(params.reviewId, params.userId);
  const votePath = `reviewVotes/${voteId}`;
  const reviewRef = doc(db, 'reviews', params.reviewId);
  const voteRef = doc(db, 'reviewVotes', voteId);

  try {
    let outcome: 'added' | 'updated' | 'removed' = 'added';
    await runTransaction(db, async (tx) => {
      const reviewSnap = await tx.get(reviewRef);
      if (!reviewSnap.exists()) {
        throw new Error('This review is no longer available.');
      }
      if (reviewSnap.data()?.userId === params.userId) {
        throw new Error('You cannot vote on your own review.');
      }

      const existingVoteSnap = await tx.get(voteRef);
      if (existingVoteSnap.exists()) {
        const currentVote = existingVoteSnap.data()?.vote as ReviewVoteType | undefined;
        if (currentVote === params.vote) {
          outcome = 'removed';
          tx.delete(voteRef);
        } else {
          outcome = 'updated';
          tx.update(voteRef, {
            vote: params.vote,
            updatedAt: serverTimestamp()
          });
        }
      } else {
        outcome = 'added';
        tx.set(voteRef, {
          id: voteId,
          reviewId: params.reviewId,
          movieId,
          userId: params.userId,
          vote: params.vote,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    });
    return outcome;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('own review') || error.message.includes('no longer available'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, votePath);
  }
}

export async function submitReviewReply(params: {
  reviewId: string;
  movieId: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  emailVerified: boolean;
  text: string;
}): Promise<string> {
  const cleanText = params.text.trim().slice(0, 500);
  if (!cleanText) {
    throw new Error('Please write a reply before posting.');
  }
  const movieId = sanitizeContentKey(params.movieId);
  const replyId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `reviewReplies/${replyId}`;

  try {
    await setDoc(doc(db, 'reviewReplies', replyId), {
      id: replyId,
      reviewId: params.reviewId,
      movieId,
      userId: params.userId,
      userName: (params.userName || 'Cineverse Member').trim().slice(0, 120) || 'Cineverse Member',
      userAvatar: (params.userAvatar || '').trim().slice(0, 1000),
      userVerified: Boolean(params.emailVerified),
      text: cleanText,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return replyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReviewReply(replyId: string): Promise<void> {
  const path = `reviewReplies/${replyId}`;
  try {
    await deleteDoc(doc(db, 'reviewReplies', replyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitReviewReport(params: {
  review: UserReview;
  reporterUid: string;
  reporterName: string;
  reason: ReviewReportReason;
  details?: string;
}): Promise<void> {
  if (params.review.userId === params.reporterUid) {
    throw new Error('You cannot report your own review.');
  }

  const reportId = buildReportId(params.review.id, params.reporterUid);
  const path = `reviewReports/${reportId}`;
  const cleanDetails = (params.details || '').trim().slice(0, 500);
  const payload: Record<string, unknown> = {
    id: reportId,
    reviewId: params.review.id,
    movieId: sanitizeContentKey(params.review.movieId),
    contentTitle: (params.review.contentTitle || 'Untitled').slice(0, 200),
    reviewAuthorName: (params.review.userName || 'Member').slice(0, 120),
    reviewExcerpt: (params.review.comment || 'Review content').slice(0, 300),
    reporterUid: params.reporterUid,
    reporterName: (params.reporterName || 'Member').slice(0, 120),
    reason: params.reason,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (cleanDetails) {
    payload.details = cleanDetails;
  }

  try {
    await setDoc(doc(db, 'reviewReports', reportId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllReviewsForAdmin(): Promise<{
  reviews: UserReview[];
  reports: ReviewReport[];
  votes: ReviewVote[];
}> {
  try {
    const [reviewsSnap, reportsSnap, votesSnap] = await Promise.all([
      getDocs(query(collection(db, 'reviews'), limit(300))),
      getDocs(query(collection(db, 'reviewReports'), limit(300))),
      getDocs(query(collection(db, 'reviewVotes'), limit(500)))
    ]);

    const reviews: UserReview[] = [];
    reviewsSnap.forEach((d) => {
      reviews.push({ id: d.id, ...(d.data() as Omit<UserReview, 'id'>) });
    });
    reviews.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));

    const reports: ReviewReport[] = [];
    reportsSnap.forEach((d) => {
      reports.push({ id: d.id, ...(d.data() as Omit<ReviewReport, 'id'>) });
    });
    reports.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));

    const votes: ReviewVote[] = [];
    votesSnap.forEach((d) => {
      votes.push({ id: d.id, ...(d.data() as Omit<ReviewVote, 'id'>) });
    });

    return { reviews, reports, votes };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function moderateReviewStatus(
  reviewId: string,
  nextStatus: ReviewStatus
): Promise<void> {
  const path = `reviews/${reviewId}`;
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      status: nextStatus,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminRemoveReviewAndResolveReports(reviewId: string): Promise<void> {
  const path = `reviews/${reviewId}`;
  try {
    const [votesSnap, repliesSnap, reportsSnap] = await Promise.all([
      getDocs(query(collection(db, 'reviewVotes'), where('reviewId', '==', reviewId), limit(300))),
      getDocs(query(collection(db, 'reviewReplies'), where('reviewId', '==', reviewId), limit(300))),
      getDocs(query(collection(db, 'reviewReports'), where('reviewId', '==', reviewId), limit(100)))
    ]);

    const batch = writeBatch(db);
    batch.delete(doc(db, 'reviews', reviewId));
    votesSnap.forEach((d) => batch.delete(d.ref));
    repliesSnap.forEach((d) => batch.delete(d.ref));
    reportsSnap.forEach((d) =>
      batch.update(d.ref, {
        status: 'removed',
        updatedAt: serverTimestamp()
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateReviewReportStatus(
  reportId: string,
  status: Extract<ReviewReportStatus, 'reviewed' | 'dismissed'>
): Promise<void> {
  const path = `reviewReports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reviewReports', reportId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
