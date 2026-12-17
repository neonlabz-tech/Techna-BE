import { IsOptional, IsString, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateClassDto {
  @ApiPropertyOptional({ example: 'Physics: Revision Session' })
  @IsOptional()
  @IsString()
  readonly title?: string;

  @ApiPropertyOptional({ example: '665f1b2c3d4e5f6789019999' })
  @IsOptional()
  @IsString()
  readonly moduleId?: string;

  @ApiPropertyOptional({ example: 'Engineering Technology' })
  @IsOptional()
  @IsString()
  readonly moduleName?: string;

  @ApiPropertyOptional({ example: '665f1b2c3d4e5f6789018888' })
  @IsOptional()
  @IsString()
  readonly teacherId?: string;

  @ApiPropertyOptional({ example: 'Jathubalatharan Thurai' })
  @IsOptional()
  @IsString()
  readonly teacherName?: string;

  @ApiPropertyOptional({ example: '2026-12-16' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  readonly date?: string;

  @ApiPropertyOptional({ example: '09:00' })
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be HH:mm' })
  readonly startTime?: string;

  @ApiPropertyOptional({ example: '11:00' })
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be HH:mm' })
  readonly endTime?: string;

  @ApiPropertyOptional({ example: 'Hall 01' })
  @IsOptional()
  @IsString()
  readonly venue?: string;

  @ApiPropertyOptional({ example: 'Bring past papers' })
  @IsOptional()
  @IsString()
  readonly description?: string;

  @ApiPropertyOptional({ example: 'scheduled' })
  @IsOptional()
  @IsString()
  readonly status?: string;

  @ApiPropertyOptional({ example: '2026' })
  @IsOptional()
  @IsString()
  readonly batch?: string;
}
