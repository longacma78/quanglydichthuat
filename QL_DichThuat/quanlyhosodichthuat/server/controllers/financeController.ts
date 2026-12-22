import crypto from 'crypto';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError, ensureStringParam } from '../middleware/errors.ts';
import type { FinanceTransaction } from '../models/types.ts';
import { nextSequentialCode, pushNotification, recordAuditLog } from '../utils/audit.ts';

const createTxSchema = z.object({
  kind: z.enum(['income', 'expense']),
  category: z.string().trim().min(2, 'Vui lòng nhập hạng mục.').max(80),
  amount: z.number().positive('Số tiền phải lớn hơn 0.').max(10_000_000_000),
  method: z.enum(['transfer', 'cash', 'card', 'other']).default('transfer'),
  referenceCode: z.string().trim().max(80).optional().default(''),
  dossierId: z.string().trim().nullable().optional().default(null),
  customerId: z.string().trim().nullable().optional().default(null),
  customerName: z.string().trim().max(140).optional().default(''),
  collaboratorId: z.string().trim().nullable().optional().default(null),
  collaboratorName: z.string().trim().max(140).optional().default(''),
  status: z.enum(['pending', 'confirmed']).default('confirmed'),
  occurredAt: z.string().trim().min(8).max(30),
  notes: z.string().trim().max(800).optional().default(''),
});

const adjustTxSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'adjusted']).optional(),
  notes: z.string().trim().min(3, 'Vui lòng ghi rõ lý do điều chỉnh.').max(800),
  amount: z.number().positive().max(10_000_000_000).optional(),
});

function csvCell(value: string | number): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function listTransactions(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const kind = typeof req.query.kind === 'string' ? req.query.kind : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  const all = db.transactions.filter((t) => t.ownerId === userId);
  const currentMonth = new Date().toISOString().slice(0, 7);

  const totalIncome = all
    .filter((t) => t.kind === 'income' && t.status !== 'pending')
    .reduce((s, t) => s + t.amount, 0);
  const monthIncome = all
    .filter((t) => t.kind === 'income' && t.status !== 'pending' && t.occurredAt.startsWith(currentMonth))
    .reduce((s, t) => s + t.amount, 0);
  const totalExpense = all
    .filter((t) => t.kind === 'expense' && t.status !== 'pending')
    .reduce((s, t) => s + t.amount, 0);
  const monthExpense = all
    .filter((t) => t.kind === 'expense' && t.status !== 'pending' && t.occurredAt.startsWith(currentMonth))
    .reduce((s, t) => s + t.amount, 0);

  const approvedQuoteTotal = db.quotes
    .filter((q) => q.ownerId === userId && (q.status === 'approved' || q.status === 'converted'))
    .reduce((s, q) => s + q.totalAmount, 0);
  const receivableDebt = Math.max(0, approvedQuoteTotal - totalIncome);

  let items = all;
  if (kind === 'income' || kind === 'expense') {
    items = items.filter((t) => t.kind === kind);
  }
  if (search) {
    items = items.filter(
      (t) =>
        t.code.toLowerCase().includes(search) ||
        t.category.toLowerCase().includes(search) ||
        t.customerName.toLowerCase().includes(search) ||
        t.collaboratorName.toLowerCase().includes(search) ||
        t.dossierCode.toLowerCase().includes(search) ||
        t.referenceCode.toLowerCase().includes(search),
    );
  }
  items.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt));

  res.status(200).json({
    success: true,
    data: {
      summary: {
        totalIncome,
        monthIncome,
        totalExpense,
        monthExpense,
        profit: totalIncome - totalExpense,
        receivableDebt,
        count: all.length,
      },
      items,
    },
  });
}

export function createTransaction(req: AuthenticatedRequest, res: Response): void {
  const input = createTxSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const now = new Date().toISOString();
  const prefix = input.kind === 'income' ? 'PT' : 'PC';
  const existingCodes = db.transactions.filter((t) => t.ownerId === userId).map((t) => t.code);

  const dossier = input.dossierId
    ? db.dossiers.find((d) => d.id === input.dossierId && d.ownerId === userId)
    : undefined;
  const customer = input.customerId
    ? db.customers.find((c) => c.id === input.customerId && c.ownerId === userId)
    : undefined;
  const collaborator = input.collaboratorId
    ? db.collaborators.find((c) => c.id === input.collaboratorId && c.ownerId === userId)
    : undefined;

  const tx: FinanceTransaction = {
    id: crypto.randomUUID(),
    ownerId: userId,
    code: nextSequentialCode(existingCodes, prefix),
    kind: input.kind,
    category: input.category,
    amount: Math.round(input.amount),
    method: input.method,
    referenceCode: input.referenceCode,
    dossierId: dossier?.id ?? null,
    dossierCode: dossier?.code ?? '',
    customerId: customer?.id ?? null,
    customerName: customer?.name || input.customerName || dossier?.clientName || '',
    collaboratorId: collaborator?.id ?? null,
    collaboratorName: collaborator?.name || input.collaboratorName || '',
    status: input.status,
    occurredAt: input.occurredAt,
    notes: input.notes,
    createdBy: req.user!.fullName,
    createdAt: now,
    updatedAt: now,
  };

  db.transactions.unshift(tx);
  saveDb();

  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'create',
    entityType: 'transaction',
    entityId: tx.id,
    summary: `${tx.kind === 'income' ? 'Lập phiếu thu' : 'Lập phiếu chi'} ${tx.code} (${tx.amount.toLocaleString('vi-VN')} đ)`,
  });
  if (tx.kind === 'income' && tx.status === 'confirmed') {
    pushNotification({
      ownerId: userId,
      type: 'finance',
      title: `Phiếu thu ${tx.code}: ${tx.amount.toLocaleString('vi-VN')} đ`,
      message: `${tx.customerName || tx.category}${tx.dossierCode ? ` · ${tx.dossierCode}` : ''}`,
      linkRoute: 'finance',
    });
  }

  res.status(201).json({
    success: true,
    message: tx.kind === 'income' ? 'Đã lập phiếu thu mới.' : 'Đã lập phiếu chi mới.',
    data: tx,
  });
}

export function adjustTransaction(req: AuthenticatedRequest, res: Response): void {
  const id = ensureStringParam(req.params.id, 'Mã giao dịch');
  const input = adjustTxSchema.parse(req.body);
  const db = getDb();
  const userId = req.user!.id;
  const tx = db.transactions.find((t) => t.id === id && t.ownerId === userId);
  if (!tx) {
    throw new AppError(404, 'TX_NOT_FOUND', 'Không tìm thấy giao dịch.');
  }

  const prevAmount = tx.amount;
  if (input.amount !== undefined) {
    tx.amount = Math.round(input.amount);
  }
  tx.status = input.status ?? (tx.status === 'confirmed' ? 'adjusted' : tx.status);
  tx.notes = `${tx.notes ? `${tx.notes}\n` : ''}[Điều chỉnh ${new Date().toLocaleDateString('vi-VN')} bởi ${req.user!.fullName}] ${input.notes}`;
  tx.updatedAt = new Date().toISOString();
  saveDb();

  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'adjust',
    entityType: 'transaction',
    entityId: tx.id,
    summary: `Điều chỉnh ${tx.code} (${prevAmount.toLocaleString('vi-VN')} → ${tx.amount.toLocaleString('vi-VN')} đ): ${input.notes}`,
  });

  res.status(200).json({ success: true, message: 'Đã ghi nhận điều chỉnh giao dịch.', data: tx });
}

export function exportFinanceCsv(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;
  const items = db.transactions
    .filter((t) => t.ownerId === userId)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

  const header = ['Mã phiếu', 'Loại', 'Hạng mục', 'Số tiền (VND)', 'Phương thức', 'Mã tham chiếu', 'Hồ sơ', 'Khách hàng / CTV', 'Trạng thái', 'Ngày giao dịch', 'Người lập', 'Ghi chú'];
  const lines = [
    header.map(csvCell).join(','),
    ...items.map((t) =>
      [
        t.code,
        t.kind === 'income' ? 'Thu' : 'Chi',
        t.category,
        t.amount,
        t.method,
        t.referenceCode,
        t.dossierCode,
        t.kind === 'income' ? t.customerName : t.collaboratorName || t.customerName,
        t.status,
        t.occurredAt,
        t.createdBy,
        t.notes,
      ]
        .map(csvCell)
        .join(','),
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="so-quy-dichhoso.csv"');
  res.status(200).send(`\uFEFF${lines.join('\n')}`);
}
