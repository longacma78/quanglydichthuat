import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import type { Customer } from '../models/types.ts';
import { nextSequentialCode, recordAuditLog } from '../utils/audit.ts';

const customerSchema = z.object({
  type: z.enum(['individual', 'company']).default('individual'),
  name: z.string().trim().min(2, 'Tên khách hàng phải có ít nhất 2 ký tự.').max(140),
  companyName: z.string().trim().max(180).optional().default(''),
  taxCode: z.string().trim().max(40).optional().default(''),
  representative: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().email('Email không hợp lệ.').or(z.literal('')).optional().default(''),
  address: z.string().trim().max(260).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  archived: z.boolean().optional().default(false),
});

export function listCustomers(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const type = typeof req.query.type === 'string' ? req.query.type : '';
  const showArchived = req.query.archived === '1' || req.query.archived === 'true';

  let items = db.customers.filter((c) => c.ownerId === userId);
  if (!showArchived) {
    items = items.filter((c) => !c.archived);
  }
  if (type === 'individual' || type === 'company') {
    items = items.filter((c) => c.type === type);
  }
  if (search) {
    items = items.filter(
      (c) =>
        c.name.toLowerCase().includes(search) ||
        c.companyName.toLowerCase().includes(search) ||
        c.code.toLowerCase().includes(search) ||
        c.email.toLowerCase().includes(search) ||
        c.phone.toLowerCase().includes(search) ||
        c.taxCode.toLowerCase().includes(search),
    );
  }

  const dossiers = db.dossiers.filter((d) => d.ownerId === userId);
  const quotes = db.quotes.filter((q) => q.ownerId === userId);
  const txs = db.transactions.filter((t) => t.ownerId === userId && t.kind === 'income');

  const enriched = items
    .map((c) => {
      const nameLower = c.name.toLowerCase();
      const companyLower = c.companyName.toLowerCase();
      const matchDossiers = dossiers.filter((d) => {
        const dn = d.clientName.toLowerCase();
        return dn && (dn === nameLower || (companyLower && dn === companyLower));
      });
      const matchQuotes = quotes.filter((q) => q.customerId === c.id || q.customerName.toLowerCase() === nameLower);
      const totalQuoted = matchQuotes
        .filter((q) => q.status === 'approved' || q.status === 'converted')
        .reduce((s, q) => s + q.totalAmount, 0);
      const totalPaid = txs
        .filter((t) => t.customerId === c.id || (t.customerName && t.customerName.toLowerCase() === nameLower))
        .reduce((s, t) => s + t.amount, 0);
      return {
        ...c,
        dossierCount: matchDossiers.length,
        quoteCount: matchQuotes.length,
        totalQuoted,
        totalPaid,
        debtAmount: Math.max(0, totalQuoted - totalPaid),
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  res.status(200).json({ success: true, data: enriched });
}

export function getCustomerDetail(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const id = ensureStringParam(req.params.id, 'Mã khách hàng');
  const customer = db.customers.find((c) => c.id === id && c.ownerId === userId);
  if (!customer) {
    throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Không tìm thấy khách hàng.');
  }
  const nameLower = customer.name.toLowerCase();
  const emailLower = customer.email.toLowerCase();
  const companyLower = customer.companyName.toLowerCase();

  const dossiers = db.dossiers
    .filter(
      (d) =>
        d.ownerId === userId &&
        d.clientName &&
        (d.clientName.toLowerCase() === nameLower || (companyLower && d.clientName.toLowerCase() === companyLower)),
    )
    .map((d) => ({ id: d.id, code: d.code, title: d.title, status: d.status, priority: d.priority, deadline: d.deadline }));

  const quotes = db.quotes
    .filter((q) => q.ownerId === userId && (q.customerId === customer.id || q.customerName.toLowerCase() === nameLower))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const transactions = db.transactions
    .filter((t) => t.ownerId === userId && (t.customerId === customer.id || t.customerName.toLowerCase() === nameLower))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

  const requests = db.clientRequests.filter(
    (r) =>
      (emailLower && r.customerEmail.toLowerCase() === emailLower) ||
      r.customerName.toLowerCase() === nameLower,
  );

  res.status(200).json({
    success: true,
    data: { customer, dossiers, quotes, transactions, requests },
  });
}

export function createCustomer(req: AuthenticatedRequest, res: Response): void {
  const input = customerSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  const existingCodes = db.customers.filter((c) => c.ownerId === userId).map((c) => c.code);

  const customer: Customer = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: nextSequentialCode(existingCodes, 'KH'),
    type: input.type,
    name: input.name,
    companyName: input.companyName,
    taxCode: input.taxCode,
    representative: input.representative,
    phone: input.phone,
    email: input.email,
    address: input.address,
    notes: input.notes,
    archived: input.archived,
    createdAt: now,
    updatedAt: now,
  };

  db.customers.unshift(customer);
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'customer',
    entityId: customer.id,
    summary: `Thêm khách hàng ${customer.code} — ${customer.name}`,
  });

  res.status(201).json({ success: true, message: 'Đã thêm khách hàng mới.', data: customer });
}

export function updateCustomer(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã khách hàng');
  const input = customerSchema.partial().parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const customer = db.customers.find((c) => c.id === id && c.ownerId === userId);
  if (!customer) {
    throw new AppError(404, 'CUSTOMER_NOT_FOUND', 'Không tìm thấy khách hàng.');
  }

  Object.assign(customer, input, { updatedAt: new Date().toISOString() });
  saveDb();
  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'update',
    entityType: 'customer',
    entityId: customer.id,
    summary: `${input.archived === true ? 'Lưu trữ' : 'Cập nhật'} khách hàng ${customer.code} — ${customer.name}`,
  });

  res.status(200).json({ success: true, message: 'Đã cập nhật khách hàng.', data: customer });
}

export function syncCustomersFromWorkspace(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  const existing = db.customers.filter((c) => c.ownerId === userId);
  const existingKeys = new Set(
    existing.map((c) => (c.email || c.name).trim().toLowerCase()),
  );
  const existingCodes = existing.map((c) => c.code);
  let added = 0;

  const tryAdd = (name: string, email: string, org: string, source: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const key = (email || cleanName).trim().toLowerCase();
    if (existingKeys.has(key)) return;
    const code = nextSequentialCode(existingCodes, 'KH');
    existingCodes.push(code);
    existingKeys.add(key);
    db.customers.unshift({
      id: crypto.randomUUID(),
      ownerId: userId,
      code,
      type: org.trim() ? 'company' : 'individual',
      name: cleanName,
      companyName: org.trim(),
      taxCode: '',
      representative: org.trim() ? cleanName : '',
      phone: '',
      email: email.trim(),
      address: '',
      notes: `Đồng bộ tự động từ ${source}`,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
    added += 1;
  };

  for (const r of db.clientRequests) {
    tryAdd(r.customerName, r.customerEmail, r.organization, `yêu cầu ${r.trackingCode}`);
  }
  for (const d of db.dossiers.filter((x) => x.ownerId === userId)) {
    tryAdd(d.clientName, '', '', `hồ sơ ${d.code}`);
  }

  if (added > 0) {
    saveDb();
    recordAuditLog({
      ownerId: userId,
      actor: req.user!,
      action: 'sync',
      entityType: 'customer',
      entityId: userId,
      summary: `Đồng bộ thêm ${added} khách hàng từ hồ sơ & yêu cầu hiện có`,
    });
  }

  res.status(200).json({
    success: true,
    message: added > 0 ? `Đã đồng bộ thêm ${added} khách hàng mới.` : 'Không có khách hàng mới để đồng bộ.',
    data: { added },
  });
}
