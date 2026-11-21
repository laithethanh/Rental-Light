import type { Transaction } from 'sequelize';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { createMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
}));

vi.mock('../../models', () => ({
  ActivityLog: { create: createMock },
}));

import { recordActivity } from '../../services/activityLog.service';

const transaction = { id: 'unit-transaction' } as unknown as Transaction;

describe('recordActivity', () => {
  beforeEach(() => {
    createMock.mockReset();
    createMock.mockResolvedValue(undefined);
  });

  it('maps missing fields and context to null', async () => {
    await recordActivity({ userId: 7, actionType: 'unit.action' });

    expect(createMock).toHaveBeenCalledWith(
      {
        userId: 7,
        actionType: 'unit.action',
        entityType: null,
        entityId: null,
        description: null,
        oldData: null,
        newData: null,
        ipAddress: null,
        userAgent: null,
      },
      {},
    );
  });

  it('maps provided fields and context into the persisted row', async () => {
    await recordActivity({
      userId: 7,
      actionType: 'unit.action',
      entityType: 'user',
      entityId: 9,
      description: 'mo ta',
      oldData: { before: 1 },
      newData: { after: 2 },
      context: { ipAddress: '10.0.0.1', userAgent: 'vitest/1.0' },
    });

    expect(createMock).toHaveBeenCalledWith(
      {
        userId: 7,
        actionType: 'unit.action',
        entityType: 'user',
        entityId: 9,
        description: 'mo ta',
        oldData: { before: 1 },
        newData: { after: 2 },
        ipAddress: '10.0.0.1',
        userAgent: 'vitest/1.0',
      },
      {},
    );
  });

  it('forwards the transaction only when one is supplied', async () => {
    await recordActivity({ userId: 7, actionType: 'unit.action' }, { transaction });

    expect(createMock).toHaveBeenCalledWith(expect.any(Object), { transaction });
  });

  it('does not persist a password value', async () => {
    await recordActivity({
      userId: 7,
      actionType: 'unit.action',
      oldData: {
        password: 'SUPER_SECRET_PASSWORD',
        newPassword: 'NEW_PASSWORD_VALUE',
        confirmPassword: 'CONFIRM_PASSWORD_VALUE',
      },
      newData: { nested: { passwordHash: 'SUPER_SECRET_PASSWORD_HASH' } },
    });

    const stored = JSON.stringify(createMock.mock.calls[0][0]);
    expect(stored).not.toContain('SUPER_SECRET_PASSWORD');
    expect(stored).not.toContain('NEW_PASSWORD_VALUE');
    expect(stored).not.toContain('CONFIRM_PASSWORD_VALUE');
    expect(stored).not.toContain('SUPER_SECRET_PASSWORD_HASH');
  });

  it('does not persist access or refresh token values', async () => {
    await recordActivity({
      userId: 7,
      actionType: 'unit.action',
      oldData: {
        accessToken: 'ACCESS_TOKEN_VALUE',
        refreshToken: 'REFRESH_TOKEN_VALUE',
        clientSecret: 'CLIENT_SECRET_VALUE',
      },
      newData: { nested: { token: 'RAW_TOKEN_VALUE' } },
    });

    const stored = JSON.stringify(createMock.mock.calls[0][0]);
    expect(stored).not.toContain('ACCESS_TOKEN_VALUE');
    expect(stored).not.toContain('REFRESH_TOKEN_VALUE');
    expect(stored).not.toContain('CLIENT_SECRET_VALUE');
    expect(stored).not.toContain('RAW_TOKEN_VALUE');
  });

  it('does not persist OTP values', async () => {
    await recordActivity({
      userId: 7,
      actionType: 'unit.action',
      oldData: { otpCode: 'OTP_VALUE', codeHash: 'OTP_CODE_HASH_VALUE' },
      newData: [{ otp: 'OTP_VALUE_NESTED' }],
    });

    const stored = JSON.stringify(createMock.mock.calls[0][0]);
    expect(stored).not.toContain('OTP_VALUE');
    expect(stored).not.toContain('OTP_CODE_HASH_VALUE');
    expect(stored).not.toContain('OTP_VALUE_NESTED');
  });

  it('does not persist CCCD values', async () => {
    await recordActivity({
      userId: 7,
      actionType: 'unit.action',
      oldData: {
        cccd: 'CCCD_VALUE',
        cccdNumber: 'CCCD_NUMBER_VALUE',
        citizenIdNumber: 'CITIZEN_ID_NUMBER_VALUE',
        idCardNumber: 'ID_CARD_VALUE',
        identityNumber: 'IDENTITY_VALUE',
      },
      newData: { nested: { idCardHash: 'ID_CARD_HASH_VALUE' } },
    });

    const stored = JSON.stringify(createMock.mock.calls[0][0]);
    expect(stored).not.toContain('CCCD_VALUE');
    expect(stored).not.toContain('CCCD_NUMBER_VALUE');
    expect(stored).not.toContain('CITIZEN_ID_NUMBER_VALUE');
    expect(stored).not.toContain('ID_CARD_VALUE');
    expect(stored).not.toContain('IDENTITY_VALUE');
    expect(stored).not.toContain('ID_CARD_HASH_VALUE');
  });

  it('propagates persistence failures', async () => {
    createMock.mockRejectedValueOnce(new Error('write failed'));

    await expect(
      recordActivity({ userId: 7, actionType: 'unit.action' }, { transaction }),
    ).rejects.toThrow('write failed');
  });
});
