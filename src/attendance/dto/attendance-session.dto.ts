import { IsNotEmpty, IsOptional, IsString, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class StartAttendanceSessionDto {
  @ApiProperty({ example: '665f1b2c3d4e5f6789019999' })
  @IsString()
  @IsNotEmpty()
  readonly moduleId!: string;

  @ApiPropertyOptional({ example: 'Advanced ICT' })
  @IsOptional()
  @IsString()
  readonly moduleName?: string;

  @ApiPropertyOptional({ example: '2026' })
  @IsOptional()
  @IsString()
  readonly batch?: string;

  @ApiPropertyOptional({ example: '2026-12-15' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'sessionDate must be YYYY-MM-DD' })
  readonly sessionDate?: string;

  @ApiProperty({ example: '09:00' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be HH:mm' })
  readonly startTime!: string;

  @ApiProperty({ example: '11:00' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be HH:mm' })
  readonly endTime!: string;
}
