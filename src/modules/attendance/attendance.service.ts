import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  defaultStatus,
  isValidDate,
  monthDates,
  parseMonth,
  summarize,
  type AttendanceDayView,
  type AttendanceMonthView,
  type AttendanceStatus,
} from './attendance.types.js';
import {
  AttendanceDay,
  type AttendanceDayDocument,
} from './schemas/attendance-day.schema.js';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectModel(AttendanceDay.name)
    private readonly dayModel: Model<AttendanceDayDocument>,
  ) {}

  async getMonth(
    userId: string,
    month: string,
  ): Promise<AttendanceMonthView> {
    if (!parseMonth(month)) {
      throw new BadRequestException('月份格式应为 YYYY-MM');
    }

    const dates = monthDates(month);
    const overrides = await this.dayModel
      .find({
        userId,
        date: { $gte: dates[0], $lte: dates[dates.length - 1] },
      })
      .lean()
      .exec();

    const stored = new Map<string, AttendanceStatus>();
    for (const override of overrides) {
      stored.set(override.date, override.status);
    }

    const days: AttendanceDayView[] = dates.map((date) => {
      const fallback = defaultStatus(date);
      const status = stored.get(date);
      return {
        date,
        status: status ?? fallback,
        isDefault: status === undefined,
      };
    });

    return { month, days, summary: summarize(days) };
  }

  /**
   * Stores an explicit choice. Choosing the weekday/weekend default removes the
   * override instead, so the collection stays limited to real deviations.
   * Returns the recomputed month so the client updates calendar and stats in
   * one round trip.
   */
  async setDay(
    userId: string,
    date: string,
    status: AttendanceStatus,
  ): Promise<AttendanceMonthView> {
    this.assertDate(date);

    if (status === defaultStatus(date)) {
      await this.dayModel.deleteOne({ userId, date }).exec();
    } else {
      await this.dayModel
        .updateOne({ userId, date }, { $set: { status } }, { upsert: true })
        .exec();
    }

    return this.getMonth(userId, date.slice(0, 7));
  }

  async resetDay(
    userId: string,
    date: string,
  ): Promise<AttendanceMonthView> {
    this.assertDate(date);
    await this.dayModel.deleteOne({ userId, date }).exec();
    return this.getMonth(userId, date.slice(0, 7));
  }

  private assertDate(date: string): void {
    if (!isValidDate(date)) {
      throw new BadRequestException('日期格式应为 YYYY-MM-DD');
    }
  }
}