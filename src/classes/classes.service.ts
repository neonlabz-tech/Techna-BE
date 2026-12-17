import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { isValidObjectId, Model, Types } from 'mongoose';
import {
  ClassSchedule,
  ClassScheduleDocument,
} from './schemas/class-schedule.schema';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';
import { Student } from '../students/schemas/student.schema';
import {
  Module as SchoolModule,
  SchoolModuleDocument,
} from '../modules/schemas/module.schema';
import {
  Attendance,
  AttendanceDocument,
} from '../attendance/schemas/attendance.schema';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ClassesService {
  private readonly logger = new Logger(ClassesService.name);

  constructor(
    @InjectModel(ClassSchedule.name)
    private readonly classModel: Model<ClassScheduleDocument>,
    @InjectModel(Student.name)
    private readonly studentModel: Model<any>,
    @InjectModel(SchoolModule.name)
    private readonly moduleModel: Model<SchoolModuleDocument>,
    @InjectModel(Attendance.name)
    private readonly attendanceModel: Model<AttendanceDocument>,
    private readonly notificationsService: NotificationsService,
  ) {}

  private getColomboDateAndTime(): { today: string; nowTime: string } {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Colombo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());

    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? '00';
    const hour = get('hour') === '24' ? '00' : get('hour');
    return {
      today: `${get('year')}-${get('month')}-${get('day')}`,
      nowTime: `${hour}:${get('minute')}`,
    };
  }

  private addDays(dateStr: string, days: number): string {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().split('T')[0];
  }

  async create(dto: CreateClassDto) {
    if (dto.endTime <= dto.startTime) {
      throw new BadRequestException('End time must be after start time');
    }

    const { today, nowTime } = this.getColomboDateAndTime();
    if (dto.date < today) {
      throw new BadRequestException('Cannot schedule a class on a past date');
    }
    if (dto.date === today && dto.startTime <= nowTime) {
      throw new BadRequestException('Start time cannot be in the past for today');
    }

    const uniqueModuleIds = [...new Set(dto.moduleIds.filter(Boolean))];
    const uniqueBatches = [...new Set(dto.batches.map((b) => b.trim()).filter(Boolean))];
    if (uniqueModuleIds.length === 0 || uniqueBatches.length === 0) {
      throw new BadRequestException('Select at least one module and batch');
    }

    const objectIds = uniqueModuleIds
      .filter((id) => isValidObjectId(id))
      .map((id) => new Types.ObjectId(id));

    const modules = await this.moduleModel
      .find({ _id: { $in: objectIds } })
      .lean()
      .exec();

    const moduleMap = new Map<string, string>();
    modules.forEach((m: any) => moduleMap.set(String(m._id), m.name));

    const repeatWeeks = dto.repeatWeeks ?? 1;
    const created: any[] = [];

    for (let w = 0; w < repeatWeeks; w++) {
      const targetDate = this.addDays(dto.date, w * 7);
      for (const moduleId of uniqueModuleIds) {
        const moduleName = moduleMap.get(moduleId);
        if (!moduleName) {
          throw new NotFoundException(`Module ${moduleId} not found`);
        }

        for (const batch of uniqueBatches) {
          try {
            const doc = await this.classModel.create({
              title: dto.title?.trim() || undefined,
              moduleId,
              moduleName,
              teacherId: dto.teacherId?.trim() || undefined,
              teacherName: dto.teacherId?.trim()
                ? dto.teacherName?.trim() || undefined
                : undefined,
              batch,
              date: targetDate,
              startTime: dto.startTime,
              endTime: dto.endTime,
              venue: dto.venue?.trim() || undefined,
              description: dto.description?.trim() || undefined,
              status: dto.status?.trim() || 'scheduled',
              isClosed: false,
            });
            created.push(doc.toObject());
            if (w === 0) {
              void this.notificationsService.notifyClassScheduled({
                moduleId,
                moduleName,
                batch,
                date: targetDate,
                startTime: dto.startTime,
                endTime: dto.endTime,
                venue: dto.venue?.trim() || undefined,
              });
            }
          } catch (err: any) {
            if (err?.code === 11000) {
              throw new ConflictException(
                `Class already scheduled for ${moduleName} (${batch}) on ${targetDate} at ${dto.startTime}`,
              );
            }
            throw err;
          }
        }
      }
    }

    return created;
  }

  async findAll(query?: {
    date?: string;
    month?: string;
    batch?: string;
    moduleId?: string;
  }) {
    const filter: Record<string, unknown> = {};
    if (query?.date) {
      filter.date = query.date;
    } else if (query?.month) {
      filter.date = { $regex: `^${query.month}-` };
    }
    if (query?.batch) filter.batch = query.batch;
    if (query?.moduleId) filter.moduleId = query.moduleId;

    return this.classModel
      .find(filter)
      .sort({ date: 1, startTime: 1 })
      .lean()
      .exec();
  }

  private normalizeText(value?: string) {
    return String(value ?? '')
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async findForStudent(
    studentIdentifier: string,
    query?: { date?: string; month?: string },
    email?: string,
  ) {
    const orQuery: Record<string, unknown>[] = [];
    if (studentIdentifier) {
      orQuery.push({ studentId: studentIdentifier });
      if (isValidObjectId(studentIdentifier)) {
        orQuery.push({ _id: new Types.ObjectId(studentIdentifier) });
      }
    }
    if (email) {
      orQuery.push({ email: email.toLowerCase().trim() });
    }

    if (orQuery.length === 0) return [];

    const student = await this.studentModel
      .findOne({ $or: orQuery })
      .select('studentId batch modules mainSubjects basketSubject')
      .lean()
      .exec();

    if (!student) {
      return [];
    }

    const rawSelections = [
      ...(Array.isArray((student as any).modules) ? (student as any).modules : []),
      ...(Array.isArray((student as any).mainSubjects) ? (student as any).mainSubjects : []),
      ...((student as any).basketSubject ? [(student as any).basketSubject] : []),
    ]
      .map((v) => String(v ?? '').trim())
      .filter(Boolean);

    const filter: Record<string, unknown> = {};
    if ((student as any).batch) {
      filter.batch = String((student as any).batch).trim();
    }

    if (query?.date) {
      filter.date = query.date;
    } else if (query?.month) {
      filter.date = { $regex: `^${query.month}-` };
    }

    const classes = await this.classModel
      .find(filter)
      .sort({ date: 1, startTime: 1 })
      .lean()
      .exec();

    if (rawSelections.length === 0) {
      return classes;
    }

    const rawSet = new Set(rawSelections.map((s) => s.toLowerCase()));
    const normSelections = rawSelections.map((s) => this.normalizeText(s)).filter(Boolean);

    return classes.filter((cls: any) => {
      if (rawSet.has(String(cls.moduleId).toLowerCase())) return true;
      const normClassMod = this.normalizeText(cls.moduleName);
      return normSelections.some(
        (sel) =>
          sel === normClassMod ||
          normClassMod.includes(sel) ||
          sel.includes(normClassMod),
      );
    });
  }

  async update(id: string, dto: UpdateClassDto) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid class id');
    }

    const existing = await this.classModel.findById(id).lean().exec();
    if (!existing) {
      throw new NotFoundException('Class schedule not found');
    }

    const effectiveDate = dto.date ?? existing.date;
    const effectiveStart = dto.startTime ?? existing.startTime;
    const effectiveEnd = dto.endTime ?? existing.endTime;

    if (effectiveEnd <= effectiveStart) {
      throw new BadRequestException('End time must be after start time');
    }

    const { today, nowTime } = this.getColomboDateAndTime();
    if (effectiveDate < today) {
      throw new BadRequestException('Cannot schedule a class on a past date');
    }
    if (effectiveDate === today && effectiveStart <= nowTime) {
      throw new BadRequestException('Start time cannot be in the past for today');
    }

    const updated = await this.classModel
      .findByIdAndUpdate(id, dto, { new: true, runValidators: true })
      .lean()
      .exec();

    return updated;
  }

  async remove(id: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid class id');
    }

    const deleted = await this.classModel.findByIdAndDelete(id).lean().exec();
    if (!deleted) {
      throw new NotFoundException('Class schedule not found');
    }

    return { id };
  }

  async closeClass(id: string) {
    if (!isValidObjectId(id)) {
      throw new BadRequestException('Invalid class id');
    }

    const cls = await this.classModel.findById(id).exec();
    if (!cls) {
      throw new NotFoundException('Class schedule not found');
    }

    const batchStudents = await this.studentModel
      .find({
        status: 'approved',
        batch: cls.batch,
      })
      .select('studentId modules mainSubjects basketSubject')
      .lean()
      .exec();

    const normClassMod = this.normalizeText(cls.moduleName);
    const enrolledStudents = batchStudents.filter((s: any) => {
      const selections = [
        ...(Array.isArray(s.modules) ? s.modules : []),
        ...(Array.isArray(s.mainSubjects) ? s.mainSubjects : []),
        ...(s.basketSubject ? [s.basketSubject] : []),
      ]
        .map((v) => String(v ?? '').trim())
        .filter(Boolean);

      return selections.some((sel) => {
        if (sel.toLowerCase() === String(cls.moduleId).toLowerCase()) return true;
        const normSel = this.normalizeText(sel);
        return (
          Boolean(normSel) &&
          (normSel === normClassMod ||
            normClassMod.includes(normSel) ||
            normSel.includes(normClassMod))
        );
      });
    });

    const existingRecords = await this.attendanceModel
      .find({
        moduleId: cls.moduleId,
        classStartTime: cls.startTime,
        $or: [{ sessionDate: cls.date }, { date: { $regex: `^${cls.date}` } }],
      })
      .select('studentId')
      .lean()
      .exec();

    const markedSet = new Set(existingRecords.map((r) => r.studentId));
    const nowIso = new Date().toISOString();

    const missingRecords = enrolledStudents
      .filter((s: any) => s.studentId && !markedSet.has(s.studentId))
      .map((s: any) => ({
        studentId: s.studentId,
        moduleId: cls.moduleId,
        moduleName: cls.moduleName,
        date: cls.date,
        sessionDate: cls.date,
        classStartTime: cls.startTime,
        classEndTime: cls.endTime,
        status: 'absent' as const,
        markedAt: nowIso,
      }));

    if (missingRecords.length > 0) {
      await this.attendanceModel
        .insertMany(missingRecords, { ordered: false })
        .catch((err) => {
          this.logger.warn(`Bulk absent insert warning: ${err?.message ?? err}`);
        });
    }

    cls.isClosed = true;
    cls.closedAt = nowIso;
    await cls.save();

    return {
      success: true,
      classSchedule: cls,
      absentMarkedCount: missingRecords.length,
    };
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async autoCloseExpiredClasses() {
    const { today, nowTime } = this.getColomboDateAndTime();

    const expired = await this.classModel
      .find({
        isClosed: false,
        $or: [
          { date: { $lt: today } },
          { date: today, endTime: { $lte: nowTime } },
        ],
      })
      .lean()
      .exec();

    for (const cls of expired) {
      try {
        await this.closeClass(String(cls._id));
      } catch (err) {
        this.logger.error(
          `Failed to auto-close class ${cls._id}: ${(err as Error)?.message ?? err}`,
        );
      }
    }
  }
}
