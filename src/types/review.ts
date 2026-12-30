export type ReviewContentType = 'movie' | 'tv' | 'web_series';

export type ReviewStatus = 'active' | 'hidden';

export type ReviewVoteType = 'helpful' | 'not_helpful';

export type ReviewReportReason =
  | 'spam'
  | 'harassment'
  | 'spoilers'
  | 'offensive'
  | 'other';

export type ReviewReportStatus = 'pending' | 'reviewed' | 'dismissed' | 'removed';

export type ReviewSortOption =
  | 'top'
  | 'recent'
  | 'highest'
  | 'lowest'
  | 'helpful';

export interface UserReview {
  id: string;
  movieId: string;
  contentTitle: string;
  contentType: ReviewContentType;
  userId: string;
  userName: string;
  userAvatar?: string;
  userVerified: boolean;
  rating: number; // Integer 1 to 10
  comment: string;
  status: ReviewStatus;
  createdAt: any;
  updatedAt: any;
}

export interface ReviewVote {
  id: string;
  reviewId: string;
  movieId: string;
  userId: string;
  vote: ReviewVoteType;
  createdAt: any;
  updatedAt: any;
}

export interface ReviewReply {
  id: string;
  reviewId: string;
  movieId: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  userVerified: boolean;
  text: string;
  createdAt: any;
  updatedAt: any;
}

export interface ReviewReport {
  id: string;
  reviewId: string;
  movieId: string;
  contentTitle: string;
  reviewAuthorName: string;
  reviewExcerpt: string;
  reporterUid: string;
  reporterName: string;
  reason: ReviewReportReason;
  details?: string;
  status: ReviewReportStatus;
  createdAt: any;
  updatedAt: any;
}

export interface StarDistributionBucket {
  stars: 5 | 4 | 3 | 2 | 1;
  label: string;
  count: number;
  percentage: number;
}

export interface CommunityRatingStats {
  communityRatingOutOf10: number;
  averageStarsOutOf5: number;
  totalRatings: number;
  totalReviews: number;
  helpfulVotes: number;
  notHelpfulVotes: number;
  totalVotes: number;
  helpfulPercentage: number;
  dislikePercentage: number;
  distribution: StarDistributionBucket[];
}

export interface EnrichedUserReview {
  review: UserReview;
  helpfulCount: number;
  notHelpfulCount: number;
  currentUserVote: ReviewVoteType | null;
  replies: ReviewReply[];
  reportedByCurrentUser: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}
