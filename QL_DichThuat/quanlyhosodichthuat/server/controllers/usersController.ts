import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import { toPublicUser } from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errors.ts';
import type { UserRole } from '../models/types.ts';

const updateRoleSchema = z.object({
  role: z.enum(['customer', 'translator', 'reviewer', 'admin']),
});

export function listAdminUsers(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const roleFilter = String(req.query.role ?? '').trim().toLowerCase();
  const envFilter = String(req.query.environment ?? '').trim().toLowerCase();

  const summary = {
    total: db.users.length,
    customers: db.users.filter((u) => u.role === 'customer').length,
    translators: db.users.filter((u) => u.role === 'translator').length,
    reviewers: db.users.filter((u) => u.role === 'reviewer').length,
    admins: db.users.filter((u) => u.role === 'admin').length,
    demos: db.users.filter((u) => u.isDemo).length,
  };

  const items = db.users
    .filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (envFilter && (u.environment ?? '') !== envFilter) return false;
      if (search) {
        const hay = [
          u.username ?? '',
          u.fullName,
          u.email,
          u.phone ?? '',
          u.organization ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((u) => {
      const dossierCount = db.dossiers.filter((d) => d.ownerId === u.id).length;
      const requestCount = db.clientRequests.filter(
        (r) =>
          r.ownerUserId === u.id ||
          r.customerEmail.toLowerCase() === u.email.toLowerCase(),
      ).length;
      return {
        ...toPublicUser(u),
        dossierCount,
        requestCount,
      };
    });

  res.status(200).json({
    success: true,
    data: {
      summary,
      items,
    },
  });
}

export function updateAdminUserRole(req: AuthenticatedRequest, res: Response): void {
  const targetId = String(req.params.id ?? '').trim();
  const input = updateRoleSchema.parse(req.body);
  const db = getDb();

  if (targetId === req.user!.id && input.role !== 'admin') {
    throw new AppError(
      400,
      'CANNOT_DEMOTE_SELF',
      'Không thể tự hạ quyền tài khoản Quản trị đang đăng nhập.',
    );
  }

  const target = db.users.find((u) => u.id === targetId);
  if (!target) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }

  target.role = input.role as UserRole;
  target.updatedAt = new Date().toISOString();
  saveDb();

  res.status(200).json({
    success: true,
    message: 'Đã cập nhật vai trò tài khoản.',
    data: toPublicUser(target),
  });
}

export function deleteAdminUser(req: AuthenticatedRequest, res: Response): void {
  const targetId = String(req.params.id ?? '').trim();
  const db = getDb();

  if (targetId === req.user!.id) {
    throw new AppError(
      400,
      'CANNOT_DELETE_SELF',
      'Không thể tự xóa tài khoản Quản trị đang đăng nhập.',
    );
  }

  const idx = db.users.findIndex((u) => u.id === targetId);
  if (idx === -1) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản.');
  }

  const target = db.users[idx];
  if (target.role === 'admin') {
    throw new AppError(
      403,
      'CANNOT_DELETE_ADMIN',
      'Không thể xóa tài khoản Quản trị từ giao diện này.',
    );
  }

  db.users.splice(idx, 1);
  // Clean up demo workspace data when removing a demo user
  if (target.isDemo) {
    db.dossiers = db.dossiers.filter((d) => d.ownerId !== target.id);
    db.languages = db.languages.filter((l) => l.ownerId !== target.id);
    db.constraints = db.constraints.filter((c) => c.ownerId !== target.id);
    db.versions = db.versions.filter((v) => v.ownerId !== target.id);
    db.analyses = db.analyses.filter((a) => a.ownerId !== target.id);
  }
  saveDb();

  res.status(200).json({
    success: true,
    message: `Đã xóa tài khoản ${target.username || target.email}.`,
  });
}

export function cleanupDemoUsers(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const demoIds = new Set(
    db.users
      .filter((u) => u.isDemo && u.role !== 'admin' && u.id !== req.user!.id)
      .map((u) => u.id),
  );

  if (demoIds.size === 0) {
    res.status(200).json({
      success: true,
      message: 'Không có tài khoản dùng thử nào cần dọn.',
      data: { removedCount: 0 },
    });
    return;
  }

  db.users = db.users.filter((u) => !demoIds.has(u.id));
  db.dossiers = db.dossiers.filter((d) => !demoIds.has(d.ownerId));
  db.languages = db.languages.filter((l) => !demoIds.has(l.ownerId));
  db.constraints = db.constraints.filter((c) => !demoIds.has(c.ownerId));
  db.versions = db.versions.filter((v) => !demoIds.has(v.ownerId));
  db.analyses = db.analyses.filter((a) => !demoIds.has(a.ownerId));
  saveDb();

  res.status(200).json({
    success: true,
    message: `Đã dọn sạch ${demoIds.size} tài khoản dùng thử cùng dữ liệu tạm.`,
    data: { removedCount: demoIds.size },
  });
}
