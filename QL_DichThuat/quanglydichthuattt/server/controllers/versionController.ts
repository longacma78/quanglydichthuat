import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import {
  buildAnalysisRecord,
  computeLineDiff,
  countWords,
  evaluateConstraints,
} from '../models/linguisticEngine.ts';
import type { TranslationVersion } from '../models/types.ts';

const createVersionSchema = z.object({
  translatedText: z.string().trim().min(1, 'Nội dung bản dịch không được để trống.').max(25000),
  changeNote: z.string().trim().min(2, 'Vui lòng ghi chú nội dung thay đổi của phiên bản.').max(400),
  bumpType: z.enum(['minor', 'major']).default('minor'),
  status: z.enum(['draft', 'review', 'approved', 'rejected']).default('draft'),
  setAsActive: z.boolean().default(true),
});

const updateVersionSchema = z.object({
  translatedText: z.string().trim().min(1).max(25000).optional(),
  changeNote: z.string().trim().min(1).max(400).optional(),
  status: z.enum(['draft', 'review', 'approved', 'rejected']).optional(),
});

export function listVersions(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const dossierId = typeof req.query.dossierId === 'string' ? req.query.dossierId : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let items = db.versions.filter((v) => v.ownerId === userId);
  if (dossierId) items = items.filter((v) => v.dossierId === dossierId);
  if (status) items = items.filter((v) => v.status === status);

  const dossierMap = new Map(db.dossiers.filter((d) => d.ownerId === userId).map((d) => [d.id, d]));

  if (search) {
    items = items.filter((v) => {
      const dossier = dossierMap.get(v.dossierId);
      return (
        v.versionNumber.toLowerCase().includes(search) ||
        v.translatedText.toLowerCase().includes(search) ||
        v.changeNote.toLowerCase().includes(search) ||
        dossier?.title.toLowerCase().includes(search) ||
        dossier?.code.toLowerCase().includes(search)
      );
    });
  }

  const data = items
    .map((v) => {
      const dossier = dossierMap.get(v.dossierId);
      return {
        ...v,
        dossierCode: dossier?.code ?? '',
        dossierTitle: dossier?.title ?? 'Hồ sơ đã xóa',
        isActiveVersion: dossier?.activeVersionId === v.id,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.status(200).json({
    success: true,
    data,
    total: data.length,
  });
}

export function getVersion(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const version = db.versions.find((v) => v.id === id);
  if (!version) {
    throw new AppError(404, 'VERSION_NOT_FOUND', 'Không tìm thấy phiên bản dịch.');
  }
  if (version.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập phiên bản dịch của tài khoản khác.');
  }
  const dossier = db.dossiers.find((d) => d.id === version.dossierId) ?? null;
  res.status(200).json({
    success: true,
    data: {
      ...version,
      dossierCode: dossier?.code ?? null,
      dossierTitle: dossier?.title ?? null,
      isActiveVersion: dossier?.activeVersionId === version.id,
    },
  });
}

export function createVersion(req: AuthenticatedRequest, res: Response): void {
  const dossierId = ensureStringParam(req.params.id, 'id');
  const input = createVersionSchema.parse(req.body);
  const db = getDb();
  const dossier = db.dossiers.find((d) => d.id === dossierId);
  if (!dossier) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ dịch thuật.');
  }
  if (dossier.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thêm phiên bản cho hồ sơ của tài khoản khác.');
  }

  const existingVersions = db.versions.filter((v) => v.dossierId === dossier.id);
  let major = 1;
  let minor = 0;
  if (existingVersions.length > 0) {
    const latest = existingVersions.sort((a, b) =>
      b.major !== a.major ? b.major - a.major : b.minor - a.minor,
    )[0];
    if (input.bumpType === 'major') {
      major = latest.major + 1;
      minor = 0;
    } else {
      major = latest.major;
      minor = latest.minor + 1;
    }
  }

  const applicable = db.constraints.filter(
    (c) => c.ownerId === dossier.ownerId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
  );
  const violations = evaluateConstraints(dossier.sourceText, input.translatedText, applicable);
  const now = new Date().toISOString();

  const version: TranslationVersion = {
    id: crypto.randomUUID(),
    ownerId: dossier.ownerId,
    dossierId: dossier.id,
    versionNumber: `v${major}.${minor}`,
    major,
    minor,
    translatedText: input.translatedText,
    changeNote: input.changeNote,
    status: input.status,
    authorName: req.user!.fullName,
    wordCount: countWords(input.translatedText),
    charCount: input.translatedText.length,
    compliancePassed: violations.every((v) => v.passed || v.severity === 'info'),
    violationCount: violations.filter((v) => !v.passed && v.severity !== 'info').length,
    violations,
    createdAt: now,
    updatedAt: now,
  };

  db.versions.push(version);
  if (input.setAsActive) {
    dossier.activeVersionId = version.id;
    if (input.status === 'approved') {
      dossier.status = 'approved';
    } else if (input.status === 'review' && dossier.status !== 'approved') {
      dossier.status = 'review';
    } else if (dossier.status === 'pending' || dossier.status === 'draft') {
      dossier.status = 'in_progress';
    }
    dossier.updatedAt = now;
    const analysis = buildAnalysisRecord(dossier, version.translatedText, version.id, applicable);
    db.analyses.push(analysis);
  }

  saveDb();
  res.status(201).json({
    success: true,
    message: `Đã lưu phiên bản ${version.versionNumber}.`,
    data: version,
  });
}

export function updateVersion(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const input = updateVersionSchema.parse(req.body);
  const db = getDb();
  const version = db.versions.find((v) => v.id === id);
  if (!version) {
    throw new AppError(404, 'VERSION_NOT_FOUND', 'Không tìm thấy phiên bản dịch.');
  }
  if (version.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền chỉnh sửa phiên bản dịch của tài khoản khác.');
  }

  const dossier = db.dossiers.find((d) => d.id === version.dossierId);
  if (input.translatedText !== undefined) {
    version.translatedText = input.translatedText;
    version.wordCount = countWords(input.translatedText);
    version.charCount = input.translatedText.length;
    if (dossier) {
      const applicable = db.constraints.filter(
        (c) => c.ownerId === dossier.ownerId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
      );
      const violations = evaluateConstraints(dossier.sourceText, version.translatedText, applicable);
      version.violations = violations;
      version.compliancePassed = violations.every((v) => v.passed || v.severity === 'info');
      version.violationCount = violations.filter((v) => !v.passed && v.severity !== 'info').length;
    }
  }
  if (input.changeNote !== undefined) version.changeNote = input.changeNote;
  if (input.status !== undefined) {
    version.status = input.status;
    if (dossier && input.status === 'approved') {
      dossier.activeVersionId = version.id;
      dossier.status = 'approved';
      dossier.updatedAt = new Date().toISOString();
    }
  }
  version.updatedAt = new Date().toISOString();
  saveDb();

  res.status(200).json({
    success: true,
    message: `Đã cập nhật phiên bản ${version.versionNumber}.`,
    data: version,
  });
}

export function deleteVersion(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const index = db.versions.findIndex((v) => v.id === id);
  if (index === -1) {
    throw new AppError(404, 'VERSION_NOT_FOUND', 'Không tìm thấy phiên bản dịch.');
  }
  const version = db.versions[index];
  if (version.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xóa phiên bản dịch của tài khoản khác.');
  }

  db.versions.splice(index, 1);
  const dossier = db.dossiers.find((d) => d.id === version.dossierId);
  if (dossier && dossier.activeVersionId === version.id) {
    const fallback = db.versions
      .filter((v) => v.dossierId === dossier.id)
      .sort((a, b) => (b.major !== a.major ? b.major - a.major : b.minor - a.minor))[0];
    dossier.activeVersionId = fallback?.id ?? null;
    dossier.updatedAt = new Date().toISOString();
  }
  saveDb();

  res.status(200).json({
    success: true,
    message: `Đã xóa phiên bản ${version.versionNumber}.`,
  });
}

export function restoreVersion(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const version = db.versions.find((v) => v.id === id);
  if (!version) {
    throw new AppError(404, 'VERSION_NOT_FOUND', 'Không tìm thấy phiên bản dịch.');
  }
  if (version.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thao tác trên hồ sơ của tài khoản khác.');
  }
  const dossier = db.dossiers.find((d) => d.id === version.dossierId);
  if (!dossier) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ chứa phiên bản này.');
  }

  dossier.activeVersionId = version.id;
  dossier.updatedAt = new Date().toISOString();
  const applicable = db.constraints.filter(
    (c) => c.ownerId === dossier.ownerId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
  );
  const analysis = buildAnalysisRecord(dossier, version.translatedText, version.id, applicable);
  db.analyses.push(analysis);
  saveDb();

  res.status(200).json({
    success: true,
    message: `Đã đặt ${version.versionNumber} làm phiên bản dịch chính thức.`,
    data: { dossierId: dossier.id, activeVersionId: version.id, versionNumber: version.versionNumber },
  });
}

export function compareVersions(req: AuthenticatedRequest, res: Response): void {
  const baseId = typeof req.query.baseId === 'string' ? req.query.baseId : '';
  const targetId = typeof req.query.targetId === 'string' ? req.query.targetId : '';
  if (!baseId || !targetId) {
    throw new AppError(400, 'MISSING_VERSION_IDS', 'Vui lòng chọn cả hai phiên bản để so sánh.');
  }

  const db = getDb();
  const base = db.versions.find((v) => v.id === baseId);
  const target = db.versions.find((v) => v.id === targetId);
  if (!base || !target) {
    throw new AppError(404, 'VERSION_NOT_FOUND', 'Không tìm thấy phiên bản cần so sánh.');
  }
  if (
    (base.ownerId !== req.user!.id || target.ownerId !== req.user!.id) &&
    req.user!.role !== 'admin'
  ) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền so sánh phiên bản của tài khoản khác.');
  }

  const diff = computeLineDiff(base.translatedText, target.translatedText);
  const addedLines = diff.filter((d) => d.type === 'added').length;
  const removedLines = diff.filter((d) => d.type === 'removed').length;

  res.status(200).json({
    success: true,
    data: {
      base: {
        id: base.id,
        versionNumber: base.versionNumber,
        wordCount: base.wordCount,
        charCount: base.charCount,
        violationCount: base.violationCount,
      },
      target: {
        id: target.id,
        versionNumber: target.versionNumber,
        wordCount: target.wordCount,
        charCount: target.charCount,
        violationCount: target.violationCount,
      },
      summary: {
        addedLines,
        removedLines,
        wordDelta: target.wordCount - base.wordCount,
        charDelta: target.charCount - base.charCount,
      },
      diff,
    },
  });
}
