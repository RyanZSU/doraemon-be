import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type {
  PomodoroBackupView,
  PomodoroPayload,
  SavePomodoroBackupResult,
} from './pomodoro.types.js';
import type { SavePomodoroBackupDto } from './dto/save-pomodoro-backup.dto.js';
import {
  PomodoroBackup,
  type PomodoroBackupDocument,
} from './schemas/pomodoro-backup.schema.js';

const MAX_SESSIONS = 1000;

@Injectable()
export class PomodoroService {
  constructor(
    @InjectModel(PomodoroBackup.name)
    private readonly model: Model<PomodoroBackupDocument>,
  ) {}

  async getBackup(userId: string): Promise<PomodoroBackupView> {
    const doc = await this.model.findOne({ userId }).lean().exec();
    if (!doc) {
      return { exists: false, data: null, updatedAt: null };
    }
    return {
      exists: true,
      data: doc.data as PomodoroPayload,
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  async saveBackup(
    userId: string,
    dto: SavePomodoroBackupDto,
  ): Promise<SavePomodoroBackupResult> {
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
    const settings = data.settings;
    if (
      !settings ||
      typeof settings !== 'object' ||
      Array.isArray(settings)
    ) {
      throw new BadRequestException('番茄钟数据格式不正确');
    }

    const sessions = data.sessions;
    if (!Array.isArray(sessions) || sessions.length > MAX_SESSIONS) {
      throw new BadRequestException('番茄钟数据格式不正确');
    }
    for (const session of sessions) {
      if (
        !session ||
        typeof session !== 'object' ||
        Array.isArray(session)
      ) {
        throw new BadRequestException('番茄钟数据格式不正确');
      }
      const id = (session as { id?: unknown }).id;
      if (typeof id !== 'string' || id.length === 0) {
        throw new BadRequestException('番茄钟数据格式不正确');
      }
    }
  }
}