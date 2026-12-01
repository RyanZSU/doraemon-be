import { BadRequestException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PomodoroService } from './pomodoro.service.js';
import type { PomodoroBackupDocument } from './schemas/pomodoro-backup.schema.js';

describe('PomodoroService', () => {
  let service: PomodoroService;
  let model: {
    findOne: ReturnType<typeof vi.fn>;
    findOneAndUpdate: ReturnType<typeof vi.fn>;
  };

  const payload = {
    settings: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      longBreakInterval: 4,
    },
    sessions: [
      {
        id: 'session-1',
        startedAt: 1_764_489_600_000,
        completedAt: 1_764_491_100_000,
        durationMinutes: 25,
        label: '写代码',
      },
    ],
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
    service = new PomodoroService(
      model as unknown as Model<PomodoroBackupDocument>,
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
    const updatedAt = new Date('2026-12-01T08:00:00.000Z');
    stubFindOne({ data: payload, updatedAt });

    await expect(service.getBackup('user-1')).resolves.toEqual({
      exists: true,
      data: payload,
      updatedAt: updatedAt.toISOString(),
    });
  });

  it('upserts one snapshot per user', async () => {
    const updatedAt = new Date('2026-12-01T08:05:00.000Z');
    stubUpsert({ data: payload, updatedAt });

    const result = await service.saveBackup('user-1', {
      data: payload,
      exportedAt: 1_764_489_600_000,
    });

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { userId: 'user-1' },
      { $set: { data: payload, clientExportedAt: 1_764_489_600_000 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    expect(result).toEqual({ updatedAt: updatedAt.toISOString() });
  });

  it('falls back to the server clock when exportedAt is absent', async () => {
    stubUpsert({ updatedAt: new Date('2026-12-01T08:06:00.000Z') });

    await service.saveBackup('user-1', { data: payload });

    const update = model.findOneAndUpdate.mock.calls[0][1] as {
      $set: { clientExportedAt: number };
    };
    expect(update.$set.clientExportedAt).toBeGreaterThan(0);
  });

  it('accepts a settings-only backup with no sessions', async () => {
    const updatedAt = new Date('2026-12-01T08:07:00.000Z');
    stubUpsert({ updatedAt });

    const result = await service.saveBackup('user-1', {
      data: { settings: payload.settings, sessions: [] },
    });

    expect(result).toEqual({ updatedAt: updatedAt.toISOString() });
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { userId: 'user-1' },
      expect.objectContaining({
        $set: expect.objectContaining({
          data: { settings: payload.settings, sessions: [] },
        }),
      }),
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  });

  it('rejects a snapshot without settings', async () => {
    await expect(
      service.saveBackup('user-1', { data: { sessions: [] } }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects a non-array session list', async () => {
    await expect(
      service.saveBackup('user-1', {
        data: { settings: payload.settings, sessions: 'nope' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects a session without an id', async () => {
    await expect(
      service.saveBackup('user-1', {
        data: { settings: payload.settings, sessions: [{ durationMinutes: 25 }] },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects more than 1000 sessions', async () => {
    const sessions = Array.from({ length: 1001 }, (_, index) => ({
      id: `session-${index}`,
    }));
    await expect(
      service.saveBackup('user-1', {
        data: { settings: payload.settings, sessions },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });
});