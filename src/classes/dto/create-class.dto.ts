import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class CreateClassDto {
  @ApiPropertyOptional({ example: 'Physics: Revision Session' })
  @IsOptional()
  @IsString()
  readonly title?: string;

  @ApiProperty({ example: ['665f1b2c3d4e5f6789019999'] })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  readonly moduleIds!: string[];

  @ApiProperty({ example: ['2026'] })
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  readonly batches!: string[];

  @ApiPropertyOptional({ example: '665f1b2c3d4e5f6789018888' })
  @IsOptional()
  @IsString()
  readonly teacherId?: string;

  @ApiPropertyOptional({ example: 'Jathubalatharan Thurai' })
  @IsOptional()
  @IsString()
  readonly teacherName?: string;

  @ApiProperty({ example: '2026-12-16' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  readonly date!: string;

  @ApiProperty({ example: '09:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'startTime must be HH:mm' })
  readonly startTime!: string;

  @ApiProperty({ example: '11:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'endTime must be HH:mm' })
  readonly endTime!: string;

  @ApiPropertyOptional({ example: 'Hall A' })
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

  @ApiPropertyOptional({ example: 1, description: 'Number of weekly occurrences (1 = single date)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(52)
  readonly repeatWeeks?: number;
}
