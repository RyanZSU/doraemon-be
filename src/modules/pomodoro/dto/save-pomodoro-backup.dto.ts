import {
  IsInt,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
  Min,
} from 'class-validator';

export class SavePomodoroBackupDto {
  /** Whole-account Pomodoro snapshot: { settings, sessions }. */
  @IsObject()
  @IsNotEmptyObject()
  data!: Record<string, unknown>;

  /** Client clock when the snapshot was exported; stored for diagnostics. */
  @IsOptional()
  @IsInt()
  @Min(0)
  exportedAt?: number;
}