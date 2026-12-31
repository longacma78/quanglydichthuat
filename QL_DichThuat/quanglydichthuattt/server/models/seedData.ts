import crypto from 'crypto';
import type {
  Constraint,
  Dossier,
  Language,
  TranslationVersion,
} from './types.ts';
import { buildAnalysisRecord, countWords, evaluateConstraints } from './linguisticEngine.ts';
import { getDb, saveDb } from '../config/database.ts';

function daysFromNow(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export function seedWorkspaceForOwner(ownerId: string, authorName: string): void {
  const db = getDb();

  const langVi: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'vi',
    name: 'Tiếng Việt',
    nativeName: 'Tiếng Việt',
    direction: 'ltr',
    defaultFormality: 'formal',
    scriptNote: 'Ưu tiên dấu câu chuẩn Việt và xưng hô nhất quán theo ngữ cảnh.',
    isSystemDefault: true,
    createdAt: hoursAgo(420),
    updatedAt: hoursAgo(420),
  };
  const langEn: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'en',
    name: 'Tiếng Anh',
    nativeName: 'English',
    direction: 'ltr',
    defaultFormality: 'neutral',
    scriptNote: 'Chuẩn Anh–Mỹ (en-US), giữ nguyên thuật ngữ kỹ thuật phổ biến.',
    isSystemDefault: true,
    createdAt: hoursAgo(420),
    updatedAt: hoursAgo(420),
  };
  const langJa: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'ja',
    name: 'Tiếng Nhật',
    nativeName: '日本語',
    direction: 'ltr',
    defaultFormality: 'formal',
    scriptNote: 'Chú ý kính ngữ (Keigo) trong thông báo khách hàng và tài liệu hợp đồng.',
    isSystemDefault: true,
    createdAt: hoursAgo(400),
    updatedAt: hoursAgo(400),
  };
  const langKo: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'ko',
    name: 'Tiếng Hàn',
    nativeName: '한국어',
    direction: 'ltr',
    defaultFormality: 'formal',
    scriptNote: 'Dùng thể trang trọng 합니다체 cho văn bản hành chính và báo cáo điều hành.',
    isSystemDefault: false,
    createdAt: hoursAgo(380),
    updatedAt: hoursAgo(380),
  };
  const langFr: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'fr',
    name: 'Tiếng Pháp',
    nativeName: 'Français',
    direction: 'ltr',
    defaultFormality: 'formal',
    scriptNote: 'Thêm khoảng trắng không ngắt trước dấu hai chấm và chấm phẩy.',
    isSystemDefault: false,
    createdAt: hoursAgo(340),
    updatedAt: hoursAgo(340),
  };
  const langZh: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'zh-CN',
    name: 'Tiếng Trung Giản Thể',
    nativeName: '简体中文',
    direction: 'ltr',
    defaultFormality: 'neutral',
    scriptNote: 'Tối ưu độ dài câu khi chuyển ngữ sang tiếng Việt để tránh giãn dòng UI.',
    isSystemDefault: false,
    createdAt: hoursAgo(310),
    updatedAt: hoursAgo(310),
  };
  const langDe: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'de',
    name: 'Tiếng Đức',
    nativeName: 'Deutsch',
    direction: 'ltr',
    defaultFormality: 'formal',
    scriptNote: 'Chú ý danh từ ghép dài trong tài liệu kỹ thuật cơ khí và tiêu chuẩn ISO.',
    isSystemDefault: false,
    createdAt: hoursAgo(260),
    updatedAt: hoursAgo(260),
  };
  const langEs: Language = {
    id: crypto.randomUUID(),
    ownerId,
    code: 'es',
    name: 'Tiếng Tây Ban Nha',
    nativeName: 'Español',
    direction: 'ltr',
    defaultFormality: 'neutral',
    scriptNote: 'Dùng dấu chấm hỏi/chấm than ngược đầu câu theo chuẩn Tây Ban Nha trung tính.',
    isSystemDefault: false,
    createdAt: hoursAgo(220),
    updatedAt: hoursAgo(220),
  };

  db.languages.push(langVi, langEn, langJa, langKo, langFr, langZh, langDe, langEs);

  const ids = Array.from({ length: 10 }, () => crypto.randomUUID());
  const [d1Id, d2Id, d3Id, d4Id, d5Id, d6Id, d7Id, d8Id, d9Id, d10Id] = ids;

  const dossiers: Dossier[] = [
    {
      id: d1Id,
      ownerId,
      code: 'HS-2026-001',
      title: 'Hợp đồng cấp phép phần mềm SaaS doanh nghiệp',
      domain: 'legal',
      sourceLangId: langEn.id,
      targetLangId: langVi.id,
      sourceText:
        'This Master Subscription Agreement governs access to the cloud platform for {{organization_name}}. The Customer shall not sublicense, reverse engineer, or disclose Confidential Information during the Term and for three (3) years thereafter.\n\nPayment obligations are due within thirty (30) calendar days of invoice date. Either party may terminate this Agreement upon written notice if the other party commits a material breach that remains uncured after fifteen (15) days.',
      targetSummary: 'Bản dịch pháp lý cần bám sát nghĩa vụ bảo mật và điều khoản chấm dứt hợp đồng.',
      notes: 'Pháp chế yêu cầu giữ nguyên các cụm định nghĩa viết hoa và thời hạn bằng số kèm chữ.',
      status: 'review',
      priority: 'urgent',
      deadline: daysFromNow(0),
      clientName: 'Công ty Cổ phần Hạ tầng Việt',
      activeVersionId: null,
      tags: ['pháp lý', 'SLA', 'hợp đồng'],
      createdAt: hoursAgo(144),
      updatedAt: hoursAgo(2),
    },
    {
      id: d2Id,
      ownerId,
      code: 'HS-2026-002',
      title: 'Chuỗi thông báo xác thực OTP ứng dụng di động',
      domain: 'ui_ux',
      sourceLangId: langEn.id,
      targetLangId: langVi.id,
      sourceText:
        'Your verification code is {{otp_code}}. It expires in {{minutes}} minutes.\nDo not share this code with anyone, including {{brand_name}} support staff.',
      targetSummary: 'Hiển thị gọn gàng trên màn hình Android 360dp và SMS tối đa 160 ký tự.',
      notes: 'Cần kiểm tra kỹ biến giữ chỗ trước khi xuất JSON cho bản build Expo.',
      status: 'in_progress',
      priority: 'urgent',
      deadline: daysFromNow(1),
      clientName: 'Nhóm Sản phẩm Di động',
      activeVersionId: null,
      tags: ['UI', 'OTP', 'Android'],
      createdAt: hoursAgo(118),
      updatedAt: hoursAgo(4),
    },
    {
      id: d3Id,
      ownerId,
      code: 'HS-2026-003',
      title: 'Hướng dẫn sử dụng máy đo huyết áp tại nhà',
      domain: 'medical',
      sourceLangId: langJa.id,
      targetLangId: langVi.id,
      sourceText:
        '測定前には5分間静かに座ってください。カフは心臓と同じ高さに巻き、測定中は会話や身体の動きを避けてください。\n異常値が表示された場合は、速やかにかかりつけの医師へご相談ください。',
      targetSummary: 'Hướng dẫn bệnh nhân sử dụng tại nhà, ưu tiên giọng điệu rõ ràng, dễ hiểu.',
      notes: 'Đã thống nhất thuật ngữ "vòng bít" (cuff) đồng bộ với bao bì sản phẩm.',
      status: 'approved',
      priority: 'medium',
      deadline: daysFromNow(9),
      clientName: 'Trung tâm Thiết bị Y tế Phương Nam',
      activeVersionId: null,
      tags: ['y tế', 'ISO', 'nhãn phụ'],
      createdAt: hoursAgo(190),
      updatedAt: hoursAgo(28),
    },
    {
      id: d4Id,
      ownerId,
      code: 'HS-2026-004',
      title: 'Đặc tả kỹ thuật REST API và xác thực JWT',
      domain: 'technical',
      sourceLangId: langEn.id,
      targetLangId: langVi.id,
      sourceText:
        'All protected endpoints require an Authorization Bearer token obtained from POST /api/auth/login. Requests missing a valid token receive HTTP 401 Unauthorized.\n\nRate limits are enforced per API key at 120 requests per minute. Error responses follow a uniform JSON envelope containing code, message, and requestId.',
      targetSummary: 'Tài liệu dành cho kỹ sư backend và nhóm phát triển React Native.',
      notes: 'Giữ nguyên đường dẫn endpoint, mã lỗi HTTP và tên trường JSON.',
      status: 'pending',
      priority: 'high',
      deadline: daysFromNow(3),
      clientName: 'Phòng Kỹ thuật Hệ thống',
      activeVersionId: null,
      tags: ['REST API', 'JSON', 'backend'],
      createdAt: hoursAgo(92),
      updatedAt: hoursAgo(11),
    },
    {
      id: d5Id,
      ownerId,
      code: 'HS-2026-005',
      title: 'Báo cáo thị trường bán lẻ Đông Nam Á quý IV',
      domain: 'business',
      sourceLangId: langKo.id,
      targetLangId: langVi.id,
      sourceText:
        '2026년 동남아시아 전자상거래 시장은 모바일 결제 확산과 물류 자동화에 힘입어 전년 대비 높은 성장세를 기록하고 있습니다.\n중소 판매자들은 다국어 고객 지원 체계를 구축하여 재구매율을 개선하고 있습니다.',
      targetSummary: 'Bản tin tổng hợp quý IV gửi ban điều hành dự án mở rộng.',
      notes: 'Đảm bảo thống nhất cách viết tỷ lệ phần trăm và tên khu vực.',
      status: 'in_progress',
      priority: 'high',
      deadline: daysFromNow(4),
      clientName: 'Khối Chiến lược Thị trường',
      activeVersionId: null,
      tags: ['thương mại', 'báo cáo', 'Q4'],
      createdAt: hoursAgo(105),
      updatedAt: hoursAgo(9),
    },
    {
      id: d6Id,
      ownerId,
      code: 'HS-2026-006',
      title: 'Giới thiệu triển lãm kiến trúc đương đại tại Hà Nội',
      domain: 'marketing',
      sourceLangId: langFr.id,
      targetLangId: langVi.id,
      sourceText:
        'Cette exposition réunit douze ateliers d’architecture qui explorent le dialogue entre matériaux locaux, lumière naturelle et patrimoine urbain à Hanoï.\nLe parcours invite le visiteur à redécouvrir la ville à travers des maquettes et des archives inédites.',
      targetSummary: 'Bài viết truyền thông đăng trên cổng thông tin và catalogue in màu.',
      notes: 'Giữ nhịp văn thanh lịch, hạn chế lạm dụng từ phô trương quảng cáo.',
      status: 'review',
      priority: 'medium',
      deadline: daysFromNow(6),
      clientName: 'Viện Giao lưu Văn hóa',
      activeVersionId: null,
      tags: ['triển lãm', 'catalogue', 'biên tập'],
      createdAt: hoursAgo(80),
      updatedAt: hoursAgo(15),
    },
    {
      id: d7Id,
      ownerId,
      code: 'HS-2026-007',
      title: 'Tóm tắt luận văn tối ưu hóa mạng giao thông đô thị',
      domain: 'academic',
      sourceLangId: langEn.id,
      targetLangId: langVi.id,
      sourceText:
        'This empirical study evaluates adaptive signal timing across forty-two intersections in Ho Chi Minh City during peak commuting hours.\n\nResults demonstrate a measurable reduction in average queue delay and carbon emissions compared with fixed-cycle baselines, while preserving pedestrian crossing safety intervals across all arterial corridors.',
      targetSummary: 'Tóm tắt khoa học gửi hội đồng phản biện tạp chí kỹ thuật.',
      notes: 'Giữ đúng giọng văn học thuật khách quan, thuật ngữ thống kê chính xác.',
      status: 'approved',
      priority: 'low',
      deadline: daysFromNow(15),
      clientName: 'Khoa Kỹ thuật Giao thông',
      activeVersionId: null,
      tags: ['học thuật', 'nghiên cứu', 'tóm tắt'],
      createdAt: hoursAgo(160),
      updatedAt: hoursAgo(40),
    },
    {
      id: d8Id,
      ownerId,
      code: 'HS-2026-008',
      title: 'Quy trình bảo trì hệ thống biến tần công nghiệp',
      domain: 'technical',
      sourceLangId: langDe.id,
      targetLangId: langVi.id,
      sourceText:
        'Vor Wartungsarbeiten muss der Frequenzumrichter vollständig vom Stromnetz getrennt werden. Warten Sie mindestens zehn Minuten bis zur vollständigen Entladung der Zwischenkreiskondensatoren.\nÜberprüfen Sie anschließend alle Kühlkanäle auf Staubablagerungen.',
      targetSummary: 'Tài liệu an toàn cho kỹ sư vận hành nhà máy miền Bắc.',
      notes: 'Nhấn mạnh cảnh báo điện áp dư ở câu thứ hai.',
      status: 'pending',
      priority: 'high',
      deadline: daysFromNow(2),
      clientName: 'Nhà máy Tự động hóa Bắc Ninh',
      activeVersionId: null,
      tags: ['kỹ thuật', 'an toàn', 'ISO'],
      createdAt: hoursAgo(50),
      updatedAt: hoursAgo(18),
    },
    {
      id: d9Id,
      ownerId,
      code: 'HS-2026-009',
      title: 'Mô tả sản phẩm cà phê rang mộc xuất khẩu',
      domain: 'marketing',
      sourceLangId: langVi.id,
      targetLangId: langEn.id,
      sourceText:
        'Hạt cà phê Arabica được thu hái chọn lọc tại vùng núi Cầu Đất ở độ cao 1.500 mét, chế biến ướt và rang mộc từng mẻ nhỏ để giữ trọn hương hoa quả nhẹ cùng hậu vị ngọt thanh tự nhiên.\nPhù hợp pha pour-over, cold brew hoặc espresso cân bằng.',
      targetSummary: 'Bản giới thiệu bao bì và website thương mại điện tử quốc tế.',
      notes: 'Giữ văn phong ấm áp, tinh tế cho thị trường châu Âu và Bắc Mỹ.',
      status: 'draft',
      priority: 'low',
      deadline: daysFromNow(12),
      clientName: 'Xưởng Rang Cao Nguyên',
      activeVersionId: null,
      tags: ['xuất khẩu', 'ẩm thực', 'web'],
      createdAt: hoursAgo(36),
      updatedAt: hoursAgo(7),
    },
    {
      id: d10Id,
      ownerId,
      code: 'HS-2026-010',
      title: 'Thông báo cập nhật điều khoản vận chuyển quốc tế',
      domain: 'business',
      sourceLangId: langZh.id,
      targetLangId: langVi.id,
      sourceText:
        '自2027年1月1日起，所有跨境包裹须提前申报完整收件人信息与商品编码。\n如资料不完整，清关时间可能会相应延长，请各合作商户提前做好系统更新准备。',
      targetSummary: 'Thông báo gửi các nhà bán hàng đối tác trên sàn thương mại xuyên biên giới.',
      notes: 'Ghi rõ mốc hiệu lực 01/01/2027 để tránh nhầm lẫn.',
      status: 'draft',
      priority: 'medium',
      deadline: daysFromNow(-1),
      clientName: 'Trung tâm Giao vận Xuyên biên giới',
      activeVersionId: null,
      tags: ['logistics', 'thông báo'],
      createdAt: hoursAgo(128),
      updatedAt: hoursAgo(30),
    },
  ];

  db.dossiers.push(...dossiers);

  const constraints: Constraint[] = [
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: null,
      title: 'Giữ nguyên biến giữ chỗ hệ thống',
      type: 'preserve_placeholders',
      severity: 'error',
      value: '{{variable}}',
      description: 'Mọi biến dạng {{name}}, {key}, %s từ bản gốc phải xuất hiện chính xác trong bản dịch.',
      isActive: true,
      createdAt: hoursAgo(210),
      updatedAt: hoursAgo(210),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: null,
      title: 'Cấm từ ngữ quảng cáo phô trương',
      type: 'forbidden_term',
      severity: 'warning',
      value: 'siêu cấp, vô đối, đảm bảo 100%, tốt nhất thế giới, số 1 tuyệt đối',
      description: 'Không dùng các cụm từ cường điệu thiếu kiểm chứng trong mọi hồ sơ dịch thuật.',
      isActive: true,
      createdAt: hoursAgo(210),
      updatedAt: hoursAgo(210),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d1Id,
      title: 'Thuật ngữ pháp lý bắt buộc',
      type: 'required_term',
      severity: 'error',
      value: 'Thông tin Mật, vi phạm nghiêm trọng, thông báo bằng văn bản',
      description: 'Đồng bộ với bộ từ điển hợp đồng mẫu của phòng pháp chế.',
      isActive: true,
      createdAt: hoursAgo(140),
      updatedAt: hoursAgo(140),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d1Id,
      title: 'Không dùng từ khẩu ngữ trong hợp đồng',
      type: 'forbidden_term',
      severity: 'error',
      value: 'bạn, nhé, tụi mình, xài',
      description: 'Hợp đồng B2B phải sử dụng đại từ pháp lý chuẩn (Bên A, Bên B, Khách hàng).',
      isActive: true,
      createdAt: hoursAgo(140),
      updatedAt: hoursAgo(140),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d2Id,
      title: 'Giới hạn ký tự SMS OTP',
      type: 'max_chars',
      severity: 'error',
      value: '140',
      description: 'Đảm bảo chuỗi OTP hiển thị trọn vẹn trong 1 tin nhắn SMS chuẩn.',
      isActive: true,
      createdAt: hoursAgo(110),
      updatedAt: hoursAgo(110),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d2Id,
      title: 'Độ dài tối đa mỗi dòng UI',
      type: 'max_line_length',
      severity: 'warning',
      value: '78',
      description: 'Mỗi dòng trên màn hình điện thoại nhỏ không nên vượt 78 ký tự.',
      isActive: true,
      createdAt: hoursAgo(110),
      updatedAt: hoursAgo(110),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d3Id,
      title: 'Thuật ngữ y tế bắt buộc',
      type: 'required_term',
      severity: 'error',
      value: 'vòng bít, bác sĩ điều trị',
      description: 'Khớp hoàn toàn với nhãn phụ đã được phê duyệt.',
      isActive: true,
      createdAt: hoursAgo(180),
      updatedAt: hoursAgo(180),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d4Id,
      title: 'Giữ nguyên từ khóa API',
      type: 'required_term',
      severity: 'error',
      value: 'Authorization Bearer, HTTP 401, JSON',
      description: 'Không Việt hóa các định danh giao thức và mã trạng thái HTTP.',
      isActive: true,
      createdAt: hoursAgo(88),
      updatedAt: hoursAgo(88),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d6Id,
      title: 'Văn phong biên tập văn hóa',
      type: 'tone',
      severity: 'info',
      value: 'Trang nhã, giàu hình ảnh, câu văn ngắn gọn tự nhiên',
      description: 'Phù hợp độc giả bảo tàng và ấn phẩm triển lãm song ngữ.',
      isActive: true,
      createdAt: hoursAgo(75),
      updatedAt: hoursAgo(75),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d8Id,
      title: 'Cảnh báo an toàn điện bắt buộc',
      type: 'required_term',
      severity: 'error',
      value: 'ngắt nguồn điện, mười phút, tụ điện',
      description: 'Mọi bản dịch hướng dẫn bảo trì phải nêu rõ thời gian xả tụ điện.',
      isActive: true,
      createdAt: hoursAgo(45),
      updatedAt: hoursAgo(45),
    },
    {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: d10Id,
      title: 'Giữ rõ mốc thời gian hiệu lực',
      type: 'required_term',
      severity: 'warning',
      value: '01/01/2027, mã hàng hóa',
      description: 'Thông báo xuyên biên giới phải hiển thị ngày hiệu lực theo định dạng Việt Nam.',
      isActive: true,
      createdAt: hoursAgo(120),
      updatedAt: hoursAgo(120),
    },
  ];

  db.constraints.push(...constraints);

  function addVersion(
    dossier: Dossier,
    major: number,
    minor: number,
    translatedText: string,
    changeNote: string,
    status: TranslationVersion['status'],
    createdAt: string,
  ): TranslationVersion {
    const applicable = constraints.filter((c) => c.dossierId === null || c.dossierId === dossier.id);
    const violations = evaluateConstraints(dossier.sourceText, translatedText, applicable);
    const version: TranslationVersion = {
      id: crypto.randomUUID(),
      ownerId,
      dossierId: dossier.id,
      versionNumber: `v${major}.${minor}`,
      major,
      minor,
      translatedText,
      changeNote,
      status,
      authorName,
      wordCount: countWords(translatedText),
      charCount: translatedText.length,
      compliancePassed: violations.every((v) => v.passed || v.severity === 'info'),
      violationCount: violations.filter((v) => !v.passed && v.severity !== 'info').length,
      violations,
      createdAt,
      updatedAt: createdAt,
    };
    db.versions.push(version);
    return version;
  }

  // d1: Legal contract (2 versions, active passes)
  const d1 = dossiers[0];
  addVersion(
    d1,
    1,
    0,
    'Thỏa thuận Đăng ký Dịch vụ Tổng thể này điều chỉnh quyền truy cập nền tảng đám mây cho tổ chức. Bạn không được cấp phép lại, dịch ngược hoặc tiết lộ thông tin mật trong thời hạn hợp đồng và ba (3) năm sau đó.\n\nNghĩa vụ thanh toán đến hạn trong 30 ngày kể từ ngày xuất hóa đơn. Mỗi bên có thể chấm dứt thỏa thuận nếu bên kia vi phạm mà không khắc phục sau 15 ngày.',
    'Bản nháp đầu tiên chuyển ngữ nhanh từ bản gốc tiếng Anh.',
    'draft',
    hoursAgo(132),
  );
  const d1v2 = addVersion(
    d1,
    1,
    1,
    'Thỏa thuận Đăng ký Dịch vụ Tổng thể này điều chỉnh quyền truy cập nền tảng đám mây cho {{organization_name}}. Khách hàng không được cấp phép lại, dịch ngược hoặc tiết lộ Thông tin Mật trong suốt Thời hạn và trong vòng ba (3) năm tiếp theo.\n\nNghĩa vụ thanh toán đến hạn trong vòng ba mươi (30) ngày lịch kể từ ngày lập hóa đơn. Mỗi bên có quyền chấm dứt Thỏa thuận này bằng thông báo bằng văn bản nếu bên còn lại phạm phải vi phạm nghiêm trọng mà không khắc phục trong vòng mười lăm (15) ngày.',
    'Khôi phục biến {{organization_name}}, thay xưng hô pháp lý và bổ sung thuật ngữ bắt buộc.',
    'review',
    hoursAgo(18),
  );
  d1.activeVersionId = d1v2.id;

  // d2: OTP SMS (INTENTIONALLY violates max_chars + missing placeholder so user sees real alert!)
  const d2 = dossiers[1];
  const d2v1 = addVersion(
    d2,
    1,
    0,
    'Mã xác thực đăng nhập bảo mật của quý khách hiện là {{otp_code}} và mã sẽ tự động hết hạn sau khoảng thời gian quy định.\nVui lòng tuyệt đối không chia sẻ mã này với bất kỳ cá nhân nào khác để tránh rủi ro bảo mật.',
    'Bản nháp ban đầu còn quá dài và thiếu biến {{minutes}}, {{brand_name}}.',
    'draft',
    hoursAgo(42),
  );
  d2.activeVersionId = d2v1.id;

  // d3: Medical Japanese (approved v2.0)
  const d3 = dossiers[2];
  addVersion(
    d3,
    1,
    0,
    'Trước khi đo, hãy ngồi nghỉ yên lặng trong 5 phút. Quấn vòng bít ngang tim và tránh nói chuyện hoặc cử động cơ thể khi máy đang hoạt động.\nNếu xuất hiện chỉ số bất thường, hãy liên hệ cơ sở y tế.',
    'Bản dịch ban đầu từ tài liệu tiếng Nhật.',
    'draft',
    hoursAgo(140),
  );
  const d3v2 = addVersion(
    d3,
    2,
    0,
    'Trước khi đo huyết áp, vui lòng ngồi nghỉ yên lặng trong 5 phút. Quấn vòng bít ngang tầm tim và tránh trò chuyện hoặc cử động cơ thể trong suốt quá trình đo.\nNếu màn hình hiển thị chỉ số bất thường, hãy nhanh chóng liên hệ với bác sĩ điều trị để được tư vấn.',
    'Bổ sung thuật ngữ "bác sĩ điều trị" và chuẩn hóa lời khuyên an toàn y khoa.',
    'approved',
    hoursAgo(28),
  );
  d3.activeVersionId = d3v2.id;

  // d4: REST API
  const d4 = dossiers[3];
  const d4v1 = addVersion(
    d4,
    1,
    0,
    'Mọi endpoint được bảo vệ đều yêu cầu mã Authorization Bearer lấy từ POST /api/auth/login. Các yêu cầu thiếu token hợp lệ sẽ nhận mã HTTP 401 Unauthorized.\n\nGiới hạn tần suất được áp dụng theo từng khóa API ở mức 120 yêu cầu/phút. Phản hồi lỗi tuân theo cấu trúc JSON thống nhất gồm code, message và requestId.',
    'Bản nháp kỹ thuật đầu tiên giữ nguyên định danh giao thức.',
    'draft',
    hoursAgo(68),
  );
  d4.activeVersionId = d4v1.id;

  // d5: Korean report
  const d5 = dossiers[4];
  addVersion(
    d5,
    1,
    0,
    'Thị trường thương mại điện tử Đông Nam Á năm 2026 đang tăng trưởng mạnh mẽ nhờ thanh toán di động và tự động hóa kho vận.\nCác nhà bán hàng vừa và nhỏ cải thiện tỷ lệ quay lại nhờ hỗ trợ đa ngôn ngữ.',
    'Bản nháp sơ bộ từ tiếng Hàn.',
    'draft',
    hoursAgo(95),
  );
  const d5v2 = addVersion(
    d5,
    1,
    1,
    'Trong năm 2026, thị trường thương mại điện tử Đông Nam Á ghi nhận đà tăng trưởng cao so với năm trước nhờ thanh toán di động và tự động hóa kho vận.\nNhiều nhà bán hàng vừa và nhỏ đang xây dựng hệ thống hỗ trợ khách hàng đa ngôn ngữ nhằm cải thiện tỷ lệ mua lại.',
    'Hiệu đính lại số liệu và mạch câu tự nhiên hơn.',
    'review',
    hoursAgo(12),
  );
  d5.activeVersionId = d5v2.id;

  // d6: French exhibition (INTENTIONALLY includes forbidden hype term warning!)
  const d6 = dossiers[5];
  const d6v1 = addVersion(
    d6,
    1,
    0,
    'Triển lãm siêu cấp này quy tụ mười hai văn phòng kiến trúc cùng khám phá cuộc đối thoại giữa vật liệu bản địa, ánh sáng tự nhiên và di sản đô thị tại Hà Nội.\nKhông gian trưng bày mời gọi người xem khám phá lại thành phố qua những mô hình và tư liệu lần đầu công bố.',
    'Bản dịch sơ bộ cần biên tập lại sắc thái quảng cáo.',
    'review',
    hoursAgo(24),
  );
  d6.activeVersionId = d6v1.id;

  // d7: Academic thesis (approved)
  const d7 = dossiers[6];
  const d7v1 = addVersion(
    d7,
    1,
    0,
    'Nghiên cứu thực nghiệm này đánh giá cơ chế điều tiết tín hiệu đèn giao thông thích ứng tại bốn mươi hai nút giao ở TP. Hồ Chí Minh trong giờ cao điểm.\n\nKết quả cho thấy độ trễ hàng chờ trung bình và lượng khí thải carbon giảm rõ rệt so với chu kỳ cố định, đồng thời bảo đảm thời gian sang đường an toàn cho người đi bộ trên toàn bộ các trục chính.',
    'Bản dịch học thuật hoàn chỉnh đã qua phản biện.',
    'approved',
    hoursAgo(60),
  );
  d7.activeVersionId = d7v1.id;

  // d8: German inverter (pending, v1.0 draft missing required safety terms)
  const d8 = dossiers[7];
  const d8v1 = addVersion(
    d8,
    1,
    0,
    'Trước khi bảo trì, thiết bị biến tần phải được tách hoàn toàn khỏi lưới điện. Vui lòng đợi ít nhất 10 phút để linh kiện xả hết điện.\nSau đó kiểm tra bụi bẩn ở các khe tản nhiệt.',
    'Bản dịch nhanh cần rà soát lại thuật ngữ an toàn điện bắt buộc.',
    'draft',
    hoursAgo(32),
  );
  d8.activeVersionId = d8v1.id;

  // d9: Coffee export VI -> EN
  const d9 = dossiers[8];
  const d9v1 = addVersion(
    d9,
    1,
    0,
    'Hand-picked Arabica beans grown at 1,500 meters in Cau Dat are wet-processed and small-batch roasted to preserve delicate orchard fruit aromatics and a clean, naturally sweet finish.\nBalanced for pour-over, cold brew, or espresso.',
    'Bản dịch tiếng Anh đầu tiên cho bao bì xuất khẩu.',
    'draft',
    hoursAgo(7),
  );
  d9.activeVersionId = d9v1.id;

  // d10: Chinese logistics (overdue draft, missing 01/01/2027 format)
  const d10 = dossiers[9];
  const d10v1 = addVersion(
    d10,
    1,
    0,
    'Từ ngày 1 tháng 1 năm 2027, mọi kiện hàng xuyên biên giới phải khai báo trước thông tin người nhận đầy đủ.\nNếu hồ sơ thiếu, thời gian thông quan có thể kéo dài hơn dự kiến.',
    'Bản nháp chờ rà soát định dạng ngày hiệu lực.',
    'draft',
    hoursAgo(52),
  );
  d10.activeVersionId = d10v1.id;

  for (const dossier of dossiers) {
    const activeVersion = db.versions.find((v) => v.id === dossier.activeVersionId);
    const applicable = constraints.filter((c) => c.dossierId === null || c.dossierId === dossier.id);
    const record = buildAnalysisRecord(
      dossier,
      activeVersion?.translatedText ?? '',
      activeVersion?.id ?? null,
      applicable,
    );
    db.analyses.push(record);
  }

  saveDb();
}
