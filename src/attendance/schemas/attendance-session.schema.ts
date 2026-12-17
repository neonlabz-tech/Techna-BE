import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AttendanceSessionDocument = HydratedDocument<AttendanceSession>;

@Schema({ timestamps: true })
export class AttendanceSession {
  @Prop({ required: true })
  moduleId!: string;

  @Prop({ required: true })
  moduleName!: string;

  @Prop()
  batch?: string;

  @Prop({ required: true })
  sessionDate!: string;

  @Prop({ required: true })
  startTime!: string;

  @Prop({ required: true })
  endTime!: string;

  @Prop({ default: false })
  isClosed!: boolean;

  @Prop()
  closedAt?: string;
}

export const AttendanceSessionSchema =
  SchemaFactory.createForClass(AttendanceSession);

AttendanceSessionSchema.index(
  { moduleId: 1, sessionDate: 1 },
  { unique: true, name: 'unique_session_per_module_day' },
);
