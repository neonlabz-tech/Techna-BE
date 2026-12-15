import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

import { Attendance, AttendanceSchema } from './schemas/attendance.schema';
import {
  AttendanceSession,
  AttendanceSessionSchema,
} from './schemas/attendance-session.schema';
import { Student, StudentSchema } from '../students/schemas/student.schema';
import {
  Module as SchoolModule,
  ModuleSchema,
} from '../modules/schemas/module.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Attendance.name, schema: AttendanceSchema },
      { name: AttendanceSession.name, schema: AttendanceSessionSchema },
      { name: Student.name, schema: StudentSchema },
      { name: SchoolModule.name, schema: ModuleSchema },
    ]),
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
