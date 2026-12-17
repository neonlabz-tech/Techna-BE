import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Role } from '../enums/role.enum';
import { Admin, AdminDocument } from './schemas/admin.schema';

@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    @InjectModel(Admin.name) private adminModel: Model<AdminDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || user.role !== Role.ADMIN) {
      throw new ForbiddenException('Super Admin access required');
    }

    const admin = await this.adminModel
      .findById(user.userId)
      .select('isSuperAdmin isActive')
      .lean();

    if (!admin || !admin.isActive || !admin.isSuperAdmin) {
      throw new ForbiddenException('Super Admin access required');
    }

    return true;
  }
}
