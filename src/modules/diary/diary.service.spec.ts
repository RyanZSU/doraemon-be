import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import type { Model } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DiaryService } from './diary.service.js';
import type { DiaryEntryDocument } from './schemas/diary-entry.schema.js';
import type { DiaryVaultDocument } from './schemas/diary-vault.schema.js';

describe('DiaryService', () => {
  let service: DiaryService;
  let vaultModel: {
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    exists: ReturnType<typeof vi.fn>;
  };
  let entryModel: {
    find: ReturnType<typeof vi.fn>;
    updateOne: ReturnType<typeof vi.fn>;
    bulkWrite: ReturnType<typeof vi.fn>;
    deleteOne: ReturnType<typeof vi.fn>;
  };

  function stubOverview(
    vault: Record<string, unknown> | null,
    entries: Array<Record<string, unknown>>,
  ) {
    vaultModel.findOne.mockReturnValue({
      lean: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(vault),
      }),
    });
    entryModel.find.mockReturnValue({
      lean: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(entries),
      }),
    });
  }

  beforeEach(() => {
    vaultModel = {
      findOne: vi.fn(),
      create: vi.fn(),
      exists: vi.fn(),
    };
    entryModel = {
      find: vi.fn(),
      updateOne: vi.fn(),
      bulkWrite: vi.fn(),
      deleteOne: vi.fn(),
    };
    service = new DiaryService(
      vaultModel as unknown as Model<DiaryVaultDocument>,
      entryModel as unknown as Model<DiaryEntryDocument>,
    );
  });

  it('returns an empty overview before the vault is initialized', async () => {
    stubOverview(null, []);

    await expect(service.getOverview('user-1')).resolves.toEqual({
      keyCheck: null,
      entries: [],
    });
  });

  it('returns the key check and encrypted entries without decrypting them', async () => {
    const updatedAt = new Date('2026-11-29T00:00:00.000Z');
    stubOverview(
      { keyCheckIv: 'iv', keyCheckPayload: 'check' },
      [
        {
          clientId: '00000000-0000-4000-8000-000000000001',
          iv: 'entry-iv',
          payload: 'entry-payload',
          updatedAt,
        },
      ],
    );

    const overview = await service.getOverview('user-1');

    expect(overview.keyCheck).toEqual({ iv: 'iv', payload: 'check' });
    expect(overview.entries).toEqual([
      {
        clientId: '00000000-0000-4000-8000-000000000001',
        iv: 'entry-iv',
        payload: 'entry-payload',
        updatedAt: updatedAt.toISOString(),
      },
    ]);
  });

  it('creates the vault once', async () => {
    vaultModel.create.mockResolvedValue({});

    const result = await service.putVault('user-1', {
      iv: 'iv',
      payload: 'check',
    });

    expect(vaultModel.create).toHaveBeenCalledWith({
      userId: 'user-1',
      keyCheckIv: 'iv',
      keyCheckPayload: 'check',
    });
    expect(result.keyCheck).toEqual({ iv: 'iv', payload: 'check' });
  });

  it('rejects a second vault so existing data cannot be orphaned', async () => {
    vaultModel.create.mockRejectedValue({ code: 11000 });

    await expect(
      service.putVault('user-1', { iv: 'iv2', payload: 'check2' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('requires a vault before accepting entries', async () => {
    vaultModel.exists.mockResolvedValue(null);

    await expect(
      service.upsertEntry('user-1', '00000000-0000-4000-8000-000000000001', {
        iv: 'iv',
        payload: 'payload',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(entryModel.updateOne).not.toHaveBeenCalled();
  });

  it('upserts one encrypted entry scoped to the user', async () => {
    vaultModel.exists.mockResolvedValue({ _id: 'vault-1' });
    entryModel.updateOne.mockReturnValue({ exec: vi.fn().mockResolvedValue({}) });

    const clientId = '00000000-0000-4000-8000-000000000001';
    const result = await service.upsertEntry('user-1', clientId, {
      iv: 'iv',
      payload: 'payload',
    });

    expect(entryModel.updateOne).toHaveBeenCalledWith(
      { userId: 'user-1', clientId },
      { $set: { iv: 'iv', payload: 'payload' } },
      { upsert: true },
    );
    expect(result).toEqual({ clientId });
  });

  it('bulk upserts encrypted entries', async () => {
    vaultModel.exists.mockResolvedValue({ _id: 'vault-1' });
    entryModel.bulkWrite.mockResolvedValue({});

    const result = await service.upsertEntries('user-1', {
      entries: [
        {
          clientId: '00000000-0000-4000-8000-000000000001',
          iv: 'iv1',
          payload: 'payload1',
        },
        {
          clientId: '00000000-0000-4000-8000-000000000002',
          iv: 'iv2',
          payload: 'payload2',
        },
      ],
    });

    expect(result).toEqual({ count: 2 });
    expect(entryModel.bulkWrite).toHaveBeenCalledWith([
      {
        updateOne: {
          filter: {
            userId: 'user-1',
            clientId: '00000000-0000-4000-8000-000000000001',
          },
          update: { $set: { iv: 'iv1', payload: 'payload1' } },
          upsert: true,
        },
      },
      {
        updateOne: {
          filter: {
            userId: 'user-1',
            clientId: '00000000-0000-4000-8000-000000000002',
          },
          update: { $set: { iv: 'iv2', payload: 'payload2' } },
          upsert: true,
        },
      },
    ]);
  });

  it('deletes an entry scoped to the user', async () => {
    entryModel.deleteOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ deletedCount: 1 }),
    });

    await expect(
      service.deleteEntry('user-1', '00000000-0000-4000-8000-000000000001'),
    ).resolves.toEqual({ deleted: true });
    expect(entryModel.deleteOne).toHaveBeenCalledWith({
      userId: 'user-1',
      clientId: '00000000-0000-4000-8000-000000000001',
    });
  });

  it('rejects malformed client ids before touching the database', async () => {
    await expect(
      service.deleteEntry('user-1', '../escape'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(entryModel.deleteOne).not.toHaveBeenCalled();
  });
});