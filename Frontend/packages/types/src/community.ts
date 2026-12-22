export interface ReviewSummary {
  averageRating: number;
  reviewCount: number;
}

export interface PublicReview {
  id: number;
  houseId: number;
  rating: number;
  comment: string | null;
  landlordReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: number; fullName: string | null } | null;
}

export interface OwnReview {
  id: number;
  houseId: number;
  userId: number;
  contractId: number | null;
  rating: number;
  comment: string | null;
  status: "visible" | "hidden";
  landlordReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  house: { id: number; name: string; slug: string } | null;
}

export interface HouseReview {
  id: number;
  houseId: number;
  userId: number;
  contractId: number | null;
  rating: number;
  comment: string | null;
  status: "visible" | "hidden";
  landlordReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: number; fullName: string | null } | null;
}

export interface ReviewPage {
  items: PublicReview[];
  summary: ReviewSummary;
}

export interface HouseReviewPage {
  items: HouseReview[];
  summary: ReviewSummary;
}

export interface CreateReviewInput {
  contractId: number;
  rating: number;
  comment?: string | null;
}

export interface UpdateReviewInput {
  rating?: number;
  comment?: string | null;
}

export const REPORT_REASONS = [
  "fraud",
  "wrong_info",
  "inappropriate",
  "spam",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_TARGET_TYPES = [
  "house",
  "room",
  "review",
  "user",
  "listing",
] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export interface CreateReportInput {
  targetType: ReportTargetType;
  targetId: number;
  reason: ReportReason;
  description?: string;
}

export interface CreatedReport {
  id: number;
  reporterId: number;
  targetType: ReportTargetType;
  targetId: number;
  reason: ReportReason;
  description: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  handledBy: number | null;
  handledAt: string | null;
  createdAt: string;
}
