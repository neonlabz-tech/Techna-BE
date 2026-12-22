import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import type { CreateAdminDto, UpdateAdminDto } from './admin.service';
import { Public } from '../auth/public.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SuperAdminGuard } from './super-admin.guard';

@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /**
   * Register a new admin
   * This endpoint should be disabled after initial setup or protected
   */
  @Post('register')
  @Public()
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: { type: 'string', example: 'admin@techna.com' },
        password: { type: 'string', example: 'Admin@1234' },
      },
    },
  })
  @HttpCode(HttpStatus.CREATED)
  async registerAdmin(@Body() body: { email: string; password: string }) {
    return this.adminService.registerAdmin(body.email, body.password);
  }

  @Get('users')
  @UseGuards(JwtAuthGuard, SuperAdminGuard)
  async listAdmins() {
    return this.adminService.listAdmins();
  }

  @Post('users')
  @UseGuards(JwtAuthGuard, SuperAdminGuard)
  @HttpCode(HttpStatus.CREATED)
  async createAdmin(@Body() body: CreateAdminDto) {
    return this.adminService.createAdminUser(body);
  }

  @Patch('users/:id')
  @UseGuards(JwtAuthGuard, SuperAdminGuard)
  async updateAdmin(
    @Param('id') id: string,
    @Body() body: UpdateAdminDto,
    @Req() req: any,
  ) {
    return this.adminService.updateAdminUser(id, body, req.user?.userId);
  }

  @Patch('users/:id/password')
  @UseGuards(JwtAuthGuard, SuperAdminGuard)
  async resetPassword(
    @Param('id') id: string,
    @Body() body: { password: string },
  ) {
    return this.adminService.resetAdminPassword(id, body.password);
  }

  @Delete('users/:id')
  @UseGuards(JwtAuthGuard, SuperAdminGuard)
  async deleteAdmin(@Param('id') id: string, @Req() req: any) {
    return this.adminService.deleteAdminUser(id, req.user?.userId);
  }
}
