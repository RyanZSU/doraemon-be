import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type {
  CheckinBackupView,
  CheckinPayload,
  SaveCheckinBackupResult,
} from './checkin.types.js';
import type { SaveCheckinBackupDto } from './dto/save-checkin-backup.dto.js';
import {
  CheckinBackup,
  type CheckinBackupDocument,
} from './schemas/checkin-backup.schema.js';

const MAX_KIDS = 50;

@Injectable()
export class CheckinService {
  constructor(
    @InjectModel(CheckinBackup.name)
    private readonly model: Model<CheckinBackupDocument>,
  ) {}

  async getBackup(userId: string): Promise<CheckinBackupView> {
    const doc = await this.model.findOne({ userId }).lean().exec();
    if (!doc) {
      return { exists: false, data: null, updatedAt: null };
    }
    return {
      exists: true,
      data: doc.data as CheckinPayload,
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  async saveBackup(
    userId: string,
    dto: SaveCheckinBackupDto,
  ): Promise<SaveCheckinBackupResult> {
    this.assertPayload(dto.data);
    const doc = await this.model
      .findOneAndUpdate(
        { userId },
        {
          $set: {
            data: dto.data,
            clientExportedAt: dto.exportedAt ?? Date.now(),
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .lean()
      .exec();
    if (!doc || !doc.updatedAt) {
      throw new InternalServerErrorException('备份保存失败，请稍后重试');
    }
    return { updatedAt: doc.updatedAt.toISOString() };
  }

  /** The server does not interpret the snapshot, but rejects obvious junk. */
  private assertPayload(data: Record<string, unknown>): void {
    const kids = data.kids;
    if (!Array.isArray(kids) || kids.length === 0 || kids.length > MAX_KIDS) {
      throw new BadRequestException('打卡数据格式不正确');
    }
    for (const kid of kids) {
      if (!kid || typeof kid !== 'object' || Array.isArray(kid)) {
        throw new BadRequestException('打卡数据格式不正确');
      }
      const id = (kid as { id?: unknown }).id;
      if (typeof id !== 'string' || id.length === 0) {
        throw new BadRequestException('打卡数据格式不正确');
      }
    }
    if (
      data.data !== undefined &&
      (typeof data.data !== 'object' ||
        data.data === null ||
        Array.isArray(data.data))
    ) {
      throw new BadRequestException('打卡数据格式不正确');
    }
  }
}