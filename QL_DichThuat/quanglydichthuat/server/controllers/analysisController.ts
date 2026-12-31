import type { Response } from 'express';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import { buildAnalysisRecord } from '../models/linguisticEngine.ts';

export function getDossierAnalysis(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const dossier = db.dossiers.find((d) => d.id === id);
  if (!dossier) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ dịch thuật.');
  }
  if (dossier.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xem phân tích hồ sơ của tài khoản khác.');
  }

  const history = db.analyses
    .filter((a) => a.dossierId === dossier.id && a.ownerId === dossier.ownerId)
    .sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt));

  res.status(200).json({
    success: true,
    data: {
      latest: history[0] ?? null,
      history: history.slice(0, 10),
    },
  });
}

export function runDossierAnalysis(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const requestedVersionId =
    typeof req.body?.versionId === 'string' && req.body.versionId.trim()
      ? req.body.versionId.trim()
      : null;

  const db = getDb();
  const dossier = db.dossiers.find((d) => d.id === id);
  if (!dossier) {
    throw new AppError(404, 'DOSSIER_NOT_FOUND', 'Không tìm thấy hồ sơ dịch thuật.');
  }
  if (dossier.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền phân tích hồ sơ của tài khoản khác.');
  }

  const targetVersionId = requestedVersionId ?? dossier.activeVersionId;
  const version = targetVersionId
    ? db.versions.find((v) => v.id === targetVersionId && v.dossierId === dossier.id)
    : undefined;

  const applicable = db.constraints.filter(
    (c) => c.ownerId === dossier.ownerId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
  );
  const record = buildAnalysisRecord(
    dossier,
    version?.translatedText ?? '',
    version?.id ?? null,
    applicable,
  );
  db.analyses.push(record);
  saveDb();

  res.status(201).json({
    success: true,
    message: 'Đã hoàn tất phân tích văn bản và kiểm định hạn chế.',
    data: record,
  });
}

export function listAllAnalyses(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const dossiers = db.dossiers.filter((d) => d.ownerId === userId);

  const summaries = dossiers.map((d) => {
    const latest = db.analyses
      .filter((a) => a.dossierId === d.id && a.ownerId === userId)
      .sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))[0] ?? null;
    const sourceLang = db.languages.find((l) => l.id === d.sourceLangId);
    const targetLang = db.languages.find((l) => l.id === d.targetLangId);
    return {
      dossierId: d.id,
      dossierCode: d.code,
      dossierTitle: d.title,
      domain: d.domain,
      status: d.status,
      pairLabel: `${sourceLang?.code.toUpperCase() ?? '?'} → ${targetLang?.code.toUpperCase() ?? '?'}`,
      latest,
    };
  });

  res.status(200).json({
    success: true,
    data: summaries,
  });
}
