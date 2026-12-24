import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';

const LOCAL_APK_PATH = path.resolve(process.cwd(), 'public', 'downloads', 'dichhoso.apk');
const APK_FILE_NAME = 'DichHoSo.apk';

function isBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower === '169.254.169.254' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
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

function getValidExternalApkUrl(): string | null {
  const raw = process.env.APK_DOWNLOAD_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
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

export async function getAndroidAppInfo(_req: Request, res: Response): Promise<void> {
  const externalUrl = getValidExternalApkUrl();
  if (externalUrl) {
    const sizeBytes = await fetchExternalSizeBytes(externalUrl);
    res.status(200).json({
      success: true,
      data: {
        available: true,
        source: 'external',
        downloadUrl: '/api/app/download/android.apk',
        fileName: APK_FILE_NAME,
        sizeBytes,
        updatedAt: null,
      },
    });
    return;
  }

  if (fs.existsSync(LOCAL_APK_PATH)) {
    try {
      const stat = fs.statSync(LOCAL_APK_PATH);
      if (stat.isFile() && stat.size > 0) {
        res.status(200).json({
          success: true,
          data: {
            available: true,
            source: 'local',
            downloadUrl: '/api/app/download/android.apk',
            fileName: APK_FILE_NAME,
            sizeBytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          },
        });
        return;
      }
    } catch {
      // Fall through to unavailable response
    }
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
    },
  });
}

export async function downloadAndroidApk(req: Request, res: Response): Promise<void> {
  const externalUrl = getValidExternalApkUrl();
  if (externalUrl) {
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });
    try {
      const upstream = await fetch(externalUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!upstream.ok || !upstream.body) {
        res.redirect(302, externalUrl);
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

  if (fs.existsSync(LOCAL_APK_PATH)) {
    try {
      const stat = fs.statSync(LOCAL_APK_PATH);
      if (stat.isFile() && stat.size > 0) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', `attachment; filename="${APK_FILE_NAME}"`);
        res.setHeader('Content-Length', String(stat.size));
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
    } catch {
      // Fall through to 404
    }
  }

  res.status(404).json({
    success: false,
    code: 'APK_NOT_AVAILABLE',
    message:
      'Chưa có tệp cài đặt APK trên máy chủ. Bạn có thể cài trực tiếp ứng dụng web lên màn hình chính điện thoại Android từ trình duyệt.',
  });
}
