import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  Announcement,
  AnnouncementDocument,
} from './schemas/announcement.schema';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';

@Injectable()
export class AnnouncementsService {
  constructor(
    @InjectModel(Announcement.name)
    private readonly announcementModel: Model<AnnouncementDocument>,
  ) {}

  private getTodayColomboStr(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Colombo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  async create(dto: CreateAnnouncementDto) {
    return this.announcementModel.create({
      ...dto,
      expiryDate: dto.expiryDate?.trim() || undefined,
      audience: 'All Students',
      batch: dto.batch?.trim() || 'None',
      author: dto.author || 'Super Admin',
    });
  }

  async findAll(includeExpired = false) {
    const items = await this.announcementModel.find().sort({ createdAt: -1 });
    if (includeExpired) return items;

    const todayStr = this.getTodayColomboStr();
    return items.filter(
      (item) => !item.expiryDate || item.expiryDate >= todayStr,
    );
  }

  async update(id: string, dto: UpdateAnnouncementDto) {
    const updated = await this.announcementModel.findByIdAndUpdate(
      id,
      {
        ...dto,
        expiryDate: dto.expiryDate?.trim() || '',
        audience: 'All Students',
        batch: dto.batch?.trim() || 'None',
        author: dto.author || 'Super Admin',
      },
      { new: true },
    );

    if (!updated) throw new NotFoundException('Announcement not found');
    return updated;
  }

  async remove(id: string) {
    const deleted = await this.announcementModel.findByIdAndDelete(id);

    if (!deleted) throw new NotFoundException('Announcement not found');
    return { message: 'Announcement deleted successfully' };
  }
}
