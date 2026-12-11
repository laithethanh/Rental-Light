import {
  MAINTENANCE_PRIORITIES,
  type MaintenancePriority,
} from "@repo/types";
import { getStatusMeta } from "@/lib/format";

export const PRIORITY_OPTIONS = MAINTENANCE_PRIORITIES.map((priority) => ({
  value: priority,
  ...getStatusMeta("maintenance_priority", priority),
}));

export const priorityMeta = (priority: MaintenancePriority) =>
  getStatusMeta("maintenance_priority", priority);
