import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

vi.mock('../../services/property.service', () => ({}));

import { listHouses } from '../../controllers/property.controller';

describe('property controller authentication guards', () => {
  it('rejects controller calls when the authenticated user context is missing', async () => {
    const request = { auth: undefined } as unknown as Request;

    await expect(listHouses(request, {} as Response)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
