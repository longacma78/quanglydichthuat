import fs from 'fs';
import path from 'path';
import type { Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { recordAuditLog } from '../utils/audit.ts';

const DOWNLOADS_DIR = path.resolve(process.cwd(), 'public', 'downloads');
const LOCAL_APK_PATH = path.join(DOWNLOADS_DIR, 'dichhoso.apk');
const APK_FILE_NAME = 'DichHoSo.apk';
const MAX_APK_BYTES = 150 * 1024 * 1024; // 150 MB

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower === '169.254.169.254' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc00:') ||
    lower.startsWith('fd00:')
  ) {
    return true;
  }
  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function validateExternalApkUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isBlockedHost(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function getLocalApkStat(): fs.Stats | null {
  try {
    if (!fs.existsSync(LOCAL_APK_PATH)) return null;
    const stat = fs.statSync(LOCAL_APK_PATH);
    return stat.isFile() && stat.size > 0 ? stat : null;
  } catch {
    return null;
  }
}

function getConfiguredExternalUrl(): { url: string; source: 'env' | 'settings' } | null {
  const envUrl = validateExternalApkUrl(process.env.APK_DOWNLOAD_URL);
  if (envUrl) return { url: envUrl, source: 'env' };

  const db = getDb();
  for (const s of db.settings) {
    const settingsUrl = validateExternalApkUrl(s.apkDownloadUrl);
    if (settingsUrl) return { url: settingsUrl, source: 'settings' };
  }
  return null;
}

async function fetchExternalSizeBytes(url: string): Promise<number | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const len = resp.headers.get('content-length');
    if (!len) return null;
    const parsed = Number.parseInt(len, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getAndroidAppInfo(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const localStat = getLocalApkStat();
  if (localStat) {
    res.status(200).json({
      success: true,
      data: {
        available: true,
        source: 'local',
        downloadUrl: '/api/app/download/android.apk',
        fileName: APK_FILE_NAME,
        sizeBytes: localStat.size,
        updatedAt: localStat.mtime.toISOString(),
        externalUrl: null,
      },
    });
    return;
  }

  const external = getConfiguredExternalUrl();
  if (external) {
    const sizeBytes = await fetchExternalSizeBytes(external.url);
    res.status(200).json({
      success: true,
      data: {
        available: true,
        source: 'external',
        downloadUrl: '/api/app/download/android.apk',
        fileName: APK_FILE_NAME,
        sizeBytes,
        updatedAt: null,
        externalUrl: external.url,
      },
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      available: false,
      source: null,
      downloadUrl: null,
      fileName: APK_FILE_NAME,
      sizeBytes: null,
      updatedAt: null,
      externalUrl: null,
    },
  });
}

export async function downloadAndroidApk(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const localStat = getLocalApkStat();
  if (localStat) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${APK_FILE_NAME}"`);
    res.setHeader('Content-Length', String(localStat.size));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    const stream = fs.createReadStream(LOCAL_APK_PATH);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          code: 'APK_READ_ERROR',
          message: 'Lỗi đọc tệp APK trên máy chủ.',
        });
      } else {
        res.end();
      }
    });
    stream.pipe(res);
    return;
  }

  const external = getConfiguredExternalUrl();
  if (external) {
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });
    try {
      const upstream = await fetch(external.url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!upstream.ok || !upstream.body) {
        res.redirect(302, external.url);
        return;
      }
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${APK_FILE_NAME}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      const contentLength = upstream.headers.get('content-length');
      if (contentLength && /^\d+$/.test(contentLength)) {
        res.setHeader('Content-Length', contentLength);
      }

      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done || res.destroyed) break;
        res.write(Buffer.from(value));
      }
      if (!res.writableEnded) {
        res.end();
      }
      return;
    } catch {
      if (!res.headersSent && !res.destroyed) {
        res.status(502).json({
          success: false,
          code: 'APK_UPSTREAM_FAILED',
          message: 'Không thể tải tệp APK từ máy chủ ngoài. Vui lòng thử lại sau.',
        });
      }
      return;
    }
  }

  res.status(404).json({
    success: false,
    code: 'APK_NOT_AVAILABLE',
    message:
      'Chưa có tệp cài đặt APK trên máy chủ. Quản trị viên có thể tải lên tệp .APK thật trong mục Cài đặt hệ thống hoặc cài ứng dụng web trực tiếp từ trình duyệt Chrome.',
  });
}

// Admin-only raw binary upload for real Android .APK files (validates ZIP/APK magic bytes).
export function uploadAndroidApk(req: AuthenticatedRequest, res: Response): void {
  const declaredLen = Number(req.headers['content-length'] || 0);
  if (declaredLen > MAX_APK_BYTES) {
    res.status(413).json({
      success: false,
      code: 'APK_TOO_LARGE',
      message: 'Tệp APK vượt quá giới hạn tối đa 150 MB.',
    });
    return;
  }

  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
  const tempPath = path.join(DOWNLOADS_DIR, `.upload-${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`);
  const writeStream = fs.createWriteStream(tempPath);

  let receivedBytes = 0;
  let headBytes = Buffer.alloc(0);
  let finished = false;

  const cleanup = () => {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Ignore cleanup errors
    }
  };

  const fail = (status: number, code: string, message: string) => {
    if (finished) return;
    finished = true;
    writeStream.destroy();
    cleanup();
    req.resume();
    if (!res.headersSent) {
      res.status(status).json({ success: false, code, message });
    }
  };

  req.on('data', (chunk: Buffer) => {
    if (finished) return;
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_APK_BYTES) {
      fail(413, 'APK_TOO_LARGE', 'Tệp APK vượt quá giới hạn tối đa 150 MB.');
      return;
    }
    if (headBytes.length < 4) {
      headBytes = Buffer.concat([headBytes, chunk.subarray(0, 4 - headBytes.length)]);
    }
    if (headBytes.length >= 4) {
      const isZip =
        headBytes[0] === 0x50 &&
        headBytes[1] === 0x4b &&
        headBytes[2] === 0x03 &&
        headBytes[3] === 0x04;
      if (!isZip) {
        fail(
          400,
          'INVALID_APK_SIGNATURE',
          'Tệp tải lên không phải định dạng .APK hợp lệ (thiếu cấu trúc gói Android ZIP/APK).',
        );
        return;
      }
    }
    writeStream.write(chunk);
  });

  req.on('aborted', () => {
    fail(400, 'UPLOAD_ABORTED', 'Quá trình tải lên tệp APK bị gián đoạn.');
  });

  req.on('error', () => {
    fail(500, 'UPLOAD_ERROR', 'Lỗi khi nhận tệp APK trên máy chủ.');
  });

  writeStream.on('error', () => {
    fail(500, 'WRITE_ERROR', 'Không thể lưu tệp APK trên máy chủ.');
  });

  req.on('end', () => {
    if (finished) return;
    if (receivedBytes < 22) {
      fail(400, 'EMPTY_APK', 'Tệp APK rỗng hoặc không hợp lệ.');
      return;
    }
    writeStream.end(() => {
      if (finished) return;
      finished = true;
      try {
        fs.renameSync(tempPath, LOCAL_APK_PATH);
        const stat = fs.statSync(LOCAL_APK_PATH);
        if (req.user) {
          recordAuditLog({
            ownerId: req.user.id,
            actor: req.user,
            action: 'upload',
            entityType: 'settings',
            entityId: 'android-apk',
            summary: `Tải lên tệp cài đặt ${APK_FILE_NAME} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`,
          });
        }
        res.status(200).json({
          success: true,
          message: `Đã tải lên ${APK_FILE_NAME} (${(stat.size / (1024 * 1024)).toFixed(2)} MB). Người dùng có thể tải ngay.`,
          data: {
            available: true,
            source: 'local',
            downloadUrl: '/api/app/download/android.apk',
            fileName: APK_FILE_NAME,
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
            externalUrl: null,
          },
        });
      } catch {
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            code: 'SAVE_FAILED',
            message: 'Không thể hoàn tất lưu tệp APK trên máy chủ.',
          });
        }
      }
    });
  });
}

const apkUrlSchema = z.object({
  url: z.string().trim().max(500),
});

export async function updateAndroidApkUrl(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { url } = apkUrlSchema.parse(req.body ?? {});
  const cleaned = url.trim();
  let validated: string | null = null;
  if (cleaned) {
    validated = validateExternalApkUrl(cleaned);
    if (!validated) {
      res.status(400).json({
        success: false,
        code: 'INVALID_APK_URL',
        message: 'Vui lòng nhập đường dẫn HTTPS/HTTP công khai hợp lệ (không dùng địa chỉ nội bộ).',
      });
      return;
    }
  }

  const db = getDb();
  const userId = req.user!.id;
  let existing = db.settings.find((s) => s.ownerId === userId);
  const now = new Date().toISOString();
  if (!existing) {
    existing = {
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
      termsNote: '',
      apkDownloadUrl: validated ?? '',
      updatedAt: now,
    };
    db.settings.push(existing);
  } else {
    existing.apkDownloadUrl = validated ?? '';
    existing.updatedAt = now;
  }
  saveDb();

  recordAuditLog({
    ownerId: userId,
    actor: req.user!,
    action: 'update',
    entityType: 'settings',
    entityId: 'android-apk-url',
    summary: validated
      ? 'Cập nhật liên kết tải tệp .APK ngoài'
      : 'Gỡ bỏ liên kết tải tệp .APK ngoài',
  });

  await getAndroidAppInfo(req, res);
}

export function deleteAndroidApk(req: AuthenticatedRequest, res: Response): void {
  try {
    if (fs.existsSync(LOCAL_APK_PATH)) {
      fs.unlinkSync(LOCAL_APK_PATH);
    }
  } catch {
    res.status(500).json({
      success: false,
      code: 'DELETE_APK_FAILED',
      message: 'Không thể xóa tệp APK trên máy chủ.',
    });
    return;
  }

  const db = getDb();
  let changed = false;
  for (const s of db.settings) {
    if (s.apkDownloadUrl) {
      s.apkDownloadUrl = '';
      s.updatedAt = new Date().toISOString();
      changed = true;
    }
  }
  if (changed) saveDb();

  if (req.user) {
    recordAuditLog({
      ownerId: req.user.id,
      actor: req.user,
      action: 'delete',
      entityType: 'settings',
      entityId: 'android-apk',
      summary: `Xóa tệp cài đặt ${APK_FILE_NAME} và gỡ liên kết ngoài`,
    });
  }

  res.status(200).json({
    success: true,
    message: 'Đã gỡ tệp APK khỏi máy chủ.',
    data: {
      available: false,
      source: null,
      downloadUrl: null,
      fileName: APK_FILE_NAME,
      sizeBytes: null,
      updatedAt: null,
      externalUrl: null,
    },
  });
}
