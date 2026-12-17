import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { Admin, AdminDocument } from './schemas/admin.schema';
import { ALL_ADMIN_PAGES } from './admin-pages';

export interface CreateAdminDto {
  name?: string;
  email: string;
  password: string;
  allowedPages?: string[];
  isActive?: boolean;
}

export interface UpdateAdminDto {
  name?: string;
  email?: string;
  allowedPages?: string[];
  isActive?: boolean;
}

@Injectable()
export class AdminService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectModel(Admin.name) private adminModel: Model<AdminDocument>,
  ) {}

  async onApplicationBootstrap() {
    const adminCount = await this.adminModel.countDocuments();

    if (adminCount === 0) {
      this.logger.warn(
        'No admin found in database! Please manually insert an admin ' +
          'document into the "admin" collection via MongoDB Compass.',
      );
      return;
    }

    const superAdminCount = await this.adminModel.countDocuments({
      isSuperAdmin: true,
    });

    if (superAdminCount === 0) {
      const firstAdmin = await this.adminModel
        .findOne({})
        .sort({ createdAt: 1 });
      if (firstAdmin) {
        firstAdmin.isSuperAdmin = true;
        firstAdmin.allowedPages = [...ALL_ADMIN_PAGES];
        await firstAdmin.save();
        this.logger.log(
          `Promoted existing admin (${firstAdmin.email}) to Super Admin`,
        );
      }
    }

    this.logger.log(`Admin ready ✅ (${adminCount} admin(s) in DB)`);
  }

  private sanitizePages(pages?: string[]): string[] {
    if (!Array.isArray(pages)) return [];
    const allowedSet = new Set<string>(ALL_ADMIN_PAGES);
    return Array.from(new Set(pages.filter((p) => allowedSet.has(p))));
  }

  async registerAdmin(
    email: string,
    password: string,
  ): Promise<{ message: string }> {
    const normalizedEmail = email.toLowerCase().trim();

    const existingAdmin = await this.adminModel.findOne({
      email: normalizedEmail,
    });
    if (existingAdmin) {
      throw new ConflictException('Admin with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const totalAdmins = await this.adminModel.countDocuments();
    const isSuperAdmin = totalAdmins === 0;

    const admin = new this.adminModel({
      email: normalizedEmail,
      password: hashedPassword,
      role: 'admin',
      isSuperAdmin,
      allowedPages: isSuperAdmin ? [...ALL_ADMIN_PAGES] : [],
      isActive: true,
    });

    await admin.save();
    this.logger.log(`New admin registered: ${normalizedEmail}`);

    return { message: 'Admin registered successfully' };
  }

  async listAdmins() {
    const admins = await this.adminModel
      .find({})
      .select('-password')
      .sort({ isSuperAdmin: -1, createdAt: -1 })
      .lean();

    return admins.map((a: any) => ({
      _id: String(a._id),
      name: a.name || a.email.split('@')[0],
      email: a.email,
      isSuperAdmin: Boolean(a.isSuperAdmin),
      allowedPages: a.isSuperAdmin
        ? [...ALL_ADMIN_PAGES]
        : Array.isArray(a.allowedPages)
          ? a.allowedPages
          : [],
      isActive: Boolean(a.isActive),
      createdAt: a.createdAt,
    }));
  }

  async createAdminUser(dto: CreateAdminDto) {
    const email = dto.email?.toLowerCase().trim();
    if (!email || !dto.password) {
      throw new BadRequestException('Email and password are required');
    }
    if (dto.password.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters');
    }

    const existing = await this.adminModel.findOne({ email });
    if (existing) {
      throw new ConflictException('An admin with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);
    const allowedPages = this.sanitizePages(dto.allowedPages);

    const created = await this.adminModel.create({
      name: dto.name?.trim() || email.split('@')[0],
      email,
      password: hashedPassword,
      role: 'admin',
      isSuperAdmin: false,
      allowedPages,
      isActive: dto.isActive ?? true,
    });

    return {
      _id: String(created._id),
      name: created.name,
      email: created.email,
      isSuperAdmin: false,
      allowedPages: created.allowedPages,
      isActive: created.isActive,
    };
  }

  async updateAdminUser(
    id: string,
    dto: UpdateAdminDto,
    currentUserId: string,
  ) {
    const admin = await this.adminModel.findById(id);
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    if (admin.isSuperAdmin && dto.isActive === false) {
      throw new ForbiddenException('Cannot deactivate a Super Admin');
    }

    if (String(admin._id) === String(currentUserId) && dto.isActive === false) {
      throw new ForbiddenException('Cannot deactivate your own account');
    }

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.toLowerCase().trim();
      if (!normalizedEmail) {
        throw new BadRequestException('Email cannot be empty');
      }
      const duplicate = await this.adminModel.findOne({
        email: normalizedEmail,
        _id: { $ne: admin._id },
      });
      if (duplicate) {
        throw new ConflictException('Another admin already uses this email');
      }
      admin.email = normalizedEmail;
    }

    if (dto.name !== undefined) {
      admin.name = dto.name.trim() || admin.email.split('@')[0];
    }

    if (!admin.isSuperAdmin && dto.allowedPages !== undefined) {
      admin.allowedPages = this.sanitizePages(dto.allowedPages);
    }

    if (dto.isActive !== undefined) {
      admin.isActive = dto.isActive;
    }

    await admin.save();

    return {
      _id: String(admin._id),
      name: admin.name || admin.email.split('@')[0],
      email: admin.email,
      isSuperAdmin: Boolean(admin.isSuperAdmin),
      allowedPages: admin.isSuperAdmin
        ? [...ALL_ADMIN_PAGES]
        : admin.allowedPages,
      isActive: admin.isActive,
    };
  }

  async resetAdminPassword(id: string, password: string) {
    if (!password || password.length < 6) {
      throw new BadRequestException('Password must be at least 6 characters');
    }

    const admin = await this.adminModel.findById(id);
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    admin.password = await bcrypt.hash(password, 10);
    await admin.save();

    return { message: 'Password updated successfully' };
  }

  async deleteAdminUser(id: string, currentUserId: string) {
    const admin = await this.adminModel.findById(id);
    if (!admin) {
      throw new NotFoundException('Admin not found');
    }

    if (admin.isSuperAdmin) {
      throw new ForbiddenException('Cannot delete a Super Admin');
    }

    if (String(admin._id) === String(currentUserId)) {
      throw new ForbiddenException('Cannot delete your own account');
    }

    await this.adminModel.findByIdAndDelete(id);
    return { message: 'Admin deleted successfully' };
  }
}
