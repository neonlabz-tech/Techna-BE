import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ClassScheduleDocument = HydratedDocument<ClassSchedule>;

@Schema({ timestamps: true })
export class ClassSchedule {
  @Prop()
  title?: string;

  @Prop({ required: true })
  moduleId!: string;

  @Prop({ required: true })
  moduleName!: string;

  @Prop()
  teacherId?: string;

  @Prop()
  teacherName?: string;

  @Prop({ required: true })
  batch!: string;

  @Prop({ required: true })
  date!: string; // YYYY-MM-DD

  @Prop({ required: true })
  startTime!: string; // HH:mm

  @Prop({ required: true })
  endTime!: string; // HH:mm

  @Prop()
  venue?: string;

  @Prop()
  description?: string;

  @Prop({ default: 'scheduled' })
  status!: string;

  @Prop({ default: false })
  isClosed!: boolean;

  @Prop()
  closedAt?: string;
}

export const ClassScheduleSchema = SchemaFactory.createForClass(ClassSchedule);

ClassScheduleSchema.index(
  { moduleId: 1, batch: 1, date: 1, startTime: 1 },
  { unique: true, name: 'unique_class_schedule_slot' },
);
