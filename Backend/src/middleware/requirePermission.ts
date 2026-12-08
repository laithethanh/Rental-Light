import { getAccessSnapshot } from '../services/rbac.service';
import { createRequirePermission } from './requirePermission.factory';

export const requirePermission = createRequirePermission({
  loadAccess: getAccessSnapshot,
});