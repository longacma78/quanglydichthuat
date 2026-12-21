import { GoogleGenAI } from '@google/genai';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errors.ts';

const LANG_NAME_MAP: Record<string, string> = {
  auto: 'tự động nhận diện',
  vi: 'Tiếng Việt (Vietnamese)',
  en: 'Tiếng Anh (English)',
  ja: 'Tiếng Nhật (Japanese)',
  ko: 'Tiếng Hàn (Korean)',
  'zh-CN': 'Tiếng Trung giản thể (Simplified Chinese)',
  'zh-TW': 'Tiếng Trung phồn thể (Traditional Chinese)',
  fr: 'Tiếng Pháp (French)',
  de: 'Tiếng Đức (German)',
  es: 'Tiếng Tây Ban Nha (Spanish)',
  th: 'Tiếng Thái (Thai)',
  ru: 'Tiếng Nga (Russian)',
  it: 'Tiếng Ý (Italian)',
  pt: 'Tiếng Bồ Đào Nha (Portuguese)',
  id: 'Tiếng Indonesia (Indonesian)',
  ms: 'Tiếng Mã Lai (Malay)',
  ar: 'Tiếng Ả Rập (Arabic)',
  hi: 'Tiếng Hindi (Hindi)',
  nl: 'Tiếng Hà Lan (Dutch)',
};

const TONE_INSTRUCTION: Record<string, string> = {
  neutral: 'trung tính, tự nhiên, dễ hiểu, bám sát nghĩa gốc',
  formal: 'trang trọng, lịch sự, chuẩn mực hành chính/doanh nghiệp',
  informal: 'tự nhiên, thân thiện, gần gũi trong giao tiếp hằng ngày',
  technical: 'kỹ thuật/công nghệ chính xác, giữ nguyên thuật ngữ chuyên ngành quốc tế hoặc tên biến mã nguồn',
  legal: 'pháp lý chặt chẽ, chuẩn xác câu từ hợp đồng và điều khoản',
};

const translateSchema = z.object({
  sourceText: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập văn bản cần dịch.')
    .max(6000, 'Văn bản dịch nhanh tối đa 6.000 ký tự mỗi lượt.'),
  sourceLang: z.string().trim().min(1).max(20).default('auto'),
  targetLang: z.string().trim().min(1).max(20).refine((v) => v !== 'auto', {
    message: 'Vui lòng chọn ngôn ngữ đích cụ thể.',
  }),
  tone: z.enum(['neutral', 'formal', 'informal', 'technical', 'legal']).default('neutral'),
  constraintsNote: z.string().trim().max(1000).optional(),
});

let cachedClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      503,
      'TRANSLATE_API_UNAVAILABLE',
      'Dịch vụ dịch tự động chưa được cấu hình khóa API trên máy chủ (Settings > Secrets: GEMINI_API_KEY).',
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

// Simple in-memory rate limit (40 requests / 60s per IP)
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(key: string): void {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 40) {
    throw new AppError(
      429,
      'RATE_LIMITED',
      'Bạn gửi yêu cầu dịch quá nhanh. Vui lòng chờ vài giây rồi thử lại.',
    );
  }
  recent.push(now);
  rateBuckets.set(key, recent);
}

function extractUpstreamErrorMessage(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|INVALID_ARGUMENT/i.test(raw) && /key/i.test(raw)) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message: 'Khóa API dịch thuật không hợp lệ. Vui lòng kiểm tra GEMINI_API_KEY trong Settings > Secrets.',
    };
  }
  if (/PERMISSION_DENIED|403/i.test(raw)) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Khóa API hiện tại không có quyền sử dụng dịch vụ dịch. Vui lòng kiểm tra Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'Đã vượt hạn mức gọi API dịch thuật tạm thời. Vui lòng thử lại sau ít phút.',
    };
  }
  return {
    status: 502,
    code: 'TRANSLATE_UPSTREAM_ERROR',
    message: 'Không thể hoàn tất bản dịch từ máy chủ xử lý. Vui lòng thử lại sau.',
  };
}

function normalizeLangCode(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw.trim();
  const lower = cleaned.toLowerCase();
  if (lower.startsWith('vi')) return 'vi';
  if (lower.startsWith('en')) return 'en';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('ko')) return 'ko';
  if (lower.startsWith('zh-tw') || lower.startsWith('zh-hant')) return 'zh-TW';
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('fr')) return 'fr';
  if (lower.startsWith('de')) return 'de';
  if (lower.startsWith('es')) return 'es';
  if (lower.startsWith('th')) return 'th';
  if (lower.startsWith('ru')) return 'ru';
  if (lower.startsWith('it')) return 'it';
  if (lower.startsWith('pt')) return 'pt';
  if (lower.startsWith('id')) return 'id';
  if (lower.startsWith('ms')) return 'ms';
  if (lower.startsWith('ar')) return 'ar';
  if (lower.startsWith('hi')) return 'hi';
  if (lower.startsWith('nl')) return 'nl';
  return fallback;
}

export async function translateText(req: Request, res: Response): Promise<void> {
  const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
  checkRateLimit(clientKey);

  const parsed = translateSchema.parse(req.body ?? {});
  const { sourceText, sourceLang, targetLang, tone, constraintsNote } = parsed;

  if (sourceLang !== 'auto' && sourceLang === targetLang) {
    res.status(200).json({
      success: true,
      data: {
        translatedText: sourceText,
        detectedSourceLang: sourceLang,
        targetLang,
        tone,
        notes: ['Ngôn ngữ nguồn và đích trùng nhau, giữ nguyên nội dung gốc.'],
        translatedAt: new Date().toISOString(),
      },
    });
    return;
  }

  const ai = getGeminiClient();
  const sourceLabel = LANG_NAME_MAP[sourceLang] ?? sourceLang;
  const targetLabel = LANG_NAME_MAP[targetLang] ?? targetLang;
  const toneGuide = TONE_INSTRUCTION[tone] ?? TONE_INSTRUCTION.neutral;

  const systemInstruction = [
    'Bạn là biên dịch viên chuyên nghiệp.',
    `Hãy dịch văn bản từ ${sourceLabel} sang ${targetLabel} theo văn phong ${toneGuide}.`,
    'Giữ nguyên xuống dòng, cấu trúc đoạn văn, số liệu, tên riêng quốc tế và mọi biến giữ chỗ dạng {{var}} hoặc {var} hoặc %s.',
    constraintsNote ? `Yêu cầu hạn chế bổ sung cần tuân thủ: ${constraintsNote}` : '',
    'Chỉ trả về JSON hợp lệ đúng schema, không giải thích dài dòng bên ngoài JSON.',
  ]
    .filter(Boolean)
    .join(' ');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: sourceText,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            translatedText: {
              type: 'string',
              description: 'Bản dịch đầy đủ, giữ nguyên định dạng xuống dòng và biến giữ chỗ.',
            },
            detectedSourceLang: {
              type: 'string',
              description: 'Mã ngôn ngữ gốc phát hiện được (ví dụ: en, vi, ja, ko, zh-CN, fr, de, es, th, ru).',
            },
            notes: {
              type: 'array',
              items: { type: 'string' },
              description: 'Tối đa 2 lưu ý ngắn gọn bằng tiếng Việt về thuật ngữ hoặc ngữ cảnh nếu thực sự cần thiết; nếu không thì trả mảng rỗng.',
            },
          },
          required: ['translatedText', 'detectedSourceLang', 'notes'],
        },
      },
    });

    const rawText = interaction.output_text?.trim() || '';
    if (!rawText) {
      throw new AppError(502, 'EMPTY_TRANSLATION', 'Máy chủ dịch không trả về nội dung.');
    }

    let result: {
      translatedText?: string;
      detectedSourceLang?: string;
      notes?: string[];
    };
    try {
      result = JSON.parse(rawText) as typeof result;
    } catch {
      result = {
        translatedText: rawText,
        detectedSourceLang: sourceLang === 'auto' ? 'en' : sourceLang,
        notes: [],
      };
    }

    const translatedText = typeof result.translatedText === 'string' ? result.translatedText.trim() : '';
    if (!translatedText) {
      throw new AppError(502, 'EMPTY_TRANSLATION', 'Bản dịch trả về bị trống.');
    }

    const detectedSourceLang =
      sourceLang === 'auto'
        ? normalizeLangCode(result.detectedSourceLang, 'en')
        : sourceLang;

    const notes = Array.isArray(result.notes)
      ? result.notes
          .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
          .slice(0, 3)
      : [];

    res.status(200).json({
      success: true,
      data: {
        translatedText,
        detectedSourceLang,
        targetLang,
        tone,
        notes,
        translatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    console.error('Translation API error:', err);
    const mapped = extractUpstreamErrorMessage(err);
    throw new AppError(mapped.status, mapped.code, mapped.message);
  }
}
