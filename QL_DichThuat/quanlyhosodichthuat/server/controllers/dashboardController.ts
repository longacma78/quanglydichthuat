import type { Response } from 'express';
import { getDb } from '../config/database.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { countWords } from '../models/linguisticEngine.ts';

const STATUS_LABELS: Record<string, string> = {
  draft: 'Bản nháp',
  pending: 'Chờ dịch',
  in_progress: 'Đang dịch',
  review: 'Chờ duyệt',
  approved: 'Đã duyệt',
  archived: 'Lưu trữ',
};

const DOMAIN_LABELS: Record<string, string> = {
  legal: 'Pháp lý',
  technical: 'Kỹ thuật',
  medical: 'Y tế',
  ui_ux: 'Giao diện UI',
  academic: 'Học thuật',
  marketing: 'Truyền thông',
  business: 'Kinh doanh',
};

export function getDashboard(req: AuthenticatedRequest, res: Response): void {
  const db = getDb();
  const userId = req.user!.id;

  const dossiers = db.dossiers.filter((d) => d.ownerId === userId);
  const languages = db.languages.filter((l) => l.ownerId === userId);
  const constraints = db.constraints.filter((c) => c.ownerId === userId);
  const versions = db.versions.filter((v) => v.ownerId === userId);

  const langMap = new Map(languages.map((l) => [l.id, l]));

  const totalSourceWords = dossiers.reduce((sum, d) => sum + countWords(d.sourceText), 0);
  const totalEstimatedHours = dossiers.reduce((sum, d) => {
    const latest = db.analyses
      .filter((a) => a.dossierId === d.id && a.ownerId === userId)
      .sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt))[0];
    return sum + (latest?.estimatedHours ?? 0);
  }, 0);

  const activeViolationCount = dossiers.reduce((sum, d) => {
    const activeVersion = versions.find((v) => v.id === d.activeVersionId);
    return sum + (activeVersion?.violationCount ?? 0);
  }, 0);

  const approvedCount = dossiers.filter((d) => d.status === 'approved').length;
  const urgentCount = dossiers.filter(
    (d) => d.priority === 'urgent' && d.status !== 'approved' && d.status !== 'archived',
  ).length;
  const activeCount = dossiers.filter((d) =>
    ['pending', 'in_progress', 'review'].includes(d.status),
  ).length;

  const statusCounts = new Map<string, number>();
  const domainWordCounts = new Map<string, number>();
  const pairCounts = new Map<string, number>();

  for (const d of dossiers) {
    statusCounts.set(d.status, (statusCounts.get(d.status) ?? 0) + 1);
    domainWordCounts.set(
      d.domain,
      (domainWordCounts.get(d.domain) ?? 0) + countWords(d.sourceText),
    );
    const sCode = langMap.get(d.sourceLangId)?.code.toUpperCase() ?? '?';
    const tCode = langMap.get(d.targetLangId)?.code.toUpperCase() ?? '?';
    const pairKey = `${sCode} → ${tCode}`;
    pairCounts.set(pairKey, (pairCounts.get(pairKey) ?? 0) + 1);
  }

  const byStatus = ['draft', 'pending', 'in_progress', 'review', 'approved', 'archived']
    .map((key) => ({
      status: key,
      label: STATUS_LABELS[key],
      count: statusCounts.get(key) ?? 0,
    }))
    .filter((item) => item.count > 0 || ['pending', 'in_progress', 'review', 'approved'].includes(item.status));

  const byDomain = Array.from(domainWordCounts.entries())
    .map(([domain, words]) => ({
      domain,
      label: DOMAIN_LABELS[domain] ?? domain,
      words,
    }))
    .sort((a, b) => b.words - a.words);

  const byLanguagePair = Array.from(pairCounts.entries())
    .map(([pair, count]) => ({ pair, count }))
    .sort((a, b) => b.count - a.count);

  // 7-day version activity computed from real timestamps
  const activity7Days: Array<{ date: string; label: string; versions: number; words: number }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date();
    dt.setHours(0, 0, 0, 0);
    dt.setDate(dt.getDate() - i);
    const isoDay = dt.toISOString().slice(0, 10);
    const label = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(dt);
    const dayVersions = versions.filter((v) => v.createdAt.slice(0, 10) === isoDay);
    activity7Days.push({
      date: isoDay,
      label,
      versions: dayVersions.length,
      words: dayVersions.reduce((s, v) => s + v.wordCount, 0),
    });
  }

  const flaggedDossiers = dossiers
    .map((d) => {
      const activeVersion = versions.find((v) => v.id === d.activeVersionId);
      if (!activeVersion || activeVersion.violationCount === 0) return null;
      const topIssue = activeVersion.violations.find((v) => !v.passed && v.severity !== 'info');
      return {
        id: d.id,
        code: d.code,
        title: d.title,
        versionNumber: activeVersion.versionNumber,
        violationCount: activeVersion.violationCount,
        topMessage: topIssue?.message ?? 'Cần rà soát quy tắc hạn chế.',
        topTitle: topIssue?.title ?? 'Quy tắc hạn chế',
        pairLabel: `${langMap.get(d.sourceLangId)?.code.toUpperCase() ?? '?'} → ${langMap.get(d.targetLangId)?.code.toUpperCase() ?? '?'}`,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.violationCount - a.violationCount);

  const upcomingDeadlines = [...dossiers]
    .filter((d) => d.status !== 'approved' && d.status !== 'archived')
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 6)
    .map((d) => ({
      id: d.id,
      code: d.code,
      title: d.title,
      priority: d.priority,
      status: d.status,
      deadline: d.deadline,
      pairLabel: `${langMap.get(d.sourceLangId)?.code.toUpperCase() ?? '?'} → ${langMap.get(d.targetLangId)?.code.toUpperCase() ?? '?'}`,
    }));

  const recentVersions = [...versions]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6)
    .map((v) => {
      const dossier = dossiers.find((d) => d.id === v.dossierId);
      return {
        id: v.id,
        dossierId: v.dossierId,
        dossierCode: dossier?.code ?? '',
        dossierTitle: dossier?.title ?? '',
        versionNumber: v.versionNumber,
        status: v.status,
        authorName: v.authorName,
        violationCount: v.violationCount,
        changeNote: v.changeNote,
        createdAt: v.createdAt,
      };
    });

  const REQUEST_STATUS_LABELS: Record<string, string> = {
    new: 'Chờ tiếp nhận',
    reviewing: 'Đang xem xét',
    quoted: 'Đã báo giá',
    converted: 'Đã chuyển hồ sơ',
    rejected: 'Từ chối',
  };

  const allRequests = db.clientRequests;
  const newRequestsCount = allRequests.filter((r) => r.status === 'new').length;
  const reviewingRequestsCount = allRequests.filter((r) => r.status === 'reviewing').length;
  const quotedRequestsCount = allRequests.filter((r) => r.status === 'quoted').length;
  const convertedRequestsCount = allRequests.filter((r) => r.status === 'converted').length;
  const rejectedRequestsCount = allRequests.filter((r) => r.status === 'rejected').length;
  const pendingRequestsCount = newRequestsCount + reviewingRequestsCount;
  const repliedRequestsCount = allRequests.filter((r) => r.managerReply.trim().length > 0).length;
  const totalEstimatedRevenueVnd = allRequests
    .filter((r) => r.status !== 'rejected')
    .reduce((sum, r) => sum + (r.estimatedFeeVnd || 0), 0);
  const conversionRatePct =
    allRequests.length > 0
      ? Math.round((convertedRequestsCount / allRequests.length) * 100)
      : 0;

  const requestsByStatus = ['new', 'reviewing', 'quoted', 'converted', 'rejected'].map((key) => ({
    status: key,
    label: REQUEST_STATUS_LABELS[key],
    count: allRequests.filter((r) => r.status === key).length,
  }));

  const recentRequests = [...allRequests]
    .sort((a, b) => {
      const aOpen = a.status === 'new' || a.status === 'reviewing' ? 0 : 1;
      const bOpen = b.status === 'new' || b.status === 'reviewing' ? 0 : 1;
      if (aOpen !== bOpen) return aOpen - bOpen;
      return b.createdAt.localeCompare(a.createdAt);
    })
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      trackingCode: r.trackingCode,
      title: r.title,
      customerName: r.customerName,
      organization: r.organization,
      status: r.status,
      priority: r.priority,
      pairLabel: `${r.sourceLangCode.toUpperCase()} → ${r.targetLangCode.toUpperCase()}`,
      wordCount: r.wordCount,
      estimatedFeeVnd: r.estimatedFeeVnd,
      hasReply: r.managerReply.trim().length > 0,
      deadline: r.deadline,
      createdAt: r.createdAt,
    }));

  res.status(200).json({
    success: true,
    data: {
      summary: {
        totalDossiers: dossiers.length,
        activeCount,
        approvedCount,
        urgentCount,
        totalLanguages: languages.length,
        totalVersions: versions.length,
        totalConstraints: constraints.filter((c) => c.isActive).length,
        totalSourceWords,
        totalEstimatedHours: Number(totalEstimatedHours.toFixed(1)),
        activeViolationCount,
        flaggedDossierCount: flaggedDossiers.length,
        pendingRequestsCount,
        totalRequests: allRequests.length,
        newRequestsCount,
        reviewingRequestsCount,
        quotedRequestsCount,
        convertedRequestsCount,
        rejectedRequestsCount,
        repliedRequestsCount,
        totalEstimatedRevenueVnd,
        conversionRatePct,
      },
      charts: {
        byStatus,
        byDomain,
        byLanguagePair,
        activity7Days,
        requestsByStatus,
      },
      flaggedDossiers,
      upcomingDeadlines,
      recentVersions,
      recentRequests,
    },
  });
}
