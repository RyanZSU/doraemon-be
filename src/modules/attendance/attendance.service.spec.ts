import { BadRequestException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceService } from './attendance.service.js';
import type { AttendanceStatus } from './attendance.types.js';
import type { AttendanceDayDocument } from './schemas/attendance-day.schema.js';

interface StoredDay {
  date: string;
  status: AttendanceStatus;
}

describe('AttendanceService', () => {
  let service: AttendanceService;
  let dayModel: {
    find: ReturnType<typeof vi.fn>;
    updateOne: ReturnType<typeof vi.fn>;
    deleteOne: ReturnType<typeof vi.fn>;
  };

  function stubFind(rows: StoredDay[]) {
    dayModel.find.mockReturnValue({
      lean: vi.fn().mockReturnValue({
        exec: vi.fn().mockResolvedValue(rows),
      }),
    });
  }

  function stubWrites() {
    dayModel.updateOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ acknowledged: true }),
    });
    dayModel.deleteOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ deletedCount: 1 }),
    });
  }

  beforeEach(() => {
    dayModel = {
      find: vi.fn(),
      updateOne: vi.fn(),
      deleteOne: vi.fn(),
    };
    service = new AttendanceService(
      dayModel as unknown as Model<AttendanceDayDocument>,
    );
  });

  it('fills a month with weekday-home / weekend-holiday defaults', async () => {
    stubFind([]);

    const view = await service.getMonth('user-1', '2026-11');

    expect(view.month).toBe('2026-11');
    expect(view.days).toHaveLength(30);
    expect(view.days[0]).toEqual({
      date: '2026-11-01',
      status: 'holiday',
      isDefault: true,
    });
    expect(view.days[1]).toEqual({
      date: '2026-11-02',
      status: 'home',
      isDefault: true,
    });
    expect(view.summary).toMatchObject({
      totalDays: 30,
      workDays: 21,
      officeDays: 0,
      homeDays: 21,
      holidayDays: 9,
      ratio: 0,
    });
  });

  it('applies stored overrides and recomputes the ratio', async () => {
    stubFind([
      { date: '2026-11-02', status: 'office' },
      { date: '2026-11-03', status: 'holiday' },
      { date: '2026-11-04', status: 'leave_half_office' },
      { date: '2026-11-05', status: 'leave_half_home' },
    ]);

    const view = await service.getMonth('user-1', '2026-11');

    expect(view.days[1]).toEqual({
      date: '2026-11-02',
      status: 'office',
      isDefault: false,
    });
    expect(view.summary).toMatchObject({
      totalDays: 30,
      workDays: 19,
      officeDays: 1,
      officeEquivalentDays: 1.5,
      homeDays: 17,
      holidayDays: 10,
      leaveHalfDays: 2,
      leaveHalfOfficeDays: 1,
      leaveHalfHomeDays: 1,
    });
    expect(view.summary.ratio).toBeCloseTo(1.5 / 19);
  });

  it('scopes the query to the authenticated user and month', async () => {
    stubFind([]);

    await service.getMonth('user-42', '2026-11');

    expect(dayModel.find).toHaveBeenCalledWith({
      userId: 'user-42',
      date: { $gte: '2026-11-01', $lte: '2026-11-30' },
    });
  });

  it('removes the override when the chosen status equals the default', async () => {
    stubWrites();
    stubFind([]);

    const view = await service.setDay('user-1', '2026-11-04', 'home');

    expect(dayModel.deleteOne).toHaveBeenCalledWith({
      userId: 'user-1',
      date: '2026-11-04',
    });
    expect(dayModel.updateOne).not.toHaveBeenCalled();
    expect(view.month).toBe('2026-11');
  });

  it('upserts a non-default status and returns the whole month', async () => {
    stubWrites();
    stubFind([{ date: '2026-11-04', status: 'office' }]);

    const view = await service.setDay('user-1', '2026-11-04', 'office');

    expect(dayModel.updateOne).toHaveBeenCalledWith(
      { userId: 'user-1', date: '2026-11-04' },
      { $set: { status: 'office' } },
      { upsert: true },
    );
    expect(dayModel.deleteOne).not.toHaveBeenCalled();
    expect(view.summary.officeDays).toBe(1);
    expect(view.summary.ratio).toBeCloseTo(1 / 21);
  });

  it('resets a day to its default', async () => {
    stubWrites();
    stubFind([]);

    await service.resetDay('user-1', '2026-11-07');

    expect(dayModel.deleteOne).toHaveBeenCalledWith({
      userId: 'user-1',
      date: '2026-11-07',
    });
  });

  it('rejects malformed months and dates without touching the database', async () => {
    await expect(service.getMonth('user-1', '2026-13')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.setDay('user-1', '2026-02-30', 'office'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.resetDay('user-1', '2026-11-1'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(dayModel.find).not.toHaveBeenCalled();
    expect(dayModel.updateOne).not.toHaveBeenCalled();
    expect(dayModel.deleteOne).not.toHaveBeenCalled();
  });
});