import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import { evaluateConstraints } from '../models/linguisticEngine.ts';
import type { Constraint } from '../models/types.ts';

const createConstraintSchema = z.object({
  dossierId: z.string().trim().nullable().optional(),
  title: z.string().trim().min(3, 'Tiêu đề quy tắc phải có ít nhất 3 ký tự.').max(120),
  type: z.enum([
    'max_chars',
    'max_line_length',
    'forbidden_term',
    'required_term',
    'tone',
    'preserve_placeholders',
    'custom',
  ]),
  severity: z.enum(['info', 'warning', 'error']).default('warning'),
  value: z.string().trim().max(500).default(''),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean().default(true),
});

const updateConstraintSchema = createConstraintSchema.partial();

const testConstraintSchema = z.object({
  dossierId: z.string().trim().optional(),
  sourceText: z.string().max(20000).default(''),
  translatedText: z.string().max(20000).default(''),
});

function reevaluateAffectedVersions(ownerId: string, dossierId: string | null): void {
  const db = getDb();
  const targetDossiers = dossierId
    ? db.dossiers.filter((d) => d.ownerId === ownerId && d.id === dossierId)
    : db.dossiers.filter((d) => d.ownerId === ownerId);

  for (const dossier of targetDossiers) {
    const applicable = db.constraints.filter(
      (c) => c.ownerId === ownerId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
    );
    const versions = db.versions.filter((v) => v.ownerId === ownerId && v.dossierId === dossier.id);
    for (const v of versions) {
      const violations = evaluateConstraints(dossier.sourceText, v.translatedText, applicable);
      v.violations = violations;
      v.compliancePassed = violations.every((item) => item.passed || item.severity === 'info');
      v.violationCount = violations.filter((item) => !item.passed && item.severity !== 'info').length;
    }
  }
}

export function listConstraints(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const type = typeof req.query.type === 'string' ? req.query.type : '';
  const severity = typeof req.query.severity === 'string' ? req.query.severity : '';
  const scope = typeof req.query.scope === 'string' ? req.query.scope : '';
  const dossierId = typeof req.query.dossierId === 'string' ? req.query.dossierId : '';

  let items = db.constraints.filter((c) => c.ownerId === userId);
  if (search) {
    items = items.filter(
      (c) =>
        c.title.toLowerCase().includes(search) ||
        c.value.toLowerCase().includes(search) ||
        c.description.toLowerCase().includes(search),
    );
  }
  if (type) items = items.filter((c) => c.type === type);
  if (severity) items = items.filter((c) => c.severity === severity);
  if (scope === 'global') items = items.filter((c) => c.dossierId === null);
  if (scope === 'dossier') items = items.filter((c) => c.dossierId !== null);
  if (dossierId) items = items.filter((c) => c.dossierId === dossierId || c.dossierId === null);

  const dossierMap = new Map(db.dossiers.filter((d) => d.ownerId === userId).map((d) => [d.id, d]));

  const data = items
    .map((c) => ({
      ...c,
      dossierCode: c.dossierId ? dossierMap.get(c.dossierId)?.code ?? null : null,
      dossierTitle: c.dossierId ? dossierMap.get(c.dossierId)?.title ?? null : null,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  res.status(200).json({
    success: true,
    data,
    total: data.length,
  });
}

export function getConstraint(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const constraint = db.constraints.find((c) => c.id === id);
  if (!constraint) {
    throw new AppError(404, 'CONSTRAINT_NOT_FOUND', 'Không tìm thấy quy tắc hạn chế.');
  }
  if (constraint.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập quy tắc của tài khoản khác.');
  }
  res.status(200).json({ success: true, data: constraint });
}

export function createConstraint(req: AuthenticatedRequest, res: Response): void {
  const input = createConstraintSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;

  let normalizedDossierId: string | null = input.dossierId && input.dossierId.trim() ? input.dossierId.trim() : null;
  if (normalizedDossierId) {
    const exists = db.dossiers.some((d) => d.id === normalizedDossierId && d.ownerId === userId);
    if (!exists) {
      throw new AppError(400, 'INVALID_DOSSIER', 'Hồ sơ áp dụng không tồn tại.');
    }
  }

  const now = new Date().toISOString();
  const constraint: Constraint = {
    id: crypto.randomUUID(),
    ownerId: userId,
    dossierId: normalizedDossierId,
    title: input.title,
    type: input.type,
    severity: input.severity,
    value: input.value,
    description: input.description || '',
    isActive: input.isActive,
    createdAt: now,
    updatedAt: now,
  };

  db.constraints.push(constraint);
  reevaluateAffectedVersions(userId, normalizedDossierId);
  saveDb();

  res.status(201).json({
    success: true,
    message: 'Đã tạo quy tắc hạn chế và cập nhật kiểm tra cho các bản dịch liên quan.',
    data: constraint,
  });
}

export function updateConstraint(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const input = updateConstraintSchema.parse(req.body);
  const db = getDb();
  const constraint = db.constraints.find((c) => c.id === id);
  if (!constraint) {
    throw new AppError(404, 'CONSTRAINT_NOT_FOUND', 'Không tìm thấy quy tắc hạn chế.');
  }
  if (constraint.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền chỉnh sửa quy tắc của tài khoản khác.');
  }

  if (input.dossierId !== undefined) {
    const nextId = input.dossierId && input.dossierId.trim() ? input.dossierId.trim() : null;
    if (nextId) {
      const exists = db.dossiers.some((d) => d.id === nextId && d.ownerId === constraint.ownerId);
      if (!exists) throw new AppError(400, 'INVALID_DOSSIER', 'Hồ sơ áp dụng không tồn tại.');
    }
    constraint.dossierId = nextId;
  }
  if (input.title !== undefined) constraint.title = input.title;
  if (input.type !== undefined) constraint.type = input.type;
  if (input.severity !== undefined) constraint.severity = input.severity;
  if (input.value !== undefined) constraint.value = input.value;
  if (input.description !== undefined) constraint.description = input.description;
  if (input.isActive !== undefined) constraint.isActive = input.isActive;
  constraint.updatedAt = new Date().toISOString();

  reevaluateAffectedVersions(constraint.ownerId, null);
  saveDb();

  res.status(200).json({
    success: true,
    message: 'Đã cập nhật quy tắc hạn chế.',
    data: constraint,
  });
}

export function deleteConstraint(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const index = db.constraints.findIndex((c) => c.id === id);
  if (index === -1) {
    throw new AppError(404, 'CONSTRAINT_NOT_FOUND', 'Không tìm thấy quy tắc hạn chế.');
  }
  const constraint = db.constraints[index];
  if (constraint.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xóa quy tắc của tài khoản khác.');
  }

  db.constraints.splice(index, 1);
  reevaluateAffectedVersions(constraint.ownerId, constraint.dossierId);
  saveDb();

  res.status(200).json({
    success: true,
    message: 'Đã xóa quy tắc hạn chế.',
  });
}

export function testConstraints(req: AuthenticatedRequest, res: Response): void {
  const input = testConstraintSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;

  let sourceText = input.sourceText;
  let applicable = db.constraints.filter((c) => c.ownerId === userId && c.isActive && c.dossierId === null);

  if (input.dossierId) {
    const dossier = db.dossiers.find((d) => d.id === input.dossierId && d.ownerId === userId);
    if (!dossier) {
      throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ để kiểm tra.');
    }
    if (!sourceText) sourceText = dossier.sourceText;
    applicable = db.constraints.filter(
      (c) => c.ownerId === userId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
    );
  }

  const results = evaluateConstraints(sourceText, input.translatedText, applicable);
  const passedCount = results.filter((r) => r.passed).length;

  res.status(200).json({
    success: true,
    data: {
      passedCount,
      totalCount: results.length,
      allPassed: results.every((r) => r.passed || r.severity === 'info'),
      results,
    },
  });
}
