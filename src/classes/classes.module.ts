import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ClassesController } from './classes.controller';
import { ClassesService } from './classes.service';
import {
  ClassSchedule,
  ClassScheduleSchema,
} from './schemas/class-schedule.schema';
import { Student, StudentSchema } from '../students/schemas/student.schema';
import {
  Module as SchoolModule,
  ModuleSchema,
} from '../modules/schemas/module.schema';
import {
  Attendance,
  AttendanceSchema,
} from '../attendance/schemas/attendance.schema';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    NotificationsModule,
    MongooseModule.forFeature([
      { name: ClassSchedule.name, schema: ClassScheduleSchema },
      { name: Student.name, schema: StudentSchema },
      { name: SchoolModule.name, schema: ModuleSchema },
      { name: Attendance.name, schema: AttendanceSchema },
    ]),
  ],
  controllers: [ClassesController],
  providers: [ClassesService],
  exports: [ClassesService],
})
export class ClassesModule {}
