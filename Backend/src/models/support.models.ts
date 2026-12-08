import { DataTypes } from 'sequelize';
import {
  defineModel,
  type CreatedAtOnly,
  type CreationOf,
  type Timestamps,
} from './types';

export const MAINTENANCE_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type MaintenancePriority = (typeof MAINTENANCE_PRIORITIES)[number];

export const MAINTENANCE_STATUSES = [
  'open',
  'assigned',
  'processing',
  'fixed',
  'rejected',
  'canceled',
] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const MAINTENANCE_COST_BEARERS = ['landlord', 'tenant', 'none'] as const;
export type MaintenanceCostBearer = (typeof MAINTENANCE_COST_BEARERS)[number];

export const REVIEW_STATUSES = ['visible', 'hidden'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REPORT_TARGET_TYPES = ['house', 'room', 'review', 'user'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const REPORT_REASONS = [
  'fraud',
  'wrong_info',
  'inappropriate',
  'spam',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = ['open', 'reviewing', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'bill',
  'payment',
  'contract',
  'deposit',
  'request',
  'maintenance',
  'payout',
  'system',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_CHANNELS = ['in_app', 'push', 'email', 'sms'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export interface MaintenanceRequestAttributes extends Timestamps {
  id: number;
  roomId: number;
  contractId: number | null;
  tenantId: number;
  title: string;
  description: string | null;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  assignedTo: number | null;
  rejectReason: string | null;
  estimatedCost: string | null;
  actualCost: string | null;
  costBearer: MaintenanceCostBearer;
  chargeBillId: number | null;
  resolvedAt: Date | null;
}

export type MaintenanceRequestCreationAttributes = CreationOf<
  MaintenanceRequestAttributes,
  'id' | 'priority' | 'status' | 'costBearer' | 'chargeBillId' | 'createdAt' | 'updatedAt'
>;

export const MaintenanceRequest = defineModel<
  MaintenanceRequestAttributes,
  MaintenanceRequestCreationAttributes
>(
  'MaintenanceRequest',
  'maintenance_requests',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    contractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    tenantId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    title: { type: DataTypes.STRING(255), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    priority: {
      type: DataTypes.ENUM(...MAINTENANCE_PRIORITIES),
      allowNull: false,
      defaultValue: 'low',
    },
    status: {
      type: DataTypes.ENUM(...MAINTENANCE_STATUSES),
      allowNull: false,
      defaultValue: 'open',
    },
    assignedTo: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    rejectReason: { type: DataTypes.STRING(500), allowNull: true },
    estimatedCost: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    actualCost: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    costBearer: {
      type: DataTypes.ENUM(...MAINTENANCE_COST_BEARERS),
      allowNull: false,
      defaultValue: 'none',
    },
    chargeBillId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    resolvedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface MaintenanceImageAttributes extends CreatedAtOnly {
  id: number;
  requestId: number;
  mediaId: number;
}

export type MaintenanceImageCreationAttributes = CreationOf<
  MaintenanceImageAttributes,
  'id' | 'createdAt'
>;

export const MaintenanceImage = defineModel<
  MaintenanceImageAttributes,
  MaintenanceImageCreationAttributes
>(
  'MaintenanceImage',
  'maintenance_images',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    requestId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    mediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface MaintenanceCommentAttributes extends CreatedAtOnly {
  id: number;
  requestId: number;
  userId: number;
  message: string;
}

export type MaintenanceCommentCreationAttributes = CreationOf<
  MaintenanceCommentAttributes,
  'id' | 'createdAt'
>;

export const MaintenanceComment = defineModel<
  MaintenanceCommentAttributes,
  MaintenanceCommentCreationAttributes
>(
  'MaintenanceComment',
  'maintenance_comments',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    requestId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface ReviewAttributes extends Timestamps {
  id: number;
  houseId: number;
  userId: number;
  contractId: number;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  landlordReply: string | null;
  repliedAt: Date | null;
}

export type ReviewCreationAttributes = CreationOf<
  ReviewAttributes,
  'id' | 'status' | 'createdAt' | 'updatedAt'
>;

export const Review = defineModel<ReviewAttributes, ReviewCreationAttributes>(
  'Review',
  'reviews',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    contractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
    rating: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
    comment: { type: DataTypes.TEXT, allowNull: true },
    status: {
      type: DataTypes.ENUM(...REVIEW_STATUSES),
      allowNull: false,
      defaultValue: 'visible',
    },
    landlordReply: { type: DataTypes.TEXT, allowNull: true },
    repliedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface ReportAttributes extends CreatedAtOnly {
  id: number;
  reporterId: number;
  targetType: ReportTargetType;
  targetId: number;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  handledBy: number | null;
  handledAt: Date | null;
}

export type ReportCreationAttributes = CreationOf<ReportAttributes, 'id' | 'status' | 'createdAt'>;

export const Report = defineModel<ReportAttributes, ReportCreationAttributes>(
  'Report',
  'reports',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    reporterId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    targetType: { type: DataTypes.ENUM(...REPORT_TARGET_TYPES), allowNull: false },
    targetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    reason: { type: DataTypes.ENUM(...REPORT_REASONS), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    status: {
      type: DataTypes.ENUM(...REPORT_STATUSES),
      allowNull: false,
      defaultValue: 'open',
    },
    handledBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    handledAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface ConversationAttributes extends CreatedAtOnly {
  id: number;
  houseId: number;
  roomId: number | null;
  tenantId: number;
  landlordId: number;
  lastMessageAt: Date | null;
}

export type ConversationCreationAttributes = CreationOf<
  ConversationAttributes,
  'id' | 'createdAt'
>;

export const Conversation = defineModel<ConversationAttributes, ConversationCreationAttributes>(
  'Conversation',
  'conversations',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    houseId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    tenantId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    landlordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    lastMessageAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface MessageAttributes extends CreatedAtOnly {
  id: number;
  conversationId: number;
  senderId: number;
  body: string | null;
  attachmentMediaId: number | null;
  readAt: Date | null;
}

export type MessageCreationAttributes = CreationOf<MessageAttributes, 'id' | 'createdAt'>;

export const Message = defineModel<MessageAttributes, MessageCreationAttributes>(
  'Message',
  'messages',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    conversationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    senderId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: true },
    attachmentMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    readAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface NotificationAttributes extends CreatedAtOnly {
  id: number;
  userId: number;
  title: string;
  message: string | null;
  type: NotificationType;
  relatedType: string | null;
  relatedId: number | null;
  channels: NotificationChannel[];
  isRead: boolean;
  readAt: Date | null;
}

export type NotificationCreationAttributes = CreationOf<
  NotificationAttributes,
  'id' | 'type' | 'channels' | 'isRead' | 'createdAt'
>;

export const Notification = defineModel<NotificationAttributes, NotificationCreationAttributes>(
  'Notification',
  'notifications',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    title: { type: DataTypes.STRING(255), allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: true },
    type: {
      type: DataTypes.ENUM(...NOTIFICATION_TYPES),
      allowNull: false,
      defaultValue: 'system',
    },
    relatedType: { type: DataTypes.STRING(50), allowNull: true },
    relatedId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    channels: {
      type: DataTypes.STRING(255),
      allowNull: false,
      defaultValue: 'in_app',
      get(): NotificationChannel[] {
        const raw = this.getDataValue('channels') as unknown as string;
        return raw ? (raw.split(',') as NotificationChannel[]) : [];
      },
      set(value: NotificationChannel[]): void {
        if (!Array.isArray(value)) {
          throw new TypeError('Notification channels must be provided as an array.');
        }

        const hasInvalidChannel = value.some(
          (channel) => !NOTIFICATION_CHANNELS.includes(channel),
        );
        if (hasInvalidChannel) {
          throw new TypeError(
            `Invalid notification channel. Allowed values: ${NOTIFICATION_CHANNELS.join(', ')}.`,
          );
        }

        const uniqueChannels = [...new Set(value)];
        this.setDataValue('channels', uniqueChannels.join(',') as unknown as NotificationChannel[]);
      },
    },
    isRead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    readAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface ActivityLogAttributes extends CreatedAtOnly {
  id: number;
  userId: number | null;
  actionType: string;
  entityType: string | null;
  entityId: number | null;
  description: string | null;
  oldData: unknown | null;
  newData: unknown | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export type ActivityLogCreationAttributes = CreationOf<
  ActivityLogAttributes,
  'id' | 'createdAt'
>;

export const ActivityLog = defineModel<ActivityLogAttributes, ActivityLogCreationAttributes>(
  'ActivityLog',
  'activity_logs',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    actionType: { type: DataTypes.STRING(50), allowNull: false },
    entityType: { type: DataTypes.STRING(50), allowNull: true },
    entityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    oldData: { type: DataTypes.JSON, allowNull: true },
    newData: { type: DataTypes.JSON, allowNull: true },
    ipAddress: { type: DataTypes.STRING(45), allowNull: true },
    userAgent: { type: DataTypes.STRING(255), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);
