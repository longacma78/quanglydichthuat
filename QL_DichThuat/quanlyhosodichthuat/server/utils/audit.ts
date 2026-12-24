import crypto from 'crypto';
import { getDb, saveDb } from '../config/database.ts';
import type { NotificationType, PublicUser } from '../models/types.ts';

export function recordAuditLog(params: {
  ownerId: string;
  actor: PublicUser;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): void {
  const db = getDb();
  db.auditLogs.unshift({
    id: crypto.randomUUID(),
    ownerId: params.ownerId,
    actorId: params.actor.id,
    actorName: params.actor.fullName,
    actorRole: params.actor.role,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    summary: params.summary,
    createdAt: new Date().toISOString(),
  });
  // Keep latest 500 audit records per owner to avoid unbounded JSON growth
  const ownerLogs = db.auditLogs.filter((l) => l.ownerId === params.ownerId);
  if (ownerLogs.length > 500) {
    const keepIds = new Set(ownerLogs.slice(0, 500).map((l) => l.id));
    db.auditLogs = db.auditLogs.filter((l) => l.ownerId !== params.ownerId || keepIds.has(l.id));
  }
  saveDb();
}

export function pushNotification(params: {
  ownerId: string;
  type: NotificationType;
  title: string;
  message: string;
  linkRoute: string;
}): void {
  const db = getDb();
  db.notifications.unshift({
    id: crypto.randomUUID(),
    ownerId: params.ownerId,
    type: params.type,
    title: params.title,
    message: params.message,
    linkRoute: params.linkRoute,
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  const ownerItems = db.notifications.filter((n) => n.ownerId === params.ownerId);
  if (ownerItems.length > 150) {
    const keepIds = new Set(ownerItems.slice(0, 150).map((n) => n.id));
    db.notifications = db.notifications.filter((n) => n.ownerId !== params.ownerId || keepIds.has(n.id));
  }
  saveDb();
}

export function nextSequentialCode(existingCodes: string[], prefix: string): string {
  const year = new Date().getFullYear();
  const base = `${prefix}-${year}-`;
  const used = new Set(existingCodes);
  let seq = 1;
  for (const code of existingCodes) {
    if (code.startsWith(base)) {
      const n = Number.parseInt(code.slice(base.length), 10);
      if (Number.isFinite(n) && n >= seq) seq = n + 1;
    }
  }
  while (used.has(`${base}${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `${base}${String(seq).padStart(3, '0')}`;
}
