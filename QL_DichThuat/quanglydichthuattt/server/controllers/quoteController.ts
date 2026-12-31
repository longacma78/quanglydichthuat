import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import type { Dossier, Quote } from '../models/types.ts';
import { nextSequentialCode, pushNotification, recordAuditLog } from '../utils/audit.ts';

const quoteSchema = z.object({
  customerId: z.string().trim().nullable().optional().default(null),
  customerName: z.string().trim().min(2, 'Vui lòng nhập tên khách hàng.').max(140),
  customerEmail: z.string().trim().email('Email không hợp lệ.').or(z.literal('')).optional().default(''),
  title: z.string().trim().min(3, 'Vui lòng nhập tiêu đề báo giá.').max(160),
  domain: z.enum(['legal', 'technical', 'medical', 'ui_ux', 'academic', 'marketing', 'business']),
  sourceLangCode: z.string().trim().min(2).max(16),
  targetLangCode: z.string().trim().min(2).max(16),
  serviceType: z.enum(['standard', 'urgent', 'notarized', 'editing']).default('standard'),
  wordCount: z.number().int().min(0).max(5_000_000).default(0),
  pageCount: z.number().int().min(0).max(10_000).default(0),
  unitRateVnd: z.number().min(0).max(10_000_000).default(900),
  reviewFee: z.number().min(0).max(500_000_000).default(0),
  notarizationFee: z.number().min(0).max(500_000_000).default(0),
  printingFee: z.number().min(0).max(500_000_000).default(0),
  surcharge: z.number().min(0).max(500_000_000).default(0),
  discount: z.number().min(0).max(500_000_000).default(0),
  vatPercent: z.number().min(0).max(25).default(8),
  validUntil: z.string().trim().min(8).max(20),
  notes: z.string().trim().max(1200).optional().default(''),
  status: z.enum(['draft', 'sent', 'approved', 'rejected', 'converted']).optional(),
});

function computeAmounts(input: {
  wordCount: number;
  pageCount: number;
  unitRateVnd: number;
  reviewFee: number;
  notarizationFee: number;
  printingFee: number;
  surcharge: number;
  discount: number;
  vatPercent: number;
}) {
  const effectiveWords = input.wordCount > 0 ? input.wordCount : input.pageCount * 300;
  const translationFee = Math.round(effectiveWords * input.unitRateVnd);
  const rawSubtotal =
    translationFee +
    input.reviewFee +
    input.notarizationFee +
    input.printingFee +
    input.surcharge -
    input.discount;
  const subtotal = Math.max(0, Math.round(rawSubtotal));
  const vatAmount = Math.round((subtotal * input.vatPercent) / 100);
  const totalAmount = subtotal + vatAmount;
  return { translationFee, subtotal, vatAmount, totalAmount };
}

export function listQuotes(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let items = db.quotes.filter((q) => q.ownerId === userId);
  if (status) items = items.filter((q) => q.status === status);
  if (search) {
    items = items.filter(
      (q) =>
        q.code.toLowerCase().includes(search) ||
        q.title.toLowerCase().includes(search) ||
        q.customerName.toLowerCase().includes(search),
    );
  }
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.status(200).json({ success: true, data: items });
}

export function createQuote(req: AuthenticatedRequest, res: Response): void {
  const input = quoteSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  const settings = db.settings.find((s) => s.ownerId === userId);
  const prefix = settings?.quotePrefix || 'BG';
  const existingCodes = db.quotes.filter((q) => q.ownerId === userId).map((q) => q.code);
  const amounts = computeAmounts(input);

  const quote: Quote = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: nextSequentialCode(existingCodes, prefix),
    customerId: input.customerId ?? null,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    title: input.title,
    domain: input.domain,
    sourceLangCode: input.sourceLangCode.toLowerCase(),
    targetLangCode: input.targetLangCode.toLowerCase(),
    serviceType: input.serviceType,
    wordCount: input.wordCount,
    pageCount: input.pageCount,
    unitRateVnd: input.unitRateVnd,
    translationFee: amounts.translationFee,
    reviewFee: input.reviewFee,
    notarizationFee: input.notarizationFee,
    printingFee: input.printingFee,
    surcharge: input.surcharge,
    discount: input.discount,
    vatPercent: input.vatPercent,
    subtotal: amounts.subtotal,
    vatAmount: amounts.vatAmount,
    totalAmount: amounts.totalAmount,
    validUntil: input.validUntil,
    notes: input.notes,
    status: input.status && input.status !== 'converted' ? input.status : 'draft',
    linkedDossierId: null,
    linkedDossierCode: null,
    createdAt: now,
    updatedAt: now,
  };

  db.quotes.unshift(quote);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'quote',
    entityId: quote.id,
    summary: `Tạo báo giá ${quote.code} — ${quote.customerName} (${quote.totalAmount.toLocaleString('vi-VN')} đ)`,
  });

  res.status(201).json({ success: true, message: 'Đã tạo báo giá mới.', data: quote });
}

export function updateQuote(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã báo giá');
  const input = quoteSchema.partial().parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const quote = db.quotes.find((q) => q.id === id && q.ownerId === userId);
  if (!quote) {
    throw new AppError(404, 'QUOTE_NOT_FOUND', 'Không tìm thấy báo giá.');
  }
  if (quote.status === 'converted') {
    throw new AppError(400, 'QUOTE_CONVERTED', 'Báo giá đã chuyển thành hồ sơ nên không thể chỉnh sửa.');
  }

  Object.assign(quote, input);
  const amounts = computeAmounts(quote);
  quote.translationFee = amounts.translationFee;
  quote.subtotal = amounts.subtotal;
  quote.vatAmount = amounts.vatAmount;
  quote.totalAmount = amounts.totalAmount;
  quote.updatedAt = new Date().toISOString();
  saveDb();

  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'update',
    entityType: 'quote',
    entityId: quote.id,
    summary: `Cập nhật báo giá ${quote.code} (trạng thái: ${quote.status})`,
  });
  if (input.status === 'approved') {
    pushNotification({
      ownerId: userId,
      type: 'quote',
      title: `Báo giá ${quote.code} đã được duyệt`,
      message: `${quote.customerName} — ${quote.title}. Có thể chuyển thành hồ sơ dịch ngay.`,
      linkRoute: 'quotes',
    });
  }

  res.status(200).json({ success: true, message: 'Đã cập nhật báo giá.', data: quote });
}

export function convertQuoteToDossier(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã báo giá');
  const db = getDb();
  const userId = req.user!.id;
  const quote = db.quotes.find((q) => q.id === id && q.ownerId === userId);
  if (!quote) {
    throw new AppError(404, 'QUOTE_NOT_FOUND', 'Không tìm thấy báo giá.');
  }
  if (quote.linkedDossierId) {
    throw new AppError(400, 'ALREADY_CONVERTED', 'Báo giá này đã được chuyển thành hồ sơ.');
  }

  const langs = db.languages.filter((l) => l.ownerId === userId);
  const srcLang = langs.find((l) => l.code.toLowerCase() === quote.sourceLangCode.toLowerCase()) ?? langs[0];
  const tgtLang = langs.find((l) => l.code.toLowerCase() === quote.targetLangCode.toLowerCase()) ?? langs[1] ?? langs[0];
  if (!srcLang || !tgtLang) {
    throw new AppError(400, 'LANGUAGE_MISSING', 'Cần ít nhất 1 ngôn ngữ trong hệ thống để tạo hồ sơ.');
  }

  const settings = db.settings.find((s) => s.ownerId === userId);
  const existingCodes = db.dossiers.filter((d) => d.ownerId === userId).map((d) => d.code);
  const dossierCode = nextSequentialCode(existingCodes, settings?.dossierPrefix || 'HS');
  const now = new Date().toISOString();

  const dossier: Dossier = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: dossierCode,
    title: quote.title,
    domain: quote.domain,
    sourceLangId: srcLang.id,
    targetLangId: tgtLang.id,
    sourceText: `Hồ sơ tạo từ báo giá ${quote.code} (${quote.wordCount || quote.pageCount * 300} từ, ${quote.serviceType}).\n${quote.notes || ''}`.trim(),
    targetSummary: '',
    notes: `Khởi tạo từ báo giá ${quote.code} — Tổng giá trị ${quote.totalAmount.toLocaleString('vi-VN')} VND.`,
    status: 'pending',
    priority: quote.serviceType === 'urgent' ? 'urgent' : 'medium',
    deadline: quote.validUntil,
    clientName: quote.customerName,
    activeVersionId: null,
    tags: [quote.serviceType, quote.code],
    createdAt: now,
    updatedAt: now,
  };

  db.dossiers.unshift(dossier);
  quote.status = 'converted';
  quote.linkedDossierId = dossier.id;
  quote.linkedDossierCode = dossier.code;
  quote.updatedAt = now;
  saveDb();

  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'convert',
    entityType: 'quote',
    entityId: quote.id,
    summary: `Chuyển báo giá ${quote.code} thành hồ sơ ${dossier.code}`,
  });
  pushNotification({
    ownerId: userId,
    type: 'dossier',
    title: `Đã tạo hồ sơ ${dossier.code}`,
    message: `Chuyển tự động từ báo giá ${quote.code} (${quote.customerName}).`,
    linkRoute: 'dossiers',
  });

  res.status(201).json({
    success: true,
    message: `Đã chuyển báo giá thành hồ sơ ${dossier.code}.`,
    data: { quote, dossier },
  });
}

export function deleteQuote(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã báo giá');
  const db = getDb();
  const userId = req.user!.id;
  const idx = db.quotes.findIndex((q) => q.id === id && q.ownerId === userId);
  if (idx === -1) {
    throw new AppError(404, 'QUOTE_NOT_FOUND', 'Không tìm thấy báo giá.');
  }
  const quote = db.quotes[idx];
  if (quote.status === 'converted') {
    throw new AppError(400, 'QUOTE_CONVERTED', 'Không thể xóa báo giá đã chuyển thành hồ sơ.');
  }
  db.quotes.splice(idx, 1);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'delete',
    entityType: 'quote',
    entityId: quote.id,
    summary: `Xóa báo giá ${quote.code}`,
  });
  res.status(200).json({ success: true, message: 'Đã xóa báo giá.', data: null });
}
