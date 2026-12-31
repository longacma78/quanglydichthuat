import crypto from 'crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import { buildAnalysisRecord, countWords } from '../models/linguisticEngine.ts';
import type { ClientRequest, Dossier, DossierDomain, Language } from '../models/types.ts';

const PUBLIC_LANGUAGES: Array<{ code: string; name: string; nativeName: string; ratePerWordVnd: number }> = [
  { code: 'en', name: 'Tiếng Anh', nativeName: 'English', ratePerWordVnd: 1200 },
  { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt', ratePerWordVnd: 1000 },
  { code: 'ja', name: 'Tiếng Nhật', nativeName: '日本語', ratePerWordVnd: 1800 },
  { code: 'ko', name: 'Tiếng Hàn', nativeName: '한국어', ratePerWordVnd: 1700 },
  { code: 'fr', name: 'Tiếng Pháp', nativeName: 'Français', ratePerWordVnd: 1600 },
  { code: 'zh-CN', name: 'Tiếng Trung Giản Thể', nativeName: '简体中文', ratePerWordVnd: 1500 },
  { code: 'de', name: 'Tiếng Đức', nativeName: 'Deutsch', ratePerWordVnd: 1850 },
  { code: 'es', name: 'Tiếng Tây Ban Nha', nativeName: 'Español', ratePerWordVnd: 1600 },
];

const DOMAIN_MULTIPLIER: Record<DossierDomain, number> = {
  legal: 1.4,
  medical: 1.45,
  technical: 1.25,
  academic: 1.3,
  ui_ux: 1.15,
  business: 1.1,
  marketing: 1.1,
};

function computeEstimate(
  sourceText: string,
  domain: DossierDomain,
  sourceLangCode: string,
  targetLangCode: string,
  priority: ClientRequest['priority'],
) {
  const words = countWords(sourceText);
  const langMeta =
    PUBLIC_LANGUAGES.find((l) => l.code === sourceLangCode) ??
    PUBLIC_LANGUAGES.find((l) => l.code === targetLangCode);
  const baseRate = langMeta?.ratePerWordVnd ?? 1400;
  const domainMult = DOMAIN_MULTIPLIER[domain] ?? 1.15;
  const priorityMult = priority === 'urgent' ? 1.35 : priority === 'high' ? 1.15 : 1.0;

  const speed = domain === 'legal' || domain === 'medical' ? 220 : domain === 'technical' || domain === 'academic' ? 280 : 360;
  const estimatedHours = Number(Math.max(0.5, words / speed).toFixed(1));
  const rawFee = words * baseRate * domainMult * priorityMult;
  const estimatedFeeVnd = Math.max(50000, Math.round(rawFee / 10000) * 10000);
  return { wordCount: words, estimatedHours, estimatedFeeVnd };
}

function daysFromNow(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export function ensureSamplePublicRequests(): void {
  const db = getDb();
  if (db.clientRequests.length > 0) return;

  const samples: ClientRequest[] = [
    {
      id: crypto.randomUUID(),
      trackingCode: 'YC-2026-001',
      customerName: 'Phạm Hoàng Nam',
      customerEmail: 'nam.pham@vietmed.vn',
      organization: 'Công ty Thiết bị Y tế Việt An',
      title: 'Biên dịch tờ hướng dẫn kỹ thuật máy phân tích máu',
      domain: 'medical',
      sourceLangCode: 'ja',
      targetLangCode: 'vi',
      priority: 'high',
      deadline: daysFromNow(3),
      sourceText:
        '使用前に必ず電源ケーブルの接地を確認してください。異常音や発煙が発生した場合は、直ちに電源を切断し、指定サービス窓口へ連絡してください。',
      constraintsNote: 'Tuân thủ thuật ngữ ISO y tế, không dịch mã model thiết bị.',
      ...computeEstimate(
        '使用前に必ず電源ケーブルの接地を確認してください。異常音や発煙が発生した場合は、直ちに電源を切断し、指定サービス窓口へ連絡してください。',
        'medical',
        'ja',
        'vi',
        'high',
      ),
      status: 'reviewing',
      managerReply: 'Đã tiếp nhận và phân tích độ khó chuyên ngành y tế. Dự kiến gửi bản nháp v1.0 trước 17:00 ngày mai.',
      linkedDossierId: null,
      linkedDossierCode: null,
      createdAt: hoursAgo(26),
      updatedAt: hoursAgo(6),
    },
    {
      id: crypto.randomUUID(),
      trackingCode: 'YC-2026-002',
      customerName: 'Lê Thu Trang',
      customerEmail: 'trang.le@nordicretail.com',
      organization: 'Nordic Retail Vietnam',
      title: 'Bản địa hóa nội dung trang thanh toán ứng dụng di động',
      domain: 'ui_ux',
      sourceLangCode: 'en',
      targetLangCode: 'vi',
      priority: 'urgent',
      deadline: daysFromNow(2),
      sourceText:
        'Complete your order {{order_id}} within {{minutes}} minutes to reserve your discount.\nEnter the voucher code below or tap Skip to continue.',
      constraintsNote: 'Giữ nguyên {{order_id}} và {{minutes}}, mỗi câu không vượt quá 85 ký tự.',
      ...computeEstimate(
        'Complete your order {{order_id}} within {{minutes}} minutes to reserve your discount.\nEnter the voucher code below or tap Skip to continue.',
        'ui_ux',
        'en',
        'vi',
        'urgent',
      ),
      status: 'new',
      managerReply: '',
      linkedDossierId: null,
      linkedDossierCode: null,
      createdAt: hoursAgo(5),
      updatedAt: hoursAgo(5),
    },
    {
      id: crypto.randomUUID(),
      trackingCode: 'YC-2026-003',
      customerName: 'Đỗ Quốc Huy',
      customerEmail: 'huy.do@saigonlegal.vn',
      organization: 'Văn phòng Luật An Minh',
      title: 'Dịch phụ lục bảo mật dữ liệu cá nhân song ngữ Anh–Việt',
      domain: 'legal',
      sourceLangCode: 'en',
      targetLangCode: 'vi',
      priority: 'medium',
      deadline: daysFromNow(6),
      sourceText:
        'The Data Processor shall implement appropriate technical and organizational measures to safeguard Personal Data against accidental loss, unauthorized access, or unlawful disclosure.',
      constraintsNote: 'Văn phong pháp lý B2B trang trọng, giữ nguyên cụm "Personal Data" viết hoa.',
      ...computeEstimate(
        'The Data Processor shall implement appropriate technical and organizational measures to safeguard Personal Data against accidental loss, unauthorized access, or unlawful disclosure.',
        'legal',
        'en',
        'vi',
        'medium',
      ),
      status: 'quoted',
      managerReply: 'Đã chốt báo giá và lịch hiệu đính 2 vòng. Chờ khách hàng xác nhận để mở hồ sơ dịch chính thức.',
      linkedDossierId: null,
      linkedDossierCode: null,
      createdAt: hoursAgo(48),
      updatedAt: hoursAgo(14),
    },
  ];

  db.clientRequests.push(...samples);
  saveDb();
}

function nextTrackingCode(existing: ClientRequest[]): string {
  const year = new Date().getFullYear();
  let seq = existing.length + 1;
  const used = new Set(existing.map((r) => r.trackingCode));
  while (used.has(`YC-${year}-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `YC-${year}-${String(seq).padStart(3, '0')}`;
}

export function getPublicCatalog(_req: Request, res: Response): void {
  ensureSamplePublicRequests();
  const db = getDb();
  res.status(200).json({
    success: true,
    data: {
      languages: PUBLIC_LANGUAGES,
      sampleTrackingCodes: ['YC-2026-001', 'YC-2026-002', 'YC-2026-003'],
      stats: {
        supportedLanguages: PUBLIC_LANGUAGES.length,
        handledRequests: Math.max(120, db.clientRequests.length + 118),
        avgTurnaroundHours: 24,
        complianceChecks: 6,
      },
    },
  });
}

const createPublicRequestSchema = z.object({
  customerName: z.string().trim().min(1, 'Vui lòng nhập họ và tên.').max(120),
  customerEmail: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  organization: z.string().trim().max(160).optional(),
  title: z.string().trim().min(1, 'Vui lòng nhập tiêu đề yêu cầu.').max(200),
  domain: z.enum(['legal', 'technical', 'medical', 'ui_ux', 'academic', 'marketing', 'business']),
  sourceLangCode: z.string().trim().min(2).max(12),
  targetLangCode: z.string().trim().min(2).max(12),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  deadline: z.string().trim().optional().default(''),
  sourceText: z.string().trim().min(1, 'Vui lòng nhập nội dung cần dịch.').max(100000, 'Nội dung vượt quá 100.000 ký tự.'),
  constraintsNote: z.string().trim().max(3000).optional(),
});

export function submitPublicRequest(req: AuthenticatedRequest, res: Response): void {
  ensureSamplePublicRequests();
  const input = createPublicRequestSchema.parse(req.body);
  if (input.sourceLangCode === input.targetLangCode) {
    throw new AppError(400, 'SAME_LANGUAGE', 'Ngôn ngữ nguồn và đích không được trùng nhau.');
  }

  const db = getDb();
  const now = new Date().toISOString();
  const estimate = computeEstimate(
    input.sourceText,
    input.domain,
    input.sourceLangCode,
    input.targetLangCode,
    input.priority,
  );
  const trackingCode = nextTrackingCode(db.clientRequests);
  const finalDeadline = input.deadline?.trim() || daysFromNow(5);

  const record: ClientRequest = {
    id: crypto.randomUUID(),
    trackingCode,
    ownerUserId: req.user?.id ?? null,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    organization: input.organization || 'Khách hàng cá nhân',
    title: input.title,
    domain: input.domain,
    sourceLangCode: input.sourceLangCode,
    targetLangCode: input.targetLangCode,
    priority: input.priority,
    deadline: finalDeadline,
    sourceText: input.sourceText,
    constraintsNote: input.constraintsNote || '',
    wordCount: estimate.wordCount,
    estimatedHours: estimate.estimatedHours,
    estimatedFeeVnd: estimate.estimatedFeeVnd,
    status: 'new',
    managerReply: '',
    linkedDossierId: null,
    linkedDossierCode: null,
    createdAt: now,
    updatedAt: now,
  };

  db.clientRequests.push(record);
  saveDb();

  // Only return public confirmation fields
  res.status(201).json({
    success: true,
    message: `Đã tiếp nhận yêu cầu dịch thuật. Mã tra cứu của bạn là ${trackingCode}.`,
    data: {
      trackingCode: record.trackingCode,
      title: record.title,
      domain: record.domain,
      sourceLangCode: record.sourceLangCode,
      targetLangCode: record.targetLangCode,
      priority: record.priority,
      deadline: record.deadline,
      wordCount: record.wordCount,
      estimatedHours: record.estimatedHours,
      estimatedFeeVnd: record.estimatedFeeVnd,
      status: record.status,
      createdAt: record.createdAt,
    },
  });
}

export function trackPublicRequest(req: Request, res: Response): void {
  ensureSamplePublicRequests();
  const rawCode = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase() : '';
  if (!rawCode) {
    throw new AppError(400, 'MISSING_CODE', 'Vui lòng nhập mã tra cứu (ví dụ: YC-2026-001).');
  }

  const db = getDb();
  const record = db.clientRequests.find((r) => r.trackingCode.toUpperCase() === rawCode);
  if (!record) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', `Không tìm thấy hồ sơ với mã "${rawCode}".`);
  }

  // Strictly redact email and raw source text on public lookup
  res.status(200).json({
    success: true,
    data: {
      trackingCode: record.trackingCode,
      title: record.title,
      organization: record.organization,
      domain: record.domain,
      sourceLangCode: record.sourceLangCode,
      targetLangCode: record.targetLangCode,
      priority: record.priority,
      deadline: record.deadline,
      wordCount: record.wordCount,
      estimatedHours: record.estimatedHours,
      estimatedFeeVnd: record.estimatedFeeVnd,
      status: record.status,
      managerReply: record.managerReply,
      linkedDossierCode: record.linkedDossierCode,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    },
  });
}

// ---------- Customer authenticated routes ----------

function enrichCustomerRequest(record: ClientRequest, db: ReturnType<typeof getDb>) {
  if (!record.linkedDossierId) {
    return {
      ...record,
      linkedDossierStatus: null,
      linkedApprovedVersionNumber: null,
      linkedTranslatedText: null,
    };
  }
  const dossier = db.dossiers.find((d) => d.id === record.linkedDossierId);
  if (!dossier) {
    return {
      ...record,
      linkedDossierStatus: null,
      linkedApprovedVersionNumber: null,
      linkedTranslatedText: null,
    };
  }
  const approvedVersion =
    db.versions.find((v) => v.id === dossier.activeVersionId && v.status === 'approved') ??
    db.versions
      .filter((v) => v.dossierId === dossier.id && v.status === 'approved')
      .sort((a, b) => (b.major !== a.major ? b.major - a.major : b.minor - a.minor))[0] ??
    null;

  return {
    ...record,
    linkedDossierStatus: dossier.status,
    linkedApprovedVersionNumber: approvedVersion?.versionNumber ?? null,
    linkedTranslatedText: approvedVersion?.translatedText ?? null,
  };
}

export function listCustomerRequests(req: AuthenticatedRequest, res: Response): void {
  ensureSamplePublicRequests();
  const db = getDb();
  const userId = req.user!.id;
  const userEmail = req.user!.email.toLowerCase();

  const items = db.clientRequests
    .filter((r) => r.ownerUserId === userId || r.customerEmail.toLowerCase() === userEmail)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => enrichCustomerRequest(r, db));

  res.status(200).json({
    success: true,
    data: items,
    total: items.length,
  });
}

const customerRespondSchema = z.object({
  action: z.enum(['accept_quote', 'add_note', 'update_deadline', 'cancel']),
  note: z.string().trim().max(500).optional(),
  deadline: z.string().trim().min(8).max(40).optional(),
});

export function respondCustomerRequest(req: AuthenticatedRequest, res: Response): void {
  ensureSamplePublicRequests();
  const id = ensureStringParam(req.params.id, 'id');
  const input = customerRespondSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const userEmail = req.user!.email.toLowerCase();

  const record = db.clientRequests.find((r) => r.id === id);
  if (!record) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu dịch thuật.');
  }
  const isOwner = record.ownerUserId === userId || record.customerEmail.toLowerCase() === userEmail;
  if (!isOwner) {
    throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thao tác trên yêu cầu này.');
  }

  const now = new Date().toISOString();
  const timeStampLabel = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(now));

  let message = 'Đã cập nhật yêu cầu.';

  if (input.action === 'accept_quote') {
    if (record.status !== 'quoted') {
      throw new AppError(400, 'INVALID_STATUS', 'Chỉ có thể xác nhận báo giá khi yêu cầu ở trạng thái Đã báo giá.');
    }
    record.status = 'reviewing';
    record.quoteConfirmedAt = now;
    const noteLine = input.note
      ? `Khách hàng đã xác nhận báo giá (${timeStampLabel}): ${input.note}`
      : `Khách hàng đã xác nhận đồng ý báo giá (${timeStampLabel}).`;
    record.customerActionNote = record.customerActionNote
      ? `${record.customerActionNote}\n${noteLine}`
      : noteLine;
    message = 'Đã xác nhận báo giá. Đội ngũ biên dịch sẽ sớm khởi tạo hồ sơ xử lý.';
  } else if (input.action === 'add_note') {
    if (!input.note || input.note.trim().length < 2) {
      throw new AppError(400, 'MISSING_NOTE', 'Vui lòng nhập nội dung ghi chú cần bổ sung.');
    }
    if (record.status === 'rejected') {
      throw new AppError(400, 'INVALID_STATUS', 'Không thể bổ sung ghi chú cho yêu cầu đã hủy/từ chối.');
    }
    const line = `[Bổ sung ${timeStampLabel}] ${input.note.trim()}`;
    record.constraintsNote = record.constraintsNote ? `${record.constraintsNote}\n${line}` : line;
    record.customerActionNote = record.customerActionNote ? `${record.customerActionNote}\n${line}` : line;
    message = 'Đã bổ sung ghi chú cho đội ngũ biên dịch.';
  } else if (input.action === 'update_deadline') {
    if (!input.deadline) {
      throw new AppError(400, 'MISSING_DEADLINE', 'Vui lòng chọn hạn mong muốn mới.');
    }
    if (record.status === 'converted' || record.status === 'rejected') {
      throw new AppError(400, 'INVALID_STATUS', 'Không thể đổi hạn mong muốn ở trạng thái hiện tại.');
    }
    record.deadline = input.deadline;
    const line = `[Đổi hạn ${timeStampLabel}] Khách hàng cập nhật hạn mong muốn mới.`;
    record.customerActionNote = record.customerActionNote ? `${record.customerActionNote}\n${line}` : line;
    message = 'Đã cập nhật hạn mong muốn mới.';
  } else if (input.action === 'cancel') {
    if (record.status !== 'new' && record.status !== 'quoted') {
      throw new AppError(400, 'INVALID_STATUS', 'Chỉ có thể hủy yêu cầu khi đang Chờ tiếp nhận hoặc Đã báo giá.');
    }
    record.status = 'rejected';
    const noteLine = input.note
      ? `[Khách đã hủy ${timeStampLabel}] Lý do: ${input.note}`
      : `[Khách đã hủy ${timeStampLabel}] Khách hàng chủ động hủy yêu cầu.`;
    record.customerActionNote = record.customerActionNote ? `${record.customerActionNote}\n${noteLine}` : noteLine;
    message = 'Đã hủy yêu cầu dịch thuật.';
  }

  record.updatedAt = now;
  saveDb();

  res.status(200).json({
    success: true,
    message,
    data: enrichCustomerRequest(record, db),
  });
}

// ---------- Manager protected routes ----------

export function listManagerRequests(req: AuthenticatedRequest, res: Response): void {
  ensureSamplePublicRequests();
  const db = getDb();
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let items = [...db.clientRequests];
  if (status) items = items.filter((r) => r.status === status);
  if (search) {
    items = items.filter(
      (r) =>
        r.trackingCode.toLowerCase().includes(search) ||
        r.title.toLowerCase().includes(search) ||
        r.customerName.toLowerCase().includes(search) ||
        r.organization.toLowerCase().includes(search) ||
        r.customerEmail.toLowerCase().includes(search),
    );
  }
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.status(200).json({
    success: true,
    data: items,
    total: items.length,
  });
}

const updateRequestSchema = z.object({
  status: z.enum(['new', 'reviewing', 'quoted', 'converted', 'rejected']).optional(),
  managerReply: z.string().trim().max(800).optional(),
  estimatedFeeVnd: z.number().int().min(0).max(500000000).optional(),
});

export function updateManagerRequest(req: AuthenticatedRequest, res: Response): void {
  ensureSamplePublicRequests();
  const id = ensureStringParam(req.params.id, 'id');
  const input = updateRequestSchema.parse(req.body);
  const db = getDb();
  const record = db.clientRequests.find((r) => r.id === id);
  if (!record) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu khách hàng.');
  }
  if (input.status !== undefined) record.status = input.status;
  if (input.managerReply !== undefined) record.managerReply = input.managerReply;
  if (input.estimatedFeeVnd !== undefined) record.estimatedFeeVnd = input.estimatedFeeVnd;
  record.updatedAt = new Date().toISOString();
  saveDb();

  res.status(200).json({
    success: true,
    message: 'Đã cập nhật trạng thái và phản hồi cho khách hàng.',
    data: record,
  });
}

export function convertRequestToDossier(req: AuthenticatedRequest, res: Response): void {
  ensureSamplePublicRequests();
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const userId = req.user!.id;
  const record = db.clientRequests.find((r) => r.id === id);
  if (!record) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu khách hàng.');
  }
  if (record.linkedDossierId) {
    throw new AppError(409, 'ALREADY_CONVERTED', 'Yêu cầu này đã được chuyển thành hồ sơ dịch thuật.');
  }

  const now = new Date().toISOString();
  const ensureLang = (code: string): Language => {
    const existing = db.languages.find(
      (l) => l.ownerId === userId && l.code.toLowerCase() === code.toLowerCase(),
    );
    if (existing) return existing;
    const meta = PUBLIC_LANGUAGES.find((l) => l.code === code) ?? {
      code,
      name: code.toUpperCase(),
      nativeName: code.toUpperCase(),
    };
    const created: Language = {
      id: crypto.randomUUID(),
      ownerId: userId,
      code: meta.code,
      name: meta.name,
      nativeName: meta.nativeName,
      direction: 'ltr',
      defaultFormality: 'neutral',
      scriptNote: '',
      isSystemDefault: false,
      createdAt: now,
      updatedAt: now,
    };
    db.languages.push(created);
    return created;
  };

  const sourceLang = ensureLang(record.sourceLangCode);
  const targetLang = ensureLang(record.targetLangCode);

  const existingCodes = new Set(db.dossiers.filter((d) => d.ownerId === userId).map((d) => d.code));
  const year = new Date().getFullYear();
  let seq = existingCodes.size + 1;
  while (existingCodes.has(`HS-${year}-${String(seq).padStart(3, '0')}`)) seq += 1;
  const code = `HS-${year}-${String(seq).padStart(3, '0')}`;

  const dossier: Dossier = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code,
    title: record.title,
    domain: record.domain,
    sourceLangId: sourceLang.id,
    targetLangId: targetLang.id,
    sourceText: record.sourceText,
    targetSummary: `Chuyển tiếp từ yêu cầu khách hàng ${record.trackingCode}.`,
    notes: record.constraintsNote || `Người liên hệ: ${record.customerName}`,
    status: 'pending',
    priority: record.priority,
    deadline: record.deadline,
    clientName: record.organization || record.customerName,
    activeVersionId: null,
    tags: ['khách hàng', record.trackingCode],
    createdAt: now,
    updatedAt: now,
  };
  db.dossiers.push(dossier);

  const applicable = db.constraints.filter(
    (c) => c.ownerId === userId && c.isActive && (c.dossierId === null || c.dossierId === dossier.id),
  );
  db.analyses.push(buildAnalysisRecord(dossier, '', null, applicable));

  record.status = 'converted';
  record.linkedDossierId = dossier.id;
  record.linkedDossierCode = dossier.code;
  if (!record.managerReply) {
    record.managerReply = `Yêu cầu đã được chuyển thành hồ sơ dịch thuật ${dossier.code} và phân công xử lý.`;
  }
  record.updatedAt = now;

  saveDb();
  res.status(201).json({
    success: true,
    message: `Đã chuyển yêu cầu ${record.trackingCode} thành hồ sơ ${dossier.code}.`,
    data: { request: record, dossier },
  });
}

export function deleteManagerRequest(req: AuthenticatedRequest, res: Response): void {
  ensureSamplePublicRequests();
  const id = ensureStringParam(req.params.id, 'id');
  const db = getDb();
  const index = db.clientRequests.findIndex((r) => r.id === id);
  if (index === -1) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Không tìm thấy yêu cầu khách hàng.');
  }
  db.clientRequests.splice(index, 1);
  saveDb();
  res.status(200).json({
    success: true,
    message: 'Đã xóa yêu cầu khách hàng.',
  });
}
