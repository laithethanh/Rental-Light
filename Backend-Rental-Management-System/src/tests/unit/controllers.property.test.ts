import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('../../services/property.service', () => ({}));
vi.mock('../../services/staff.service', () => ({}));

import { assignHouseStaff, listHouses } from '../../controllers/property.controller';

describe('property controller authentication guards', () => {
  it('rejects controller calls when the authenticated user context is missing', async () => {
    const request = { auth: undefined } as unknown as Request;

    await expect(listHouses(request, {} as Response)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('rejects staff assignment when the RBAC snapshot is missing', async () => {
    const request = {
      params: { houseId: '3' },
      rbac: undefined,
    } as unknown as Request;

    await expect(assignHouseStaff(request, {} as Response)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
