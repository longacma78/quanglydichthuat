import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import type { HandoverRecord } from '../models/types.ts';
import { nextSequentialCode, pushNotification, recordAuditLog } from '../utils/audit.ts';

const handoverSchema = z.object({
  dossierId: z.string().trim().min(1, 'Vui lòng chọn hồ sơ bàn giao.'),
  receiverName: z.string().trim().min(2, 'Vui lòng nhập người nhận.').max(120),
  receiverContact: z.string().trim().max(120).optional().default(''),
  delivererName: z.string().trim().max(120).optional().default(''),
  handoverDate: z.string().trim().min(8).max(30),
  method: z.enum(['email', 'in_person', 'courier', 'portal']).default('email'),
  documentsSummary: z.string().trim().min(2, 'Vui lòng liệt kê tài liệu bàn giao.').max(800),
  conditionNote: z.string().trim().max(400).optional().default('Đầy đủ, đúng định dạng'),
  status: z.enum(['pending', 'delivered', 'confirmed']).optional().default('delivered'),
});

export function listHandovers(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  let items = db.handovers.filter((h) => h.ownerId === userId);
  if (status) items = items.filter((h) => h.status === status);
  items.sort((a, b) => b.handoverDate.localeCompare(a.handoverDate) || b.createdAt.localeCompare(a.createdAt));
  res.status(200).json({ success: true, data: items });
}

export function createHandover(req: AuthenticatedRequest, res: Response): void {
  const input = handoverSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const dossier = db.dossiers.find((d) => d.id === input.dossierId && d.ownerId === userId);
  if (!dossier) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ để bàn giao.');
  }

  const now = new Date().toISOString();
  const existingCodes = db.handovers.filter((h) => h.ownerId === userId).map((h) => h.code);
  const record: HandoverRecord = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: nextSequentialCode(existingCodes, 'PBG'),
    dossierId: dossier.id,
    dossierCode: dossier.code,
    dossierTitle: dossier.title,
    receiverName: input.receiverName,
    receiverContact: input.receiverContact,
    delivererName: input.delivererName || req.user!.fullName,
    handoverDate: input.handoverDate,
    method: input.method,
    documentsSummary: input.documentsSummary,
    conditionNote: input.conditionNote,
    status: input.status,
    confirmedAt: input.status === 'confirmed' ? now : null,
    createdAt: now,
    updatedAt: now,
  };

  db.handovers.unshift(record);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'handover',
    entityId: record.id,
    summary: `Lập phiếu bàn giao ${record.code} cho hồ sơ ${dossier.code}`,
  });
  pushNotification({
    ownerId: userId,
    type: 'handover',
    title: `Phiếu bàn giao ${record.code}`,
    message: `Hồ sơ ${dossier.code} bàn giao cho ${record.receiverName}.`,
    linkRoute: 'handovers',
  });

  res.status(201).json({ success: true, message: 'Đã lập phiếu bàn giao.', data: record });
}

export function updateHandoverStatus(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã phiếu bàn giao');
  const input = z.object({ status: z.enum(['pending', 'delivered', 'confirmed']) }).parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const record = db.handovers.find((h) => h.id === id && h.ownerId === userId);
  if (!record) {
    throw new AppError(404, 'HANDOVER_NOT_FOUND', 'Không tìm thấy phiếu bàn giao.');
  }
  record.status = input.status;
  record.confirmedAt = input.status === 'confirmed' ? new Date().toISOString() : record.confirmedAt;
  record.updatedAt = new Date().toISOString();
  saveDb();

  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'update',
    entityType: 'handover',
    entityId: record.id,
    summary: `Cập nhật trạng thái bàn giao ${record.code} → ${input.status}`,
  });
  res.status(200).json({ success: true, message: 'Đã cập nhật trạng thái bàn giao.', data: record });
}

export function deleteHandover(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã phiếu bàn giao');
  const db = getDb();
  const userId = req.user!.id;
  const idx = db.handovers.findIndex((h) => h.id === id && h.ownerId === userId);
  if (idx === -1) {
    throw new AppError(404, 'HANDOVER_NOT_FOUND', 'Không tìm thấy phiếu bàn giao.');
  }
  const removed = db.handovers[idx];
  db.handovers.splice(idx, 1);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'delete',
    entityType: 'handover',
    entityId: removed.id,
    summary: `Xóa phiếu bàn giao ${removed.code}`,
  });
  res.status(200).json({ success: true, message: 'Đã xóa phiếu bàn giao.', data: null });
}
