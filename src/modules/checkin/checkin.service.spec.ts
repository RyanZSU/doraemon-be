import { BadRequestException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckinService } from './checkin.service.js';
import type { CheckinBackupDocument } from './schemas/checkin-backup.schema.js';

describe('CheckinService', () => {
  let service: CheckinService;
  let model: {
    findOne: ReturnType<typeof vi.fn>;
    findOneAndUpdate: ReturnType<typeof vi.fn>;
  };

  const payload = {
    activeId: 'kid-1',
    settings: { pointsPerBlock: 10, minutesPerBlock: 15 },
    kids: [{ id: 'kid-1', name: '宝贝', avatar: '🐻', color: '#FF8A3D' }],
    data: { 'kid-1': { tasks: [], checkins: [], ledger: [], redemptions: [] } },
  };

  function stubFindOne(doc: Record<string, unknown> | null) {
    model.findOne.mockReturnValue({
      lean: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(doc),
      }),
    });
  }

  function stubUpsert(doc: Record<string, unknown> | null) {
    model.findOneAndUpdate.mockReturnValue({
      lean: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(doc),
      }),
    });
  }

  beforeEach(() => {
    model = { findOne: vi.fn(), findOneAndUpdate: vi.fn() };
    service = new CheckinService(
      model as unknown as Model<CheckinBackupDocument>,
    );
  });

  it('reports that no backup exists yet', async () => {
    stubFindOne(null);

    await expect(service.getBackup('user-1')).resolves.toEqual({
      exists: false,
      data: null,
      updatedAt: null,
    });
    expect(model.findOne).toHaveBeenCalledWith({ userId: 'user-1' });
  });

  it('returns the stored snapshot scoped to the user', async () => {
    const updatedAt = new Date('2026-11-30T08:00:00.000Z');
    stubFindOne({ data: payload, updatedAt });

    await expect(service.getBackup('user-1')).resolves.toEqual({
      exists: true,
      data: payload,
      updatedAt: updatedAt.toISOString(),
    });
  });

  it('upserts one snapshot per user', async () => {
    const updatedAt = new Date('2026-11-30T08:05:00.000Z');
    stubUpsert({ data: payload, updatedAt });

    const result = await service.saveBackup('user-1', {
      data: payload,
      exportedAt: 1_764_489_600_000,
    });

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { userId: 'user-1' },
      {
        $set: { data: payload, clientExportedAt: 1_764_489_600_000 },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    expect(result).toEqual({ updatedAt: updatedAt.toISOString() });
  });

  it('falls back to the server clock when exportedAt is absent', async () => {
    stubUpsert({ updatedAt: new Date('2026-11-30T08:06:00.000Z') });

    await service.saveBackup('user-1', { data: payload });

    const update = model.findOneAndUpdate.mock.calls[0][1] as {
      $set: { clientExportedAt: number };
    };
    expect(update.$set.clientExportedAt).toBeGreaterThan(0);
  });

  it('rejects a snapshot without kids before touching the database', async () => {
    await expect(
      service.saveBackup('user-1', { data: { kids: [] } }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects a malformed kid entry', async () => {
    await expect(
      service.saveBackup('user-1', { data: { kids: [{ name: 'x' }] } }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects a non-object data map', async () => {
    await expect(
      service.saveBackup('user-1', {
        data: { kids: [{ id: 'kid-1' }], data: [] },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });
});