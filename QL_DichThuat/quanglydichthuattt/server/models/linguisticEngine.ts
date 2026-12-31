import crypto from 'crypto';
import type {
  AnalysisRecord,
  Constraint,
  ConstraintViolation,
  Dossier,
} from './types.ts';

function isCjkChar(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return (
    (code >= 0x3040 && code <= 0x30ff) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af)
  );
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;

  let cjkCount = 0;
  let nonCjkBuffer = '';
  for (const ch of trimmed) {
    if (isCjkChar(ch)) {
      cjkCount += 1;
      nonCjkBuffer += ' ';
    } else {
      nonCjkBuffer += ch;
    }
  }
  const spaceTokens = nonCjkBuffer
    .trim()
    .split(/\s+/)
    .filter((token) => /[a-zA-Z0-9À-ỹ]/.test(token));
  return spaceTokens.length + cjkCount;
}

export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const parts = trimmed
    .split(/[.!?。！？\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Math.max(1, parts.length);
}

export function countParagraphs(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean).length || 1;
}

export function extractPlaceholders(text: string): string[] {
  const matches = new Set<string>();
  const regex = /\{\{[^}]+\}\}|\{[a-zA-Z_][a-zA-Z0-9_]*\}|%[sd]/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    matches.add(m[0]);
  }
  return Array.from(matches);
}

export function evaluateConstraints(
  sourceText: string,
  translatedText: string,
  constraints: Constraint[],
): ConstraintViolation[] {
  const sourcePlaceholders = extractPlaceholders(sourceText);
  const lowerTarget = translatedText.toLowerCase();

  return constraints
    .filter((c) => c.isActive)
    .map((constraint): ConstraintViolation => {
      switch (constraint.type) {
        case 'max_chars': {
          const limit = Number.parseInt(constraint.value, 10);
          const actual = translatedText.length;
          if (!Number.isFinite(limit) || limit <= 0) {
            return {
              constraintId: constraint.id,
              title: constraint.title,
              type: constraint.type,
              severity: constraint.severity,
              passed: true,
              message: 'Giới hạn ký tự chưa đặt số hợp lệ.',
            };
          }
          const passed = actual <= limit;
          return {
            constraintId: constraint.id,
            title: constraint.title,
            type: constraint.type,
            severity: constraint.severity,
            passed,
            message: passed
              ? `Đạt yêu cầu (${actual}/${limit} ký tự).`
              : `Vượt quá giới hạn ${actual - limit} ký tự (${actual}/${limit}).`,
          };
        }
        case 'max_line_length': {
          const limit = Number.parseInt(constraint.value, 10);
          const lines = translatedText.split(/\r?\n/);
          const longest = lines.reduce((max, line) => Math.max(max, line.length), 0);
          if (!Number.isFinite(limit) || limit <= 0) {
            return {
              constraintId: constraint.id,
              title: constraint.title,
              type: constraint.type,
              severity: constraint.severity,
              passed: true,
              message: 'Giới hạn độ dài dòng chưa đặt số hợp lệ.',
            };
          }
          const passed = longest <= limit;
          const offendingLine = lines.findIndex((line) => line.length > limit) + 1;
          return {
            constraintId: constraint.id,
            title: constraint.title,
            type: constraint.type,
            severity: constraint.severity,
            passed,
            message: passed
              ? `Mọi dòng đều trong ngưỡng ${limit} ký tự.`
              : `Dòng ${offendingLine} dài ${longest} ký tự (tối đa ${limit}).`,
          };
        }
        case 'forbidden_term': {
          const terms = constraint.value
            .split(/[,;|]/)
            .map((t) => t.trim())
            .filter(Boolean);
          const found = terms.filter((t) => lowerTarget.includes(t.toLowerCase()));
          const passed = found.length === 0;
          return {
            constraintId: constraint.id,
            title: constraint.title,
            type: constraint.type,
            severity: constraint.severity,
            passed,
            message: passed
              ? 'Không chứa từ bị cấm.'
              : `Phát hiện từ bị cấm: ${found.join(', ')}.`,
          };
        }
        case 'required_term': {
          const terms = constraint.value
            .split(/[,;|]/)
            .map((t) => t.trim())
            .filter(Boolean);
          const missing = terms.filter((t) => !lowerTarget.includes(t.toLowerCase()));
          const passed = translatedText.trim().length > 0 && missing.length === 0;
          return {
            constraintId: constraint.id,
            title: constraint.title,
            type: constraint.type,
            severity: constraint.severity,
            passed,
            message: !translatedText.trim()
              ? 'Chưa có nội dung bản dịch để kiểm tra thuật ngữ bắt buộc.'
              : passed
                ? 'Đã sử dụng đầy đủ thuật ngữ bắt buộc.'
                : `Thiếu thuật ngữ bắt buộc: ${missing.join(', ')}.`,
          };
        }
        case 'preserve_placeholders': {
          if (sourcePlaceholders.length === 0) {
            return {
              constraintId: constraint.id,
              title: constraint.title,
              type: constraint.type,
              severity: constraint.severity,
              passed: true,
              message: 'Văn bản gốc không có biến giữ chỗ.',
            };
          }
          const missing = sourcePlaceholders.filter((ph) => !translatedText.includes(ph));
          const passed = missing.length === 0;
          return {
            constraintId: constraint.id,
            title: constraint.title,
            type: constraint.type,
            severity: constraint.severity,
            passed,
            message: passed
              ? `Bảo toàn đầy đủ ${sourcePlaceholders.length} biến giữ chỗ.`
              : `Thiếu hoặc sai biến giữ chỗ: ${missing.join(', ')}.`,
          };
        }
        case 'tone':
        case 'custom':
        default: {
          return {
            constraintId: constraint.id,
            title: constraint.title,
            type: constraint.type,
            severity: constraint.severity,
            passed: translatedText.trim().length > 0,
            message: translatedText.trim().length > 0
              ? `Cần rà soát thủ công quy tắc: ${constraint.value || constraint.title}.`
              : 'Chưa có bản dịch để đối chiếu quy tắc phong cách.',
          };
        }
      }
    });
}

export function buildAnalysisRecord(
  dossier: Dossier,
  translatedText: string,
  versionId: string | null,
  constraints: Constraint[],
): AnalysisRecord {
  const sourceWords = countWords(dossier.sourceText);
  const sourceChars = dossier.sourceText.length;
  const sourceSentences = countSentences(dossier.sourceText);
  const sourceParagraphs = countParagraphs(dossier.sourceText);

  const rawTokens = dossier.sourceText
    .trim()
    .split(/\s+/)
    .filter((t) => /[a-zA-ZÀ-ỹ]/.test(t));
  const avgWordLength = rawTokens.length
    ? Number(
        (
          rawTokens.reduce((sum, token) => sum + token.replace(/[^\p{L}]/gu, '').length, 0) /
          rawTokens.length
        ).toFixed(1),
      )
    : 0;
  const avgWordsPerSentence = Number((sourceWords / Math.max(1, sourceSentences)).toFixed(1));
  const readingTimeMinutes = Math.max(1, Math.ceil(sourceWords / 200));

  let complexityLevel: AnalysisRecord['complexityLevel'] = 'basic';
  if (
    dossier.domain === 'legal' ||
    dossier.domain === 'medical' ||
    avgWordsPerSentence >= 24 ||
    avgWordLength >= 6.4
  ) {
    complexityLevel = 'specialized';
  } else if (
    dossier.domain === 'technical' ||
    dossier.domain === 'academic' ||
    avgWordsPerSentence >= 18
  ) {
    complexityLevel = 'advanced';
  } else if (avgWordsPerSentence >= 12 || sourceWords >= 120) {
    complexityLevel = 'intermediate';
  }

  const speedWordsPerHour =
    complexityLevel === 'specialized'
      ? 220
      : complexityLevel === 'advanced'
        ? 280
        : complexityLevel === 'intermediate'
          ? 350
          : 450;
  const estimatedHours = Number(Math.max(0.25, sourceWords / speedWordsPerHour).toFixed(2));

  const detectedPlaceholders = extractPlaceholders(dossier.sourceText);
  const targetWords = countWords(translatedText);
  const targetChars = translatedText.length;
  const lengthRatio = sourceChars > 0 ? Number((targetChars / sourceChars).toFixed(2)) : 0;

  const violations = evaluateConstraints(dossier.sourceText, translatedText, constraints);
  const compliancePassedCount = violations.filter((v) => v.passed).length;

  const terminologyNotes: string[] = [];
  if (detectedPlaceholders.length > 0) {
    terminologyNotes.push(
      `Phát hiện ${detectedPlaceholders.length} biến kỹ thuật cần giữ nguyên: ${detectedPlaceholders.join(', ')}.`,
    );
  }
  if (avgWordsPerSentence > 25) {
    terminologyNotes.push(
      `Câu trung bình khá dài (${avgWordsPerSentence} từ/câu), nên cân nhắc tách ý khi chuyển ngữ sang tiếng Việt tự nhiên.`,
    );
  }
  if (lengthRatio > 1.35) {
    terminologyNotes.push(
      `Bản dịch dài hơn bản gốc ${Math.round((lengthRatio - 1) * 100)}%, chú ý giới hạn hiển thị UI/bố cục.`,
    );
  } else if (lengthRatio > 0 && lengthRatio < 0.7) {
    terminologyNotes.push(
      `Bản dịch ngắn hơn bản gốc ${Math.round((1 - lengthRatio) * 100)}%, cần kiểm tra nguy cơ lược bỏ ý.`,
    );
  }
  const uppercaseAcronyms = Array.from(
    new Set(dossier.sourceText.match(/\b[A-Z]{2,6}\b/g) ?? []),
  ).slice(0, 8);
  if (uppercaseAcronyms.length > 0) {
    terminologyNotes.push(
      `Từ viết tắt chuyên ngành xuất hiện trong nguồn: ${uppercaseAcronyms.join(', ')}.`,
    );
  }
  if (terminologyNotes.length === 0) {
    terminologyNotes.push('Cấu trúc câu cân đối, chưa phát hiện rủi ro giãn dòng hoặc thuật ngữ đặc biệt.');
  }

  return {
    id: crypto.randomUUID(),
    ownerId: dossier.ownerId,
    dossierId: dossier.id,
    versionId,
    sourceWordCount: sourceWords,
    sourceCharCount: sourceChars,
    sourceSentenceCount: sourceSentences,
    sourceParagraphCount: sourceParagraphs,
    avgWordsPerSentence,
    avgWordLength,
    readingTimeMinutes,
    complexityLevel,
    estimatedHours,
    detectedPlaceholders,
    targetWordCount: targetWords,
    targetCharCount: targetChars,
    lengthRatio,
    compliancePassedCount,
    complianceTotalCount: violations.length,
    violations,
    terminologyNotes,
    analyzedAt: new Date().toISOString(),
  };
}

export interface DiffLine {
  type: 'same' | 'removed' | 'added';
  text: string;
}

export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split(/\r?\n/);
  const b = newText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i] });
      i += 1;
    } else {
      result.push({ type: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    result.push({ type: 'removed', text: a[i] });
    i += 1;
  }
  while (j < n) {
    result.push({ type: 'added', text: b[j] });
    j += 1;
  }
  return result;
}
