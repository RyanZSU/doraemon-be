import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import { CLIENT_ID_PATTERN } from '../diary.types.js';
import { EncryptedBlobDto } from './encrypted-blob.dto.js';

export class DiaryEntryInputDto extends EncryptedBlobDto {
  @ApiProperty({ description: '客户端生成的 UUID' })
  @IsString()
  @Matches(CLIENT_ID_PATTERN, { message: 'clientId 格式不正确' })
  clientId!: string;
}

export class BulkUpsertDiaryEntriesDto {
  @ApiProperty({ type: [DiaryEntryInputDto] })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DiaryEntryInputDto)
  entries!: DiaryEntryInputDto[];
}