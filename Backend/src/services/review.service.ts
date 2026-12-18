import { Op, type Transaction } from 'sequelize';
import { House, Review, User } from '../models';
import type { ReviewAttributes, ReviewStatus } from '../models';
import { appError } from '../utils/AppError';
import { withTransactionRetry } from '../utils/transaction';
import { recordActivity } from './activityLog.service';
import { createNotification } from './notification.service';
import { bumpPublicCatalogCache } from './publicCatalogCache.service';
import type { RequestContext } from './session.service';
import type { ListAdminReviewsQuery, ModerateReviewInput } from '../validators/support.validator';

const USER_SUMMARY_ATTRIBUTES = ['id', 'fullName', 'phone', 'email'] as const;
const HOUSE_SUMMARY_ATTRIBUTES = ['id', 'name', 'slug'] as const;

interface UserSummary {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
}

interface HouseSummary {
  id: number;
  name: string;
  slug: string;
}

interface ReviewRow extends ReviewAttributes {
  user?: UserSummary | null;
  house?: HouseSummary | null;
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
        description: `Cap nhat danh gia #${reviewId} sang trang thai ${input.status}.`,
        oldData: { status: current },
        newData: { status: input.status },
        context,
      },
      { transaction },
    );

    await createNotification(
      {
        userId: review.getDataValue('userId') as number,
        title: input.status === 'hidden' ? 'Danh gia da bi an' : 'Danh gia da duoc hien thi lai',
        message:
          input.status === 'hidden'
            ? 'Danh gia cua ban da bi quan tri vien an.'
            : 'Danh gia cua ban da duoc quan tri vien hien thi lai.',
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
