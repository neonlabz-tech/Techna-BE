import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { ClassesService } from './classes.service';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { Role } from '../enums/role.enum';

@Controller('classes')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ClassesController {
  constructor(private readonly classesService: ClassesService) {}

  @Post()
  @Roles(Role.ADMIN, Role.TEACHER)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateClassDto) {
    const classes = await this.classesService.create(dto);
    return { success: true, classes };
  }

  @Get()
  @Roles(Role.ADMIN, Role.TEACHER)
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Query('date') date?: string,
    @Query('month') month?: string,
    @Query('batch') batch?: string,
    @Query('moduleId') moduleId?: string,
  ) {
    const classes = await this.classesService.findAll({
      date,
      month,
      batch,
      moduleId,
    });
    return { success: true, classes };
  }

  @Get('student')
  @Roles(Role.STUDENT, Role.ADMIN, Role.TEACHER)
  @HttpCode(HttpStatus.OK)
  async findForStudent(
    @Request() req: any,
    @Query('date') date?: string,
    @Query('month') month?: string,
  ) {
    const studentId = req.user?.studentId || req.user?.userId;
    const classes = await this.classesService.findForStudent(
      studentId,
      {
        date,
        month,
      },
      req.user?.email,
    );
    return { success: true, classes };
  }

  @Patch(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() dto: UpdateClassDto) {
    const classSchedule = await this.classesService.update(id, dto);
    return { success: true, classSchedule };
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.TEACHER)
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return this.classesService.remove(id);
  }

  @Post(':id/close')
  @Roles(Role.ADMIN, Role.TEACHER)
  @HttpCode(HttpStatus.OK)
  async close(@Param('id') id: string) {
    return this.classesService.closeClass(id);
  }
}
