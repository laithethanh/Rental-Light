import { Op } from 'sequelize';
import { MaintenanceRequest, Room, type MaintenanceRequestAttributes } from '../models';
import { logger } from '../utils/logger';
import { withTransactionRetry } from '../utils/transaction';
import { notifyHouseMembers } from './notification.service';

const HOUR_MS = 60 * 60 * 1000;
const URGENT_UNASSIGNED_THRESHOLD_MS = 24 * HOUR_MS;
const OVERDUE_PROCESSING_THRESHOLD_MS = 72 * HOUR_MS;
const REMINDER_INTERVAL_MS = 30 * 60 * 1000;

const loadRoom = async (roomId: number) =>
  (await Room.findByPk(roomId, {
    attributes: ['id', 'houseId', 'roomNumber'],
  })) as unknown as { id: number; houseId: number; roomNumber: string } | null;

export const sendMaintenanceReminders = async (now = new Date()): Promise<number> => {
  const urgentCutoff = new Date(now.getTime() - URGENT_UNASSIGNED_THRESHOLD_MS);
  const overdueCutoff = new Date(now.getTime() - OVERDUE_PROCESSING_THRESHOLD_MS);

  const rows = (await MaintenanceRequest.findAll({
    where: {
      [Op.or]: [
        {
          status: 'open',
          priority: 'urgent',
          createdAt: { [Op.lt]: urgentCutoff },
        },
        {
          status: { [Op.in]: ['assigned', 'processing'] },
          updatedAt: { [Op.lt]: overdueCutoff },
        },
      ],
    },
    attributes: ['id', 'roomId', 'title', 'priority', 'status', 'createdAt'],
    order: [['id', 'ASC']],
  })) as unknown as MaintenanceRequestAttributes[];

  let sent = 0;

  for (const row of rows) {
    const room = await loadRoom(row.roomId);

    if (room === null) {
      continue;
    }

    const isUrgentUnassigned = row.status === 'open';

    sent += await withTransactionRetry(async (transaction) =>
      notifyHouseMembers(
        {
          houseId: room.houseId,
          type: 'maintenance',
          title: isUrgentUnassigned
            ? 'Cảnh báo: yêu cầu bảo trì khẩn cấp chưa được giao'
            : 'Cảnh báo: yêu cầu bảo trì quá hạn xử lý',
          message: isUrgentUnassigned
            ? `Yêu cầu "${row.title}" - phòng ${room.roomNumber} ở mức ưu tiên khẩn cấp đã quá 24 giờ nhưng chưa được giao.`
            : `Yêu cầu "${row.title}" - phòng ${room.roomNumber} đã quá 72 giờ chưa hoàn tất.`,
          relatedType: 'maintenance_request',
          relatedId: row.id,
        },
        { transaction, dedupePerDay: true },
      ),
    );
  }

  return sent;
};

let timer: NodeJS.Timeout | null = null;

export const startMaintenanceReminderJob = (): void => {
  if (timer !== null) {
    return;
  }

  timer = setInterval(() => {
    void sendMaintenanceReminders().catch(() => {
      logger.error('maintenance_reminder_job_failed', {
        operation: 'maintenance_reminders',
        reason: 'job_error',
      });
    });
  }, REMINDER_INTERVAL_MS);

  timer.unref();
};

export const stopMaintenanceReminderJob = (): void => {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
};
