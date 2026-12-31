import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import type {
  CalendarEvent,
  Collaborator,
  CompanySettings,
  SupportTicket,
} from '../models/types.ts';
import { nextSequentialCode, pushNotification, recordAuditLog } from '../utils/audit.ts';

// ── Collaborators ──────────────────────────────────────────────────────────

const collaboratorSchema = z.object({
  name: z.string().trim().min(2, 'Vui lòng nhập tên cộng tác viên.').max(140),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().email('Email không hợp lệ.').or(z.literal('')).optional().default(''),
  languagePairs: z.array(z.string().trim().max(32)).max(12).default([]),
  domains: z
    .array(z.enum(['legal', 'technical', 'medical', 'ui_ux', 'academic', 'marketing', 'business']))
    .max(7)
    .default([]),
  ratePerWordVnd: z.number().min(0).max(500_000).default(500),
  rating: z.number().min(1).max(5).default(5),
  status: z.enum(['active', 'inactive']).default('active'),
  notes: z.string().trim().max(1000).optional().default(''),
});

export function listCollaborators(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const txs = db.transactions.filter((t) => t.ownerId === userId && t.kind === 'expense');

  let items = db.collaborators.filter((c) => c.ownerId === userId);
  if (search) {
    items = items.filter(
      (c) =>
        c.name.toLowerCase().includes(search) ||
        c.email.toLowerCase().includes(search) ||
        c.languagePairs.some((p) => p.toLowerCase().includes(search)),
    );
  }

  const enriched = items
    .map((c) => {
      const payoutTxs = txs.filter(
        (t) =>
          t.collaboratorId === c.id ||
          (t.collaboratorName && t.collaboratorName.toLowerCase() === c.name.toLowerCase()),
      );
      return {
        ...c,
        totalPaid: payoutTxs.filter((t) => t.status !== 'pending').reduce((s, t) => s + t.amount, 0),
        pendingPayout: payoutTxs.filter((t) => t.status === 'pending').reduce((s, t) => s + t.amount, 0),
        txCount: payoutTxs.length,
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  res.status(200).json({ success: true, data: enriched });
}

export function createCollaborator(req: AuthenticatedRequest, res: Response): void {
  const input = collaboratorSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  const collab: Collaborator = {
    id: crypto.randomUUID(),
    ownerId: userId,
    ...input,
    createdAt: now,
    updatedAt: now,
  };
  db.collaborators.unshift(collab);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'collaborator',
    entityId: collab.id,
    summary: `Thêm cộng tác viên ${collab.name}`,
  });
  res.status(201).json({ success: true, message: 'Đã thêm cộng tác viên.', data: collab });
}

export function updateCollaborator(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã cộng tác viên');
  const input = collaboratorSchema.partial().parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const collab = db.collaborators.find((c) => c.id === id && c.ownerId === userId);
  if (!collab) throw new AppError(404, 'COLLABORATOR_NOT_FOUND', 'Không tìm thấy cộng tác viên.');
  Object.assign(collab, input, { updatedAt: new Date().toISOString() });
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'update',
    entityType: 'collaborator',
    entityId: collab.id,
    summary: `Cập nhật cộng tác viên ${collab.name}`,
  });
  res.status(200).json({ success: true, message: 'Đã cập nhật cộng tác viên.', data: collab });
}

export function deleteCollaborator(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã cộng tác viên');
  const db = getDb();
  const userId = req.user!.id;
  const idx = db.collaborators.findIndex((c) => c.id === id && c.ownerId === userId);
  if (idx === -1) throw new AppError(404, 'COLLABORATOR_NOT_FOUND', 'Không tìm thấy cộng tác viên.');
  const removed = db.collaborators[idx];
  db.collaborators.splice(idx, 1);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'delete',
    entityType: 'collaborator',
    entityId: removed.id,
    summary: `Xóa cộng tác viên ${removed.name}`,
  });
  res.status(200).json({ success: true, message: 'Đã xóa cộng tác viên.', data: null });
}

// ── Calendar Events (merged with real dossier deadlines & handovers) ───────

const calendarEventSchema = z.object({
  title: z.string().trim().min(2, 'Vui lòng nhập tiêu đề lịch.').max(160),
  type: z.enum(['deadline', 'handover', 'meeting', 'reminder']).default('meeting'),
  date: z.string().trim().min(8).max(20),
  time: z.string().trim().max(10).optional().default('09:00'),
  dossierId: z.string().trim().nullable().optional().default(null),
  assigneeName: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(600).optional().default(''),
  completed: z.boolean().optional().default(false),
});

export function listCalendarEvents(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const manual = db.calendarEvents.filter((e) => e.ownerId === userId);

  const dossierDeadlines = db.dossiers
    .filter((d) => d.ownerId === userId && d.deadline && d.status !== 'archived' && d.status !== 'approved')
    .map((d) => ({
      id: `dossier-${d.id}`,
      ownerId: userId,
      title: `Hạn hồ sơ: ${d.title}`,
      type: 'deadline' as const,
      date: d.deadline.slice(0, 10),
      time: '17:00',
      dossierId: d.id,
      dossierCode: d.code,
      assigneeName: d.clientName,
      notes: `Trạng thái: ${d.status} · Ưu tiên: ${d.priority}`,
      completed: false,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      source: 'dossier' as const,
    }));

  const handoverDates = db.handovers
    .filter((h) => h.ownerId === userId && h.handoverDate)
    .map((h) => ({
      id: `handover-${h.id}`,
      ownerId: userId,
      title: `Bàn giao ${h.dossierCode}: ${h.receiverName}`,
      type: 'handover' as const,
      date: h.handoverDate.slice(0, 10),
      time: '10:00',
      dossierId: h.dossierId,
      dossierCode: h.dossierCode,
      assigneeName: h.delivererName,
      notes: h.documentsSummary,
      completed: h.status === 'confirmed',
      createdAt: h.createdAt,
      updatedAt: h.updatedAt,
      source: 'handover' as const,
    }));

  const combined = [
    ...manual.map((e) => ({ ...e, source: 'manual' as const })),
    ...dossierDeadlines,
    ...handoverDates,
  ].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

  res.status(200).json({ success: true, data: combined });
}

export function createCalendarEvent(req: AuthenticatedRequest, res: Response): void {
  const input = calendarEventSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  const dossier = input.dossierId
    ? db.dossiers.find((d) => d.id === input.dossierId && d.ownerId === userId)
    : undefined;

  const event: CalendarEvent = {
    id: crypto.randomUUID(),
    ownerId: userId,
    title: input.title,
    type: input.type,
    date: input.date,
    time: input.time,
    dossierId: dossier?.id ?? null,
    dossierCode: dossier?.code ?? '',
    assigneeName: input.assigneeName || req.user!.fullName,
    notes: input.notes,
    completed: input.completed,
    createdAt: now,
    updatedAt: now,
  };
  db.calendarEvents.unshift(event);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'calendar',
    entityId: event.id,
    summary: `Thêm lịch "${event.title}" ngày ${event.date}`,
  });
  res.status(201).json({ success: true, message: 'Đã thêm lịch công việc.', data: event });
}

export function updateCalendarEvent(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã sự kiện');
  const input = calendarEventSchema.partial().parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const event = db.calendarEvents.find((e) => e.id === id && e.ownerId === userId);
  if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Không tìm thấy lịch công việc.');
  Object.assign(event, input, { updatedAt: new Date().toISOString() });
  saveDb();
  res.status(200).json({ success: true, message: 'Đã cập nhật lịch.', data: event });
}

export function deleteCalendarEvent(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã sự kiện');
  const db = getDb();
  const userId = req.user!.id;
  const idx = db.calendarEvents.findIndex((e) => e.id === id && e.ownerId === userId);
  if (idx === -1) throw new AppError(404, 'EVENT_NOT_FOUND', 'Không tìm thấy lịch công việc.');
  db.calendarEvents.splice(idx, 1);
  saveDb();
  res.status(200).json({ success: true, message: 'Đã xóa lịch công việc.', data: null });
}

// ── Support Tickets & Revision Requests ────────────────────────────────────

const ticketSchema = z.object({
  dossierId: z.string().trim().nullable().optional().default(null),
  customerName: z.string().trim().min(2, 'Vui lòng nhập tên khách hàng.').max(140),
  title: z.string().trim().min(3, 'Vui lòng nhập tiêu đề vấn đề.').max(160),
  category: z.enum(['revision', 'quality', 'delay', 'billing', 'support']).default('revision'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  assigneeName: z.string().trim().max(120).optional().default(''),
  dueDate: z.string().trim().max(20).optional().default(''),
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional().default('open'),
  description: z.string().trim().min(3, 'Vui lòng mô tả chi tiết vấn đề.').max(1500),
  resolutionNote: z.string().trim().max(1500).optional().default(''),
});

export function listTickets(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  let items = db.tickets.filter((t) => t.ownerId === userId);
  if (status) items = items.filter((t) => t.status === status);
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.status(200).json({ success: true, data: items });
}

export function createTicket(req: AuthenticatedRequest, res: Response): void {
  const input = ticketSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  const dossier = input.dossierId
    ? db.dossiers.find((d) => d.id === input.dossierId && d.ownerId === userId)
    : undefined;
  const existingCodes = db.tickets.filter((t) => t.ownerId === userId).map((t) => t.code);
  const ticket: SupportTicket = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: nextSequentialCode(existingCodes, 'KN'),
    dossierId: dossier?.id ?? null,
    dossierCode: dossier?.code ?? '',
    customerName: input.customerName,
    title: input.title,
    category: input.category,
    priority: input.priority,
    assigneeName: input.assigneeName || req.user!.fullName,
    dueDate: input.dueDate,
    status: input.status,
    description: input.description,
    resolutionNote: input.resolutionNote,
    createdAt: now,
    updatedAt: now,
  };
  db.tickets.unshift(ticket);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'ticket',
    entityId: ticket.id,
    summary: `Mở phiếu khiếu nại/chỉnh sửa ${ticket.code}: ${ticket.title}`,
  });
  pushNotification({
    ownerId: userId,
    type: 'ticket',
    title: `Yêu cầu chỉnh sửa ${ticket.code}`,
    message: `${ticket.customerName} — ${ticket.title}`,
    linkRoute: 'tickets',
  });
  res.status(201).json({ success: true, message: 'Đã tạo phiếu hỗ trợ / chỉnh sửa.', data: ticket });
}

export function updateTicket(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã phiếu');
  const input = ticketSchema.partial().parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const ticket = db.tickets.find((t) => t.id === id && t.ownerId === userId);
  if (!ticket) throw new AppError(404, 'TICKET_NOT_FOUND', 'Không tìm thấy phiếu hỗ trợ.');
  Object.assign(ticket, input, { updatedAt: new Date().toISOString() });
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'update',
    entityType: 'ticket',
    entityId: ticket.id,
    summary: `Cập nhật phiếu ${ticket.code} (trạng thái: ${ticket.status})`,
  });
  res.status(200).json({ success: true, message: 'Đã cập nhật phiếu hỗ trợ.', data: ticket });
}

export function deleteTicket(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã phiếu');
  const db = getDb();
  const userId = req.user!.id;
  const idx = db.tickets.findIndex((t) => t.id === id && t.ownerId === userId);
  if (idx === -1) throw new AppError(404, 'TICKET_NOT_FOUND', 'Không tìm thấy phiếu hỗ trợ.');
  const removed = db.tickets[idx];
  db.tickets.splice(idx, 1);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'delete',
    entityType: 'ticket',
    entityId: removed.id,
    summary: `Xóa phiếu hỗ trợ ${removed.code}`,
  });
  res.status(200).json({ success: true, message: 'Đã xóa phiếu hỗ trợ.', data: null });
}

// ── Notifications Center ───────────────────────────────────────────────────

export function listNotifications(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const stored = db.notifications.filter((n) => n.ownerId === userId);

  // Include live overdue dossier alerts without spamming DB
  const today = new Date().toISOString().slice(0, 10);
  const overdueAlerts = db.dossiers
    .filter((d) => d.ownerId === userId && d.deadline && d.deadline.slice(0, 10) < today && !['approved', 'archived'].includes(d.status))
    .slice(0, 5)
    .map((d) => ({
      id: `live-overdue-${d.id}`,
      ownerId: userId,
      type: 'deadline' as const,
      title: `Quá hạn: ${d.code}`,
      message: `${d.title} (hạn ${d.deadline.slice(0, 10)})`,
      linkRoute: 'kanban',
      isRead: false,
      createdAt: `${d.deadline.slice(0, 10)}T23:59:00.000Z`,
    }));

  const items = [...overdueAlerts, ...stored].slice(0, 60);
  const unreadCount = items.filter((n) => !n.isRead).length;
  res.status(200).json({ success: true, data: { unreadCount, items } });
}

export function markNotificationRead(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã thông báo');
  const db = getDb();
  const userId = req.user!.id;
  const item = db.notifications.find((n) => n.id === id && n.ownerId === userId);
  if (item) {
    item.isRead = true;
    saveDb();
  }
  res.status(200).json({ success: true, data: null });
}

export function markAllNotificationsRead(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  for (const n of db.notifications) {
    if (n.ownerId === userId) n.isRead = true;
  }
  saveDb();
  res.status(200).json({ success: true, message: 'Đã đánh dấu tất cả là đã đọc.', data: null });
}

// ── Audit Logs (Read-only for everyone; never deletable via API) ──────────

export function listAuditLogs(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let items = db.auditLogs.filter((l) => l.ownerId === userId);
  if (entityType) items = items.filter((l) => l.entityType === entityType);
  if (search) {
    items = items.filter(
      (l) =>
        l.summary.toLowerCase().includes(search) ||
        l.actorName.toLowerCase().includes(search) ||
        l.action.toLowerCase().includes(search),
    );
  }
  res.status(200).json({ success: true, data: items.slice(0, 200) });
}

// ── System Settings ────────────────────────────────────────────────────────

const settingsSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  taxCode: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(260).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().email('Email công ty không hợp lệ.').or(z.literal('')).optional().default(''),
  website: z.string().trim().max(160).optional().default(''),
  bankAccount: z.string().trim().max(80).optional().default(''),
  bankName: z.string().trim().max(120).optional().default(''),
  dossierPrefix: z.string().trim().min(1).max(10).default('HS'),
  quotePrefix: z.string().trim().min(1).max(10).default('BG'),
  defaultRatePerWordVnd: z.number().min(0).max(10_000_000).default(900),
  defaultVatPercent: z.number().min(0).max(25).default(8),
  quoteValidDays: z.number().int().min(1).max(180).default(14),
  defaultTurnaroundDays: z.number().int().min(1).max(90).default(3),
  termsNote: z.string().trim().max(1200).optional().default(''),
});

function defaultSettings(userId: string): CompanySettings {
  return {
    id: `settings-${userId}`,
    ownerId: userId,
    companyName: 'Công ty Dịch thuật DịchHồSơ',
    taxCode: '',
    address: '',
    phone: '',
    email: '',
    website: '',
    bankAccount: '',
    bankName: '',
    dossierPrefix: 'HS',
    quotePrefix: 'BG',
    defaultRatePerWordVnd: 900,
    defaultVatPercent: 8,
    quoteValidDays: 14,
    defaultTurnaroundDays: 3,
    termsNote: 'Báo giá có hiệu lực theo thời hạn ghi trên phiếu. Thanh toán chuyển khoản hoặc tiền mặt khi xác nhận dịch vụ.',
    updatedAt: new Date().toISOString(),
  };
}

export function getCompanySettings(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const found = db.settings.find((s) => s.ownerId === userId);
  res.status(200).json({ success: true, data: found ?? defaultSettings(userId) });
}

export function updateCompanySettings(req: AuthenticatedRequest, res: Response): void {
  const input = settingsSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  let existing = db.settings.find((s) => s.ownerId === userId);
  const now = new Date().toISOString();
  if (!existing) {
    existing = { ...defaultSettings(userId), ...input, updatedAt: now };
    db.settings.push(existing);
  } else {
    Object.assign(existing, input, { updatedAt: now });
  }
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'update',
    entityType: 'settings',
    entityId: existing.id,
    summary: `Cập nhật cài đặt hệ thống (${existing.companyName})`,
  });
  res.status(200).json({ success: true, message: 'Đã lưu cài đặt hệ thống.', data: existing });
}
