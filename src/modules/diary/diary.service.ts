import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { CLIENT_ID_PATTERN, type DiaryOverviewView } from './diary.types.js';
import type {
  BulkUpsertDiaryEntriesDto,
  DiaryEntryInputDto,
} from './dto/bulk-diary-entries.dto.js';
import type { EncryptedBlobDto } from './dto/encrypted-blob.dto.js';
import {
  DiaryEntry,
  type DiaryEntryDocument,
} from './schemas/diary-entry.schema.js';
import {
  DiaryVault,
  type DiaryVaultDocument,
} from './schemas/diary-vault.schema.js';

@Injectable()
export class DiaryService {
  constructor(
    @InjectModel(DiaryVault.name)
    private readonly vaultModel: Model<DiaryVaultDocument>,
    @InjectModel(DiaryEntry.name)
    private readonly entryModel: Model<DiaryEntryDocument>,
  ) {}

  async getOverview(userId: string): Promise<DiaryOverviewView> {
    const [vault, entries] = await Promise.all([
      this.vaultModel.findOne({ userId }).lean().exec(),
      this.entryModel.find({ userId }).lean().exec(),
    ]);

    return {
      keyCheck: vault
        ? { iv: vault.keyCheckIv, payload: vault.keyCheckPayload }
        : null,
      entries: entries.map((entry) => ({
        clientId: entry.clientId,
        iv: entry.iv,
        payload: entry.payload,
        updatedAt: entry.updatedAt.toISOString(),
      })),
    };
  }

  async putVault(
    userId: string,
    blob: EncryptedBlobDto,
  ): Promise<{ keyCheck: { iv: string; payload: string } }> {
    try {
      await this.vaultModel.create({
        userId,
        keyCheckIv: blob.iv,
        keyCheckPayload: blob.payload,
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        throw new ConflictException(
          '服务器已存在日记密钥，请导入原有密钥而不是创建新密钥',
        );
      }
      throw error;
    }
    return { keyCheck: { iv: blob.iv, payload: blob.payload } };
  }

  async upsertEntry(
    userId: string,
    clientId: string,
    blob: EncryptedBlobDto,
  ): Promise<{ clientId: string }> {
    this.assertClientId(clientId);
    await this.ensureVault(userId);

    await this.entryModel
      .updateOne(
        { userId, clientId },
        { $set: { iv: blob.iv, payload: blob.payload } },
        { upsert: true },
      )
      .exec();

    return { clientId };
  }

  async upsertEntries(
    userId: string,
    dto: BulkUpsertDiaryEntriesDto,
  ): Promise<{ count: number }> {
    await this.ensureVault(userId);
    if (dto.entries.length === 0) {
      return { count: 0 };
    }
    for (const entry of dto.entries) {
      this.assertClientId(entry.clientId);
    }

    await this.entryModel.bulkWrite(
      dto.entries.map((entry) => this.upsertOperation(userId, entry)),
    );
    return { count: dto.entries.length };
  }

  async deleteEntry(
    userId: string,
    clientId: string,
  ): Promise<{ deleted: boolean }> {
    this.assertClientId(clientId);
    const result = await this.entryModel
      .deleteOne({ userId, clientId })
      .exec();
    return { deleted: result.deletedCount > 0 };
  }

  private upsertOperation(
    userId: string,
    entry: DiaryEntryInputDto,
  ) {
    return {
      updateOne: {
        filter: { userId, clientId: entry.clientId },
        update: { $set: { iv: entry.iv, payload: entry.payload } },
        upsert: true,
      },
    };
  }

  private async ensureVault(userId: string): Promise<void> {
    const vault = await this.vaultModel.exists({ userId });
    if (!vault) {
      throw new BadRequestException('请先初始化日记密钥');
    }
  }

  private assertClientId(clientId: string): void {
    if (!CLIENT_ID_PATTERN.test(clientId)) {
      throw new BadRequestException('clientId 格式不正确');
    }
  }
}