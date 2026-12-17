import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { isValidObjectId, Model, Types } from 'mongoose';

import { Student } from '../students/schemas/student.schema';
import { Module as SchoolModule, SchoolModuleDocument } from '../modules/schemas/module.schema';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { AttendanceReportQueryDto } from './dto/report-query.dto';
import { ScanAttendanceDto } from './dto/scan-attendance.dto';
import { UpdateAttendanceDto } from './dto/update-attendance.dto';
import { StartAttendanceSessionDto } from './dto/attendance-session.dto';
import { Attendance, AttendanceDocument } from './schemas/attendance.schema';
import {
  AttendanceSession,
  AttendanceSessionDocument,
} from './schemas/attendance-session.schema';
import {
  ClassSchedule,
  ClassScheduleDocument,
} from '../classes/schemas/class-schedule.schema';
import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '../common/exceptions';

type AttendanceStatus = 'present' | 'absent';

type AttendanceReportItem = {
  id: string;
  studentId: string;
  moduleId: string;
  moduleName: string;
  date: string;
  status: AttendanceStatus;
  markedAt: string;
};

const ATTENDANCE_STATUSES = ['present', 'absent'] as const;

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<AttendanceDocument>,

    @InjectModel(AttendanceSession.name)
    private readonly sessionModel: Model<AttendanceSessionDocument>,

    @InjectModel(ClassSchedule.name)
    private readonly classScheduleModel: Model<ClassScheduleDocument>,

    @InjectModel(Student.name)
    private readonly studentModel: Model<Student>,

    @InjectModel(SchoolModule.name)
    private readonly moduleModel: Model<SchoolModuleDocument>,
  ) {}

  async create(dto: CreateAttendanceDto): Promise<AttendanceDocument> {
    try {
      const studentExists = await this.studentModel.findOne({
        studentId: dto.studentId,
      });

      if (!studentExists) {
        throw new NotFoundException('Student not found');
      }

      if (!ATTENDANCE_STATUSES.includes(dto.status as AttendanceStatus)) {
        throw new BadRequestException('Invalid attendance status');
      }

      await this.ensureUniqueAttendanceSession(dto);

      const dateToUse = dto.date ?? new Date().toISOString();
      const sessionDate = this.normalizeSessionDate(dateToUse);

      let classStartTime = dto.classStartTime;
      let classEndTime = dto.classEndTime;

      if (!classStartTime || !classEndTime) {
        const scheduledClass = await this.classScheduleModel
          .findOne({
            moduleId: dto.moduleId,
            batch: (studentExists as any).batch,
            date: sessionDate,
          })
          .lean()
          .exec();
        if (scheduledClass) {
          classStartTime = classStartTime ?? scheduledClass.startTime;
          classEndTime = classEndTime ?? scheduledClass.endTime;
        } else {
          const session = await this.sessionModel
            .findOne({ moduleId: dto.moduleId, sessionDate })
            .lean()
            .exec();
          if (session) {
            classStartTime = classStartTime ?? session.startTime;
            classEndTime = classEndTime ?? session.endTime;
          }
        }
      }

      const attendance = await this.attendanceModel.create({
        ...dto,
        studentId: dto.studentId,
        date: dateToUse,
        sessionDate,
        classStartTime,
        classEndTime,
      });

      return attendance;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        error instanceof ConflictException
      ) {
        throw error;
      }

      if ((error as any)?.code === 11000) {
        throw new ConflictException('Attendance already marked for this session');
      }

      const message = error instanceof Error ? error.message : 'Internal server error';
      throw new InternalServerErrorException(message);
    }
  }

  async scanQr(
    dto: ScanAttendanceDto,
  ): Promise<{ success: true; message: string; attendance: AttendanceDocument }> {
    const qrToken = dto.qrToken?.trim();

    if (!qrToken) {
      throw new BadRequestException('QR token is required');
    }

    const student = await this.studentModel
      .findOne({ qrToken })
      .exec();

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    if (student.status !== 'approved') {
      throw new BadRequestException('Student is not approved');
    }

    const moduleRecord = isValidObjectId(dto.moduleId)
      ? await this.moduleModel.findById(dto.moduleId).exec()
      : null;

    if (!moduleRecord) {
      throw new NotFoundException('Module not found');
    }

    const attendance = await this.create({
      studentId: student.studentId,
      moduleId: dto.moduleId,
      moduleName: moduleRecord.name,
      date: dto.date ?? new Date().toISOString(),
      status: dto.status ?? 'present',
      markedAt: dto.markedAt ?? new Date().toISOString(),
      classStartTime: dto.classStartTime,
      classEndTime: dto.classEndTime,
    });

    return {
      success: true,
      message: 'Attendance marked successfully',
      attendance,
    };
  }


  async findAll(): Promise<any[]> {
    const records = await this.attendanceModel
      .find()
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    return this.enrichWithStudents(records);
  }

  async findOne(id: string): Promise<any> {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid attendance id');
    }

    const attendance = await this.attendanceModel
      .findById(id)
      .lean()
      .exec();

    if (!attendance) {
      throw new NotFoundException('Attendance not found');
    }

    const [enriched] = await this.enrichWithStudents([attendance]);
    return enriched;
  }

  async update(id: string, dto: UpdateAttendanceDto): Promise<AttendanceDocument> {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid attendance id');
    }

    const updated = await this.attendanceModel
      .findByIdAndUpdate(id, dto, {
        new: true,
        runValidators: true,
      })
      .exec();

    if (!updated) {
      throw new NotFoundException('Attendance not found');
    }

    return updated;
  }

  async remove(id: string): Promise<void> {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid attendance id');
    }

    const deleted = await this.attendanceModel.findByIdAndDelete(id);

    if (!deleted) {
      throw new NotFoundException('Attendance not found');
    }
  }

  async findByStudent(studentId: string): Promise<any[]> {
    const orQuery: Record<string, unknown>[] = [{ studentId }];
    if (isValidObjectId(studentId)) {
      orQuery.push({ _id: new Types.ObjectId(studentId) });
    }

    const student = await this.studentModel.findOne({ $or: orQuery }).lean().exec();

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    const idCandidates = [student.studentId, String((student as any)._id)].filter(Boolean);
    const records = await this.attendanceModel
      .find({ studentId: { $in: idCandidates } })
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    return this.enrichWithStudents(records);
  }

  async startSession(dto: StartAttendanceSessionDto): Promise<AttendanceSessionDocument> {
    const moduleRecord = isValidObjectId(dto.moduleId)
      ? await this.moduleModel.findById(dto.moduleId).lean().exec()
      : null;

    if (!moduleRecord && !dto.moduleName) {
      throw new NotFoundException('Module not found');
    }

    const sessionDate = dto.sessionDate ?? new Date().toISOString().split('T')[0];
    const moduleName = dto.moduleName?.trim() || moduleRecord?.name || 'Module';

    const session = await this.sessionModel
      .findOneAndUpdate(
        { moduleId: dto.moduleId, sessionDate },
        {
          $set: {
            moduleId: dto.moduleId,
            moduleName,
            batch: dto.batch,
            sessionDate,
            startTime: dto.startTime,
            endTime: dto.endTime,
            isClosed: false,
            closedAt: undefined,
          },
        },
        { upsert: true, new: true, runValidators: true },
      )
      .exec();

    return session;
  }

  async getSessions(query?: { date?: string; moduleId?: string }) {
    const filter: Record<string, unknown> = {};
    if (query?.date) filter.sessionDate = query.date;
    if (query?.moduleId) filter.moduleId = query.moduleId;

    return this.sessionModel
      .find(filter)
      .sort({ sessionDate: -1, startTime: 1 })
      .lean()
      .exec();
  }

  async closeSession(sessionId: string) {
    if (!isValidObjectId(sessionId)) {
      throw new BadRequestException('Invalid session id');
    }

    const session = await this.sessionModel.findById(sessionId).exec();
    if (!session) {
      throw new NotFoundException('Attendance session not found');
    }

    const studentFilter: Record<string, unknown> = {
      status: 'approved',
      modules: session.moduleId,
    };
    if (session.batch) {
      studentFilter.batch = session.batch;
    }

    const enrolledStudents = await this.studentModel
      .find(studentFilter)
      .select('studentId')
      .lean()
      .exec();

    const existingRecords = await this.attendanceModel
      .find({
        moduleId: session.moduleId,
        $or: [
          { sessionDate: session.sessionDate },
          { date: { $regex: `^${session.sessionDate}` } },
        ],
      })
      .select('studentId')
      .lean()
      .exec();

    const markedSet = new Set(existingRecords.map((r) => r.studentId));
    const nowIso = new Date().toISOString();

    const missingRecords = enrolledStudents
      .filter((s) => s.studentId && !markedSet.has(s.studentId))
      .map((s) => ({
        studentId: s.studentId,
        moduleId: session.moduleId,
        moduleName: session.moduleName,
        date: session.sessionDate,
        sessionDate: session.sessionDate,
        classStartTime: session.startTime,
        classEndTime: session.endTime,
        status: 'absent' as const,
        markedAt: nowIso,
      }));

    if (missingRecords.length > 0) {
      await this.attendanceModel.insertMany(missingRecords, { ordered: false }).catch((err) => {
        this.logger.warn(`Bulk absent insert warning: ${err?.message ?? err}`);
      });
    }

    session.isClosed = true;
    session.closedAt = nowIso;
    await session.save();

    return {
      success: true,
      session,
      absentMarkedCount: missingRecords.length,
    };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredSessions() {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const openSessions = await this.sessionModel
      .find({
        isClosed: false,
        $or: [
          { sessionDate: { $lt: today } },
          { sessionDate: today, endTime: { $lte: nowTime } },
        ],
      })
      .lean()
      .exec();

    for (const session of openSessions) {
      try {
        await this.closeSession(String(session._id));
      } catch (err) {
        this.logger.error(
          `Failed to auto-close session ${session._id}: ${(err as Error)?.message ?? err}`,
        );
      }
    }
  }

  private async enrichWithStudents(records: any[]) {
    if (!records || records.length === 0) return [];

    const rawIds = [...new Set(records.map((r) => String(r.studentId ?? '')).filter(Boolean))];
    const objectIds = rawIds
      .filter((id) => isValidObjectId(id))
      .map((id) => new Types.ObjectId(id));

    const students = await this.studentModel
      .find({
        $or: [
          { studentId: { $in: rawIds } },
          ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
        ],
      })
      .select('_id studentId fullNameEnglish')
      .lean()
      .exec();

    const byKey = new Map<string, { studentId: string; fullNameEnglish?: string }>();
    students.forEach((s: any) => {
      if (s.studentId) byKey.set(String(s.studentId), s);
      if (s._id) byKey.set(String(s._id), s);
    });

    return records.map((r) => {
      const rawKey = String(r.studentId ?? '');
      const student = byKey.get(rawKey);
      return {
        ...r,
        studentId: student?.studentId ?? rawKey,
        studentName: student?.fullNameEnglish ?? student?.studentId ?? rawKey,
      };
    });
  }

  async getReport(query: AttendanceReportQueryDto) {
    try {
      const dateFilter = this.buildDateFilter(query.date, query.from, query.to);
      const studentFilter: Record<string, unknown> = { status: 'approved' };

      if (query.studentId) {
        studentFilter.studentId = query.studentId;
        delete studentFilter.status;
      }

      if (query.batch) {
        studentFilter.batch = query.batch;
      }

      if (query.moduleId) {
        studentFilter.modules = query.moduleId;
      }

      const students = await this.studentModel
        .find(studentFilter)
        .select('studentId fullNameEnglish batch modules status')
        .lean<{
          studentId: string;
          fullNameEnglish?: string;
          batch: string;
          modules: string[];
          status: string;
        }[]>()
        .exec();

      if (query.studentId && students.length === 0) {
        throw new NotFoundException(`Student ${query.studentId} not found`);
      }

      const studentIds = students.map((student) => student.studentId);
      const attendanceFilter: Record<string, unknown> = {};

      if (studentIds.length > 0) {
        attendanceFilter.studentId = { $in: studentIds };
      } else if (query.studentId) {
        attendanceFilter.studentId = query.studentId;
      }

      if (query.moduleId) {
        attendanceFilter.moduleId = query.moduleId;
      }

      if (dateFilter) {
        attendanceFilter.date = dateFilter;
      }

      const attendanceRecords = await this.attendanceModel
        .find(attendanceFilter)
        .sort({ date: 1, studentId: 1, moduleId: 1 })
        .lean()
        .exec();

      const groupedStudents = students.map((student) => {
        const records = attendanceRecords.filter(
          (record) => record.studentId === student.studentId,
        );

        return {
          id: student.studentId,
          studentId: student.studentId,
          name: student.fullNameEnglish,
          batch: student.batch,
          modules: student.modules,
          attendance: records.map((record) => this.mapAttendanceRecord(record)),
        };
      });

      return {
        filters: {
          studentId: query.studentId ?? null,
          moduleId: query.moduleId ?? null,
          batch: query.batch ?? null,
          from: query.from ?? null,
          to: query.to ?? null,
          date: query.date ?? null,
        },
        summary: {
          totalStudents: groupedStudents.length,
          totalRecords: attendanceRecords.length,
          present: attendanceRecords.filter((r) => r.status === 'present').length,
          absent: attendanceRecords.filter((r) => r.status === 'absent').length,
        },
        students: groupedStudents,
      };
    } catch (error: unknown) {
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error;
      }

      throw new InternalServerErrorException('Failed to generate attendance report');
    }
  }

  private buildDateFilter(
    date?: string,
    from?: string,
    to?: string,
  ): string | { $gte?: string; $lte?: string } | undefined {
    if (date) {
      this.assertDateString(date, 'date');
      return date;
    }

    if (!from && !to) {
      return undefined;
    }

    if (from) {
      this.assertDateString(from, 'from');
    }

    if (to) {
      this.assertDateString(to, 'to');
    }

    if (from && to && from > to) {
      throw new BadRequestException('from must be less than or equal to to');
    }

    return {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }

  private normalizeSessionDate(date: string): string {
    return new Date(date).toISOString().split('T')[0];
  }

  private async ensureUniqueAttendanceSession(
    dto: CreateAttendanceDto,
  ): Promise<void> {
    const normalizedDate = this.normalizeSessionDate(dto.date);

    const query: Record<string, unknown> = {
      studentId: dto.studentId,
      moduleId: dto.moduleId,
      date: { $regex: `^${normalizedDate}` },
    };
    if (dto.classStartTime) {
      query.classStartTime = dto.classStartTime;
    }

    const existing = await this.attendanceModel
      .findOne(query)
      .exec();

    if (existing) {
      throw new ConflictException(
        'Attendance already marked for this session',
      );
    }
  }

  private assertDateString(value: string, field: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(`${field} must be in YYYY-MM-DD format`);
    }
  }

  private mapAttendanceRecord(record: Attendance & { _id?: unknown }): AttendanceReportItem {
    return {
      id: String(record._id ?? ''),
      studentId: record.studentId,
      moduleId: record.moduleId,
      moduleName: record.moduleName,
      date: record.date,
      status: record.status,
      markedAt: record.markedAt,
    };
  }
}
