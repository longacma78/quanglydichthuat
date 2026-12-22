import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import { hashPassword, toPublicUser, verifyPassword } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errors.ts';

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự.').max(80).optional(),
  firstName: z.string().trim().max(50).optional(),
  lastName: z.string().trim().max(50).optional(),
  phone: z.string().trim().max(24).optional(),
  environment: z
    .enum([
      'student',
      'teacher',
      'office',
      'business',
      'organization',
      'freelancer',
      'research',
      'personal',
      'other',
    ])
    .optional(),
  title: z.string().trim().max(80).optional(),
  organization: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(400).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.'),
  newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự.').max(128),
});

export function getProfile(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng.');
  }
  const dossierCount = db.dossiers.filter((d) => d.ownerId === userId).length;
  const versionCount = db.versions.filter((v) => v.ownerId === userId).length;
  const languageCount = db.languages.filter((l) => l.ownerId === userId).length;

  res.status(200).json({
    success: true,
    data: {
      ...toPublicUser(user),
      stats: {
        dossierCount,
        versionCount,
        languageCount,
      },
    },
  });
}

export function updateProfile(req: AuthenticatedRequest, res: Response): void {
  const input = updateProfileSchema.parse(req.body);
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy hồ sơ người dùng.');
  }

  if (input.firstName !== undefined) user.firstName = input.firstName;
  if (input.lastName !== undefined) user.lastName = input.lastName;
  if (input.fullName !== undefined) {
    user.fullName = input.fullName;
  } else if (input.firstName !== undefined || input.lastName !== undefined) {
    const combined = `${user.lastName ?? ''} ${user.firstName ?? ''}`.trim();
    if (combined) user.fullName = combined;
  }
  if (input.phone !== undefined) user.phone = input.phone;
  if (input.environment !== undefined) user.environment = input.environment;
  if (input.title !== undefined) user.title = input.title;
  if (input.organization !== undefined) user.organization = input.organization;
  if (input.bio !== undefined) user.bio = input.bio;
  user.updatedAt = new Date().toISOString();

  saveDb();
  res.status(200).json({
    success: true,
    message: 'Cập nhật hồ sơ cá nhân thành công.',
    data: toPublicUser(user),
  });
}

export function changePassword(req: AuthenticatedRequest, res: Response): void {
  const input = changePasswordSchema.parse(req.body);
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }
  if (!user.isDemo && !verifyPassword(input.currentPassword, user.passwordSalt, user.passwordHash)) {
    throw new AppError(400, 'WRONG_PASSWORD', 'Mật khẩu hiện tại không chính xác.');
  }
  const { hash, salt } = hashPassword(input.newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  user.isDemo = false;
  user.updatedAt = new Date().toISOString();
  saveDb();

  res.status(200).json({
    success: true,
    message: 'Đã đổi mật khẩu bảo mật thành công.',
  });
}
