import { Op, QueryTypes, UniqueConstraintError, type Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { env } from '../config/env';
import { Contract, House, Review, Room, User } from '../models';
import type {
  ContractStatus,
  ReviewAttributes,
  ReviewStatus,
} from '../models';
import * as listingRepository from '../repositories/listing.repository';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { createNotification } from './notification.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import type { RequestContext } from './session.service';
import type {
  CreateReviewInput,
  ListAdminReviewsQuery,
  ListHouseReviewsQuery,
  ListMyReviewsQuery,
  ListPublicReviewsQuery,
  ModerateReviewInput,
  ReplyReviewInput,
  UpdateReviewInput,
} from '../validators/support.validator';

const USER_SUMMARY_ATTRIBUTES = ['id', 'fullName', 'phone', 'email'] as const;
const PUBLIC_USER_SUMMARY_ATTRIBUTES = ['id', 'fullName'] as const;
const HOUSE_SUMMARY_ATTRIBUTES = ['id', 'name', 'slug'] as const;
const REVIEW_ELIGIBLE_CONTRACT_STATUSES: ContractStatus[] = [
  'finished',
  'liquidated',
  'terminated',
];
const REVIEW_EDIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

interface UserSummary {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
}

interface PublicUserSummary {
  id: number;
  fullName: string;
}

interface HouseSummary {
  id: number;
  name: string;
  slug: string;
}

interface ReviewRow extends ReviewAttributes {
  user?: UserSummary | PublicUserSummary | null;
  house?: HouseSummary | null;
}

export interface ReviewSummary {
  averageRating: number;
  reviewCount: number;
}

const toPlain = (value: unknown): Record<string, unknown> => {
  const candidate = value as { toJSON?: () => Record<string, unknown> };
  return typeof candidate.toJSON === 'function'
    ? candidate.toJSON()
    : (value as Record<string, unknown>);
};

const serializeReview = (row: unknown) => {
  const plain = toPlain(row) as unknown as ReviewRow;
  return {
    id: plain.id,
    houseId: plain.houseId,
    userId: plain.userId,
    contractId: plain.contractId,
    rating: plain.rating,
    comment: plain.comment,
    status: plain.status,
    landlordReply: plain.landlordReply,
    repliedAt: plain.repliedAt,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    user: plain.user ?? null,
    house: plain.house ?? null,
  };
};

const findReviewWithRelations = async (reviewId: number) => {
  const row = await Review.findByPk(reviewId, {
    include: [
      { model: User, as: 'user', attributes: [...USER_SUMMARY_ATTRIBUTES], required: false },
      { model: House, as: 'house', attributes: [...HOUSE_SUMMARY_ATTRIBUTES], required: false },
    ],
  });
  if (row === null) throw appError('REVIEW_NOT_FOUND');
  return row;
};

export const listReviews = async (query: ListAdminReviewsQuery) => {
  const search = query.search?.trim();
  const rows = await Review.findAndCountAll({
    where: {
      ...(query.status === undefined ? {} : { status: query.status }),
      ...(query.houseId === undefined ? {} : { houseId: query.houseId }),
      ...(query.rating === undefined ? {} : { rating: query.rating }),
      ...(search === undefined || search === ''
        ? {}
        : {
            [Op.or]: [
              { comment: { [Op.like]: `%${search}%` } },
              { landlordReply: { [Op.like]: `%${search}%` } },
            ],
          }),
    },
    include: [
      { model: User, as: 'user', attributes: [...USER_SUMMARY_ATTRIBUTES], required: false },
      { model: House, as: 'house', attributes: [...HOUSE_SUMMARY_ATTRIBUTES], required: false },
    ],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return {
    items: rows.rows.map(serializeReview),
    total: rows.count,
  };
};

export const moderateReview = async (
  adminId: number,
  reviewId: number,
  input: ModerateReviewInput,
  context?: RequestContext,
) => {
  const changed = await withTransactionRetry(async (transaction: Transaction) => {
    const review = await Review.findByPk(reviewId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (review === null) throw appError('REVIEW_NOT_FOUND');

    const current = review.getDataValue('status') as ReviewStatus;
    if (current === input.status) return false;

    await review.update({ status: input.status }, { transaction });

    await recordActivity(
      {
        userId: adminId,
        actionType: input.status === 'hidden' ? 'review.hide' : 'review.show',
        entityType: 'review',
        entityId: reviewId,
        description: `Cập nhật đánh giá #${reviewId} sang trạng thái ${input.status === 'hidden' ? 'đã ẩn' : 'hiển thị'}.`,
        oldData: { status: current },
        newData: { status: input.status },
        context,
      },
      { transaction },
    );

    await createNotification(
      {
        userId: review.getDataValue('userId') as number,
          title: input.status === 'hidden' ? 'Đánh giá đã bị ẩn' : 'Đánh giá đã được hiển thị lại',
          message:
            input.status === 'hidden'
              ? 'Đánh giá của bạn đã bị quản trị viên ẩn.'
              : 'Đánh giá của bạn đã được quản trị viên hiển thị lại.',
        type: 'system',
        relatedType: 'review',
        relatedId: reviewId,
      },
      transaction,
    );

    return true;
  });

  if (changed) {
    await bumpPublicCatalogCache();
  }

  return serializeReview(await findReviewWithRelations(reviewId));
};

const serializePublicReview = (row: unknown) => {
  const plain = toPlain(row) as unknown as ReviewRow;
  const user =
    plain.user === undefined || plain.user === null
      ? null
      : { id: plain.user.id, fullName: plain.user.fullName };

  return {
    id: plain.id,
    houseId: plain.houseId,
    rating: plain.rating,
    comment: plain.comment,
    landlordReply: plain.landlordReply,
    repliedAt: plain.repliedAt,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    user,
  };
};

const serializeOwnReview = (row: unknown) => {
  const plain = toPlain(row) as unknown as ReviewRow;

  return {
    id: plain.id,
    houseId: plain.houseId,
    userId: plain.userId,
    contractId: plain.contractId,
    rating: plain.rating,
    comment: plain.comment,
    status: plain.status,
    landlordReply: plain.landlordReply,
    repliedAt: plain.repliedAt,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    house: plain.house ?? null,
  };
};

const serializeHouseReview = (row: unknown) => {
  const plain = toPlain(row) as unknown as ReviewRow;
  const user =
    plain.user === undefined || plain.user === null
      ? null
      : { id: plain.user.id, fullName: plain.user.fullName };

  return {
    id: plain.id,
    houseId: plain.houseId,
    userId: plain.userId,
    contractId: plain.contractId,
    rating: plain.rating,
    comment: plain.comment,
    status: plain.status,
    landlordReply: plain.landlordReply,
    repliedAt: plain.repliedAt,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    user,
  };
};

const findReviewForOwner = async (reviewId: number) => {
  const row = await Review.findByPk(reviewId, {
    include: [
      { model: House, as: 'house', attributes: [...HOUSE_SUMMARY_ATTRIBUTES], required: false },
    ],
  });
  if (row === null) throw appError('REVIEW_NOT_FOUND');
  return row;
};

const findReviewForHouse = async (reviewId: number) => {
  const row = await Review.findByPk(reviewId, {
    include: [
      {
        model: User,
        as: 'user',
        attributes: [...PUBLIC_USER_SUMMARY_ATTRIBUTES],
        required: false,
      },
    ],
  });
  if (row === null) throw appError('REVIEW_NOT_FOUND');
  return row;
};

const normalizeComment = (comment: string | null | undefined): string | null =>
  comment === undefined || comment === null || comment.trim() === '' ? null : comment.trim();

export const createReview = async (userId: number, input: CreateReviewInput) => {
  let reviewId: number;

  try {
    reviewId = await withTransactionRetry(async (transaction: Transaction) => {
      const contract = await Contract.findByPk(input.contractId, {
        attributes: ['id', 'roomId', 'tenantId', 'landlordId', 'status'],
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (contract === null) throw appError('CONTRACT_NOT_FOUND');

      if (Number(contract.get('tenantId')) !== userId) {
        throw appError('REVIEW_NOT_ELIGIBLE');
      }

      const contractStatus = contract.get('status') as ContractStatus;
      if (!REVIEW_ELIGIBLE_CONTRACT_STATUSES.includes(contractStatus)) {
        throw appError('REVIEW_NOT_ELIGIBLE');
      }

      const existing = await Review.findOne({
        where: { contractId: input.contractId },
        transaction,
      });
      if (existing !== null) throw appError('REVIEW_ALREADY_EXISTS');

      const room = await Room.findByPk(Number(contract.get('roomId')), {
        attributes: ['id', 'houseId'],
        transaction,
      });
      if (room === null) throw appError('REVIEW_NOT_ELIGIBLE');

      const house = await House.findByPk(Number(room.get('houseId')), {
        attributes: ['id', 'landlordId'],
        transaction,
      });
      if (house === null) throw appError('REVIEW_NOT_ELIGIBLE');

      const review = await Review.create(
        {
          houseId: Number(room.get('houseId')),
          userId,
          contractId: input.contractId,
          rating: input.rating,
          comment: normalizeComment(input.comment),
          status: 'visible',
          landlordReply: null,
          repliedAt: null,
        },
        { transaction },
      );

      const createdReviewId = Number(review.get('id'));
      await createNotification(
        {
          userId: Number(house.get('landlordId')),
          title: 'Có đánh giá mới',
          message: `Người thuê đã để lại đánh giá ${input.rating} sao cho nhà của bạn.`,
          type: 'system',
          relatedType: 'review',
          relatedId: createdReviewId,
        },
        transaction,
      );

      return createdReviewId;
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      throw appError('REVIEW_ALREADY_EXISTS');
    }
    throw error;
  }

  return serializeOwnReview(await findReviewForOwner(reviewId));
};

export const updateReview = async (
  userId: number,
  reviewId: number,
  input: UpdateReviewInput,
) => {
  await withTransactionRetry(async (transaction: Transaction) => {
    const review = await Review.findByPk(reviewId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (review === null) throw appError('REVIEW_NOT_FOUND');
    if (Number(review.get('userId')) !== userId) throw appError('FORBIDDEN');

    const createdAt = review.get('createdAt') as Date;
    if (
      Date.now() - new Date(createdAt).getTime() >
      REVIEW_EDIT_WINDOW_MS
    ) {
      throw appError('REVIEW_EDIT_WINDOW_CLOSED');
    }

    const updates: Partial<Pick<ReviewAttributes, 'rating' | 'comment'>> = {};
    if (input.rating !== undefined) updates.rating = input.rating;
    if (input.comment !== undefined) updates.comment = normalizeComment(input.comment);

    await review.update(updates, { transaction });
    return reviewId;
  });

  return serializeOwnReview(await findReviewForOwner(reviewId));
};

export const replyReview = async (
  landlordId: number,
  reviewId: number,
  input: ReplyReviewInput,
) => {
  await withTransactionRetry(async (transaction: Transaction) => {
    const review = await Review.findByPk(reviewId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (review === null) throw appError('REVIEW_NOT_FOUND');

    const house = await House.findByPk(Number(review.get('houseId')), {
      attributes: ['id', 'landlordId'],
      transaction,
    });
    if (house === null) throw appError('HOUSE_NOT_FOUND');
    if (Number(house.get('landlordId')) !== landlordId) throw appError('FORBIDDEN');

    if (review.get('landlordReply') !== null) {
      throw appError('REVIEW_ALREADY_REPLIED');
    }

    await review.update(
      {
        landlordReply: input.message.trim(),
        repliedAt: new Date(),
      },
      { transaction },
    );

    await createNotification(
      {
        userId: Number(review.get('userId')),
        title: 'Chủ trọ đã phản hồi đánh giá',
        message: 'Chủ trọ đã phản hồi đánh giá của bạn.',
        type: 'system',
        relatedType: 'review',
        relatedId: reviewId,
      },
      transaction,
    );

    return reviewId;
  });

  return serializeHouseReview(await findReviewForHouse(reviewId));
};

export const listMyReviews = async (userId: number, query: ListMyReviewsQuery) => {
  const rows = await Review.findAndCountAll({
    where: { userId },
    include: [
      { model: House, as: 'house', attributes: [...HOUSE_SUMMARY_ATTRIBUTES], required: false },
    ],
    order: [['createdAt', 'DESC'], ['id', 'DESC']],
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });

  return {
    items: rows.rows.map(serializeOwnReview),
    total: Number(rows.count),
  };
};

export const listHouseReviews = async (
  houseId: number,
  query: ListHouseReviewsQuery,
) => {
  const [rows, summary] = await Promise.all([
    Review.findAndCountAll({
      where: {
        houseId,
        ...(query.status === undefined ? {} : { status: query.status }),
      },
      include: [
        {
          model: User,
          as: 'user',
          attributes: [...PUBLIC_USER_SUMMARY_ATTRIBUTES],
          required: false,
        },
      ],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    }),
    getHouseReviewSummary(houseId),
  ]);

  return {
    items: rows.rows.map(serializeHouseReview),
    total: Number(rows.count),
    summary,
  };
};

export const getHouseReviewSummary = async (
  houseId: number | null,
): Promise<ReviewSummary> => {
  if (houseId === null) {
    return { averageRating: 0, reviewCount: 0 };
  }

  const rows = await sequelize.query<{
    averageRating: string | number | null;
    reviewCount: string | number;
  }>(
    `SELECT AVG(rating) AS averageRating, COUNT(id) AS reviewCount
       FROM reviews
      WHERE houseId = :houseId AND status = 'visible'`,
    { replacements: { houseId }, type: QueryTypes.SELECT },
  );

  const raw = rows[0];
  const reviewCount = Number(raw?.reviewCount ?? 0);
  const average = reviewCount === 0 ? 0 : Number(raw?.averageRating ?? 0);

  return {
    averageRating:
      Number.isFinite(average) && average > 0 ? Math.round(average * 100) / 100 : 0,
    reviewCount,
  };
};

const listVisibleHouseReviews = async (
  houseId: number,
  query: ListPublicReviewsQuery,
) => {
  const [rows, summary] = await Promise.all([
    Review.findAndCountAll({
      where: { houseId, status: 'visible' },
      include: [
        {
          model: User,
          as: 'user',
          attributes: [...PUBLIC_USER_SUMMARY_ATTRIBUTES],
          required: false,
        },
      ],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    }),
    getHouseReviewSummary(houseId),
  ]);

  return {
    items: rows.rows.map(serializePublicReview),
    total: Number(rows.count),
    summary,
  };
};

export const listPublicHouseReviews = async (
  houseId: number,
  query: ListPublicReviewsQuery,
) => {
  const house = await House.findOne({
    where: { id: houseId, listingStatus: 'published' },
    attributes: ['id'],
  });
  if (house === null) throw appError('HOUSE_NOT_FOUND');

  return listVisibleHouseReviews(houseId, query);
};

export const listPublicListingReviews = async (
  slug: string,
  query: ListPublicReviewsQuery,
) => {
  const listing = await listingRepository.getPublicListingBySlug(
    slug,
    env.public.includePartiallyRented,
  );
  if (listing === null) throw appError('LISTING_NOT_FOUND');

  const houseId = listing.effectiveHouseId ?? null;
  if (houseId === null) {
    return {
      items: [],
      total: 0,
      summary: { averageRating: 0, reviewCount: 0 },
    };
  }

  return listVisibleHouseReviews(houseId, query);
};
