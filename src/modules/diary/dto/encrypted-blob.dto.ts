import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength } from 'class-validator';

export const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

export class EncryptedBlobDto {
  @ApiProperty({ description: 'Base64 AES-GCM IV' })
  @IsString()
  @Matches(BASE64_PATTERN, { message: 'iv 必须是 Base64' })
  @MaxLength(64)
  iv!: string;

  @ApiProperty({ description: 'Base64 AES-GCM 密文（含认证标签）' })
  @IsString()
  @Matches(BASE64_PATTERN, { message: 'payload 必须是 Base64' })
  @MaxLength(2_000_000)
  payload!: string;
}