import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import { buildAnalysisRecord, countWords, evaluateConstraints } from '../models/linguisticEngine.ts';
import type { Dossier, TranslationVersion } from '../models/types.ts';
import { recordAuditLog } from '../utils/audit.ts';

const createDossierSchema = z.object({
  title: z.string().trim().min(3, 'Tiêu đề hồ sơ phải có ít nhất 3 ký tự.').max(140),
  domain: z.enum(['legal', 'technical', 'medical', 'ui_ux', 'academic', 'marketing', 'business']),
  sourceLangId: z.string().trim().min(1, 'Vui lòng chọn ngôn ngữ nguồn.'),
  targetLangId: z.string().trim().min(1, 'Vui lòng chọn ngôn ngữ đích.'),
  sourceText: z.string().trim().min(5, 'Văn bản cần dịch phải có ít nhất 5 ký tự.').max(20000),
  targetSummary: z.string().trim().max(400).optional(),
  notes: z.string().trim().max(1000).optional(),
  status: z.enum(['draft', 'pending', 'in_progress', 'review', 'approved', 'archived']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  deadline: z.string().trim().min(8, 'Vui lòng chọn hạn hoàn thành hợp lệ.'),
  clientName: z.string().trim().max(120).optional(),
  tags: z.array(z.string().trim().max(32)).max(8).optional(),
  initialTranslation: z.string().max(20000).optional(),
});

const updateDossierSchema = createDossierSchema.partial().omit({ initialTranslation: true });

function generateDossierCode(existingCodes: Set<string>): string {
  const year = new Date().getFullYear();
  let seq = existingCodes.size + 1;
  while (existingCodes.has(`HS-${year}-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `HS-${year}-${String(seq).padStart(3, '0')}`;
}

export function listDossiers(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const priority = typeof req.query.priority === 'string' ? req.query.priority : '';
  const domain = typeof req.query.domain === 'string' ? req.query.domain : '';
  const sourceLangId = typeof req.query.sourceLangId === 'string' ? req.query.sourceLangId : '';
  const targetLangId = typeof req.query.targetLangId === 'string' ? req.query.targetLangId : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'updated_desc';
  const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit ?? '20'), 10) || 20));

  let items = db.dossiers.filter((d) => d.ownerId === userId);
  if (search) {
    items = items.filter(
      (d) =>
        d.title.toLowerCase().includes(search) ||
        d.code.toLowerCase().includes(search) ||
        d.sourceText.toLowerCase().includes(search) ||
        d.clientName.toLowerCase().includes(search) ||
        d.tags.some((t) => t.toLowerCase().includes(search)),
    );
  }
  if (status) items = items.filter((d) => d.status === status);
  if (priority) items = items.filter((d) => d.priority === priority);
  if (domain) items = items.filter((d) => d.domain === domain);
  if (sourceLangId) items = items.filter((d) => d.sourceLangId === sourceLangId);
  if (targetLangId) items = items.filter((d) => d.targetLangId === targetLangId);

  const priorityRank: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };
  items.sort((a, b) => {
    switch (sort) {
      case 'deadline_asc':
        return a.deadline.localeCompare(b.deadline);
      case 'priority_desc':
        return (priorityRank[b.priority] ?? 0) - (priorityRank[a.priority] ?? 0);
      case 'title_asc':
        return a.title.localeCompare(b.title, 'vi');
      case 'updated_desc':
      default:
        return b.updatedAt.localeCompare(a.updatedAt);
    }
  });

  const total = items.length;
  const start = (page - 1) * limit;
  const paged = items.slice(start, start + limit);

  const langMap = new Map(db.languages.filter((l) => l.ownerId === userId).map((l) => [l.id, l]));

  const data = paged.map((d) => {
    const versions = db.versions.filter((v) => v.dossierId === d.id && v.ownerId === userId);
    const activeVersion = versions.find((v) => v.id === d.activeVersionId) ?? null;
    const latestAnalysis = db.analyses
      .filter((a) => a.dossierId === d.id && a.ownerId === userId)
      .sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))[0] ?? null;
    const constraintCount = db.constraints.filter(
      (c) => c.ownerId === userId && c.isActive && (c.dossierId === null || c.dossierId === d.id),
    ).length;

    return {
      ...d,
      sourceLang: langMap.get(d.sourceLangId) ?? null,
      targetLang: langMap.get(d.targetLangId) ?? null,
      wordCount: countWords(d.sourceText),
      versionCount: versions.length,
      activeVersionNumber: activeVersion?.versionNumber ?? null,
      activeVersionStatus: activeVersion?.status ?? null,
      activeTranslatedText: activeVersion?.translatedText ?? '',
      estimatedHours: latestAnalysis?.estimatedHours ?? 0,
      compliancePassed: activeVersion ? activeVersion.compliancePassed : null,
      violationCount: activeVersion?.violationCount ?? 0,
      constraintCount,
      latestAnalysis,
    };
  });

  res.status(200).json({
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export function getDossier(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const dossier = db.dossiers.find((d) => d.id === id);
  if (!dossier) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ dịch thuật.');
  }
  if (dossier.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập hồ sơ của tài khoản khác.');
  }

  const ownerId = dossier.ownerId;
  const sourceLang = db.languages.find((l) => l.id === dossier.sourceLangId) ?? null;
  const targetLang = db.languages.find((l) => l.id === dossier.targetLangId) ?? null;
  const constraints = db.constraints
    .filter((c) => c.ownerId === ownerId && (c.dossierId === null || c.dossierId === dossier.id))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const versions = db.versions
    .filter((v) => v.ownerId === ownerId && v.dossierId === dossier.id)
    .sort((a, b) => (b.major !== a.major ? b.major - a.major : b.minor - a.minor));
  const latestAnalysis = db.analyses
    .filter((a) => a.ownerId === ownerId && a.dossierId === dossier.id)
    .sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))[0] ?? null;

  res.status(200).json({
    success: true,
    data: {
      ...dossier,
      wordCount: countWords(dossier.sourceText),
      sourceLang,
      targetLang,
      constraints,
      versions,
      latestAnalysis,
    },
  });
}

export function createDossier(req: AuthenticatedRequest, res: Response): void {
  const input = createDossierSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;

  const sourceLang = db.languages.find((l) => l.id === input.sourceLangId && l.ownerId === userId);
  const targetLang = db.languages.find((l) => l.id === input.targetLangId && l.ownerId === userId);
  if (!sourceLang || !targetLang) {
    throw new AppError(400, 'INVALID_LANGUAGE', 'Ngôn ngữ nguồn hoặc ngôn ngữ đích không tồn tại.');
  }
  if (sourceLang.id === targetLang.id) {
    throw new AppError(400, 'SAME_LANGUAGE', 'Ngôn ngữ nguồn và ngôn ngữ đích không được trùng nhau.');
  }

  const now = new Date().toISOString();
  const existingCodes = new Set(db.dossiers.filter((d) => d.ownerId === userId).map((d) => d.code));
  const dossier: Dossier = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: generateDossierCode(existingCodes),
    title: input.title,
    domain: input.domain,
    sourceLangId: input.sourceLangId,
    targetLangId: input.targetLangId,
    sourceText: input.sourceText,
    targetSummary: input.targetSummary || '',
    notes: input.notes || '',
    status: input.status || 'pending',
    priority: input.priority || 'medium',
    deadline: input.deadline,
    clientName: input.clientName || 'Nội bộ',
    activeVersionId: null,
    tags: input.tags ?? [],
    createdAt: now,
    updatedAt: now,
  };

  db.dossiers.push(dossier);

  const applicableConstraints = db.constraints.filter(
    (c) => c.ownerId === userId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
  );

  let activeText = '';
  let activeVersionId: string | null = null;
  if (input.initialTranslation && input.initialTranslation.trim()) {
    const violations = evaluateConstraints(
      dossier.sourceText,
      input.initialTranslation.trim(),
      applicableConstraints,
    );
    const version: TranslationVersion = {
      id: crypto.randomUUID(),
      ownerId: userId,
      dossierId: dossier.id,
      versionNumber: 'v1.0',
      major: 1,
      minor: 0,
      translatedText: input.initialTranslation.trim(),
      changeNote: 'Phiên bản dịch khởi tạo cùng hồ sơ.',
      status: 'draft',
      authorName: req.user!.fullName,
      wordCount: countWords(input.initialTranslation.trim()),
      charCount: input.initialTranslation.trim().length,
      compliancePassed: violations.every((v) => v.passed || v.severity === 'info'),
      violationCount: violations.filter((v) => !v.passed && v.severity !== 'info').length,
      violations,
      createdAt: now,
      updatedAt: now,
    };
    db.versions.push(version);
    dossier.activeVersionId = version.id;
    activeText = version.translatedText;
    activeVersionId = version.id;
  }

  const analysis = buildAnalysisRecord(dossier, activeText, activeVersionId, applicableConstraints);
  db.analyses.push(analysis);

  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'dossier',
    entityId: dossier.id,
    summary: `Tạo hồ sơ ${dossier.code} — ${dossier.title}`,
  });
  res.status(201).json({
    success: true,
    message: 'Đã tạo hồ sơ dịch thuật và chạy phân tích ban đầu.',
    data: {
      ...dossier,
      sourceLang,
      targetLang,
      latestAnalysis: analysis,
    },
  });
}

export function updateDossier(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const input = updateDossierSchema.parse(req.body);
  const db = getDb();
  const dossier = db.dossiers.find((d) => d.id === id);
  if (!dossier) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ dịch thuật.');
  }
  if (dossier.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền chỉnh sửa hồ sơ của tài khoản khác.');
  }

  const nextSourceLang = input.sourceLangId ?? dossier.sourceLangId;
  const nextTargetLang = input.targetLangId ?? dossier.targetLangId;
  if (nextSourceLang === nextTargetLang) {
    throw new AppError(400, 'SAME_LANGUAGE', 'Ngôn ngữ nguồn và ngôn ngữ đích không được trùng nhau.');
  }
  if (input.sourceLangId) {
    const exists = db.languages.some((l) => l.id === input.sourceLangId && l.ownerId === dossier.ownerId);
    if (!exists) throw new AppError(400, 'INVALID_LANGUAGE', 'Ngôn ngữ nguồn không hợp lệ.');
    dossier.sourceLangId = input.sourceLangId;
  }
  if (input.targetLangId) {
    const exists = db.languages.some((l) => l.id === input.targetLangId && l.ownerId === dossier.ownerId);
    if (!exists) throw new AppError(400, 'INVALID_LANGUAGE', 'Ngôn ngữ đích không hợp lệ.');
    dossier.targetLangId = input.targetLangId;
  }

  if (input.title !== undefined) dossier.title = input.title;
  if (input.domain !== undefined) dossier.domain = input.domain;
  if (input.sourceText !== undefined) dossier.sourceText = input.sourceText;
  if (input.targetSummary !== undefined) dossier.targetSummary = input.targetSummary;
  if (input.notes !== undefined) dossier.notes = input.notes;
  const prevStatus = dossier.status;
  if (input.status !== undefined) dossier.status = input.status;
  if (input.priority !== undefined) dossier.priority = input.priority;
  if (input.deadline !== undefined) dossier.deadline = input.deadline;
  if (input.clientName !== undefined) dossier.clientName = input.clientName;
  if (input.tags !== undefined) dossier.tags = input.tags;
  dossier.updatedAt = new Date().toISOString();
  if (input.status !== undefined && input.status !== prevStatus) {
    recordAuditLog({
      ownerId: dossier.ownerId,
      actor: req.user!,
      action: 'status_change',
      entityType: 'dossier',
      entityId: dossier.id,
      summary: `Đổi trạng thái hồ sơ ${dossier.code}: ${prevStatus} → ${input.status}`,
    });
  } else {
    recordAuditLog({
      ownerId: dossier.ownerId,
      actor: req.user!,
      action: 'update',
      entityType: 'dossier',
      entityId: dossier.id,
      summary: `Cập nhật hồ sơ ${dossier.code} — ${dossier.title}`,
    });
  }

  // Re-evaluate active version and analysis if sourceText changed
  if (input.sourceText !== undefined) {
    const applicable = db.constraints.filter(
      (c) => c.ownerId === dossier.ownerId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
    );
    const activeVersion = db.versions.find((v) => v.id === dossier.activeVersionId);
    if (activeVersion) {
      const violations = evaluateConstraints(dossier.sourceText, activeVersion.translatedText, applicable);
      activeVersion.violations = violations;
      activeVersion.compliancePassed = violations.every((v) => v.passed || v.severity === 'info');
      activeVersion.violationCount = violations.filter((v) => !v.passed && v.severity !== 'info').length;
    }
    const analysis = buildAnalysisRecord(
      dossier,
      activeVersion?.translatedText ?? '',
      activeVersion?.id ?? null,
      applicable,
    );
    db.analyses.push(analysis);
  }

  saveDb();
  res.status(200).json({
    success: true,
    message: 'Đã cập nhật hồ sơ dịch thuật.',
    data: dossier,
  });
}

export function deleteDossier(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const index = db.dossiers.findIndex((d) => d.id === id);
  if (index === -1) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ dịch thuật.');
  }
  const dossier = db.dossiers[index];
  if (dossier.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xóa hồ sơ của tài khoản khác.');
  }

  db.dossiers.splice(index, 1);
  db.versions = db.versions.filter((v) => v.dossierId !== id);
  db.constraints = db.constraints.filter((c) => c.dossierId !== id);
  db.analyses = db.analyses.filter((a) => a.dossierId !== id);
  saveDb();

  res.status(200).json({
    success: true,
    message: 'Đã xóa hồ sơ cùng toàn bộ phiên bản dịch và phân tích liên quan.',
  });
}

export function duplicateDossier(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const original = db.dossiers.find((d) => d.id === id);
  if (!original) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ dịch thuật.');
  }
  if (original.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền nhân bản hồ sơ của tài khoản khác.');
  }

  const now = new Date().toISOString();
  const existingCodes = new Set(db.dossiers.filter((d) => d.ownerId === req.user!.id).map((d) => d.code));
  const clone: Dossier = {
    ...original,
    id: crypto.randomUUID(),
    code: generateDossierCode(existingCodes),
    title: `${original.title} (Bản sao)`,
    status: 'draft',
    activeVersionId: null,
    createdAt: now,
    updatedAt: now,
    tags: [...original.tags],
  };
  db.dossiers.push(clone);

  const applicable = db.constraints.filter(
    (c) => c.ownerId === req.user!.id && c.isActive && (c.dossierId === null || c.dossierId === clone.id),
  );
  const analysis = buildAnalysisRecord(clone, '', null, applicable);
  db.analyses.push(analysis);
  saveDb();

  res.status(201).json({
    success: true,
    message: `Đã nhân bản thành hồ sơ ${clone.code}.`,
    data: clone,
  });
}

const bulkStatusSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1, 'Vui lòng chọn ít nhất một hồ sơ.').max(50),
  status: z.enum(['draft', 'pending', 'in_progress', 'review', 'approved', 'archived']),
});

export function bulkUpdateStatus(req: AuthenticatedRequest, res: Response): void {
  const input = bulkStatusSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  let updatedCount = 0;

  for (const id of input.ids) {
    const dossier = db.dossiers.find((d) => d.id === id);
    if (!dossier) continue;
    if (dossier.ownerId !== userId && req.user!.role !== 'admin') continue;
    dossier.status = input.status;
    dossier.updatedAt = now;
    updatedCount += 1;
  }

  saveDb();
  res.status(200).json({
    success: true,
    message: `Đã cập nhật trạng thái cho ${updatedCount} hồ sơ.`,
    data: { updatedCount },
  });
}
