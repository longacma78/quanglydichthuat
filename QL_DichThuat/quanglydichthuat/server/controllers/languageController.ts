import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import type { Language } from '../models/types.ts';

const createLanguageSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Mã ngôn ngữ phải từ 2 ký tự (ví dụ: vi, en, ja).')
    .max(12)
    .regex(/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/, 'Mã ngôn ngữ không đúng chuẩn BCP-47.'),
  name: z.string().trim().min(2, 'Tên ngôn ngữ không được để trống.').max(60),
  nativeName: z.string().trim().min(1, 'Tên bản ngữ không được để trống.').max(60),
  direction: z.enum(['ltr', 'rtl']).default('ltr'),
  defaultFormality: z.enum(['formal', 'neutral', 'informal']).default('neutral'),
  scriptNote: z.string().trim().max(300).optional(),
});

const updateLanguageSchema = createLanguageSchema.partial();

export function listLanguages(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const direction = typeof req.query.direction === 'string' ? req.query.direction : '';
  const formality = typeof req.query.formality === 'string' ? req.query.formality : '';

  let items = db.languages.filter((l) => l.ownerId === userId);
  if (search) {
    items = items.filter(
      (l) =>
        l.name.toLowerCase().includes(search) ||
        l.nativeName.toLowerCase().includes(search) ||
        l.code.toLowerCase().includes(search),
    );
  }
  if (direction === 'ltr' || direction === 'rtl') {
    items = items.filter((l) => l.direction === direction);
  }
  if (formality === 'formal' || formality === 'neutral' || formality === 'informal') {
    items = items.filter((l) => l.defaultFormality === formality);
  }

  const enriched = items
    .map((lang) => {
      const asSourceCount = db.dossiers.filter(
        (d) => d.ownerId === userId && d.sourceLangId === lang.id,
      ).length;
      const asTargetCount = db.dossiers.filter(
        (d) => d.ownerId === userId && d.targetLangId === lang.id,
      ).length;
      return {
        ...lang,
        usageCount: asSourceCount + asTargetCount,
        asSourceCount,
        asTargetCount,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));

  res.status(200).json({
    success: true,
    data: enriched,
    total: enriched.length,
  });
}

export function getLanguage(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const lang = db.languages.find((l) => l.id === id);
  if (!lang) {
    throw new AppError(404, 'LANGUAGE_NOT_FOUND', 'Không tìm thấy ngôn ngữ yêu cầu.');
  }
  if (lang.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập ngôn ngữ của tài khoản khác.');
  }
  const asSourceCount = db.dossiers.filter(
    (d) => d.ownerId === lang.ownerId && d.sourceLangId === lang.id,
  ).length;
  const asTargetCount = db.dossiers.filter(
    (d) => d.ownerId === lang.ownerId && d.targetLangId === lang.id,
  ).length;

  res.status(200).json({
    success: true,
    data: { ...lang, asSourceCount, asTargetCount, usageCount: asSourceCount + asTargetCount },
  });
}

export function createLanguage(req: AuthenticatedRequest, res: Response): void {
  const input = createLanguageSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;

  const duplicate = db.languages.find(
    (l) => l.ownerId === userId && l.code.toLowerCase() === input.code.toLowerCase(),
  );
  if (duplicate) {
    throw new AppError(409, 'LANGUAGE_EXISTS', `Mã ngôn ngữ "${input.code}" đã tồn tại.`);
  }

  const now = new Date().toISOString();
  const lang: Language = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: input.code,
    name: input.name,
    nativeName: input.nativeName,
    direction: input.direction,
    defaultFormality: input.defaultFormality,
    scriptNote: input.scriptNote || '',
    isSystemDefault: false,
    createdAt: now,
    updatedAt: now,
  };

  db.languages.push(lang);
  saveDb();

  res.status(201).json({
    success: true,
    message: 'Đã thêm ngôn ngữ mới.',
    data: { ...lang, usageCount: 0, asSourceCount: 0, asTargetCount: 0 },
  });
}

export function updateLanguage(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const input = updateLanguageSchema.parse(req.body);
  const db = getDb();
  const lang = db.languages.find((l) => l.id === id);
  if (!lang) {
    throw new AppError(404, 'LANGUAGE_NOT_FOUND', 'Không tìm thấy ngôn ngữ yêu cầu.');
  }
  if (lang.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền chỉnh sửa ngôn ngữ của tài khoản khác.');
  }

  if (input.code && input.code.toLowerCase() !== lang.code.toLowerCase()) {
    const duplicate = db.languages.find(
      (l) => l.ownerId === lang.ownerId && l.code.toLowerCase() === input.code!.toLowerCase(),
    );
    if (duplicate) {
      throw new AppError(409, 'LANGUAGE_EXISTS', `Mã ngôn ngữ "${input.code}" đã tồn tại.`);
    }
    lang.code = input.code;
  }
  if (input.name !== undefined) lang.name = input.name;
  if (input.nativeName !== undefined) lang.nativeName = input.nativeName;
  if (input.direction !== undefined) lang.direction = input.direction;
  if (input.defaultFormality !== undefined) lang.defaultFormality = input.defaultFormality;
  if (input.scriptNote !== undefined) lang.scriptNote = input.scriptNote;
  lang.updatedAt = new Date().toISOString();

  saveDb();
  res.status(200).json({
    success: true,
    message: 'Đã cập nhật thông tin ngôn ngữ.',
    data: lang,
  });
}

export function deleteLanguage(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const index = db.languages.findIndex((l) => l.id === id);
  if (index === -1) {
    throw new AppError(404, 'LANGUAGE_NOT_FOUND', 'Không tìm thấy ngôn ngữ yêu cầu.');
  }
  const lang = db.languages[index];
  if (lang.ownerId !== req.user!.id && req.user!.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền xóa ngôn ngữ của tài khoản khác.');
  }

  const inUse = db.dossiers.some(
    (d) => d.ownerId === lang.ownerId && (d.sourceLangId === lang.id || d.targetLangId === lang.id),
  );
  if (inUse) {
    throw new AppError(
      409,
      'LANGUAGE_IN_USE',
      'Ngôn ngữ đang được gắn vào hồ sơ dịch thuật. Vui lòng cập nhật hoặc xóa hồ sơ liên quan trước.',
    );
  }

  db.languages.splice(index, 1);
  saveDb();
  res.status(200).json({
    success: true,
    message: 'Đã xóa ngôn ngữ thành công.',
  });
}
