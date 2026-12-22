import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';

const LOCAL_APK_PATH = path.resolve(process.cwd(), 'public', 'downloads', 'dichhoso.apk');
const APK_FILE_NAME = 'DichHoSo.apk';

function getValidExternalApkUrl(): string | null {
  const raw = process.env.APK_DOWNLOAD_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getAndroidAppInfo(_req: Request, res: Response): void {
  const externalUrl = getValidExternalApkUrl();
  if (externalUrl) {
    res.status(200).json({
      success: true,
      data: {
        available: true,
        source: 'external',
        downloadUrl: '/api/app/download/android.apk',
        fileName: APK_FILE_NAME,
        sizeBytes: null,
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
    },
  });
}

export function downloadAndroidApk(_req: Request, res: Response): void {
  const externalUrl = getValidExternalApkUrl();
  if (externalUrl) {
    res.redirect(302, externalUrl);
    return;
  }

  if (fs.existsSync(LOCAL_APK_PATH)) {
    try {
      const stat = fs.statSync(LOCAL_APK_PATH);
      if (stat.isFile() && stat.size > 0) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', `attachment; filename="${APK_FILE_NAME}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.sendFile(LOCAL_APK_PATH);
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
