import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AdminDocument = HydratedDocument<Admin>;

@Schema({ timestamps: true, collection: 'admin' })
export class Admin {
  @Prop({ trim: true })
  name?: string;

  @Prop({ required: true, unique: true })
  email!: string;

  @Prop({ required: true })
  password!: string;

  @Prop({ default: 'admin' })
  role!: string;

  @Prop({ default: false })
  isSuperAdmin!: boolean;

  @Prop({ type: [String], default: [] })
  allowedPages!: string[];

  @Prop({ default: true })
  isActive!: boolean;
}

export const AdminSchema = SchemaFactory.createForClass(Admin);
