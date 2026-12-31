import 'dotenv/config';
import crypto from 'crypto';
import {
  COLLECTION_NAMES,
  closeDatabase,
  getDatabaseEngineInfo,
  getDb,
  initDatabase,
  saveDb,
  syncDbNow,
} from '../config/database.ts';
import { hashPassword } from '../middleware/auth.ts';
import { seedWorkspaceForOwner } from '../models/seedData.ts';
import { ensureSamplePublicRequests } from '../controllers/requestController.ts';
import type { User } from '../models/types.ts';

async function runSeed(): Promise<void> {
  if (!process.env.MONGODB_URI?.trim()) {
    console.error('Missing MONGODB_URI environment variable. Set it in Settings -> Secrets or .env before running seedMongo.');
    process.exit(1);
  }

  await initDatabase();
  const info = getDatabaseEngineInfo();
  if (info.mode !== 'mongodb_atlas') {
    console.error('Failed to connect to MongoDB Atlas. Check MONGODB_URI and IP Network Access rules.');
    process.exit(1);
  }

  const db = getDb();
  ensureSamplePublicRequests();

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@dichhoso.vn').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();
  const customerEmail = (process.env.CUSTOMER_EMAIL || 'khach@dichhoso.vn').trim().toLowerCase();
  const customerPassword = process.env.CUSTOMER_PASSWORD?.trim();
  const now = new Date().toISOString();

  // Seed initial Admin account only when ADMIN_PASSWORD is supplied via environment.
  let ownerForSamples = db.users.find((u) => u.role === 'admin' || u.role === 'translator');
  if (adminPassword && !db.users.some((u) => u.email === adminEmail)) {
    const creds = hashPassword(adminPassword);
    const adminUser: User = {
      id: crypto.randomUUID(),
      email: adminEmail,
      fullName: 'Quản trị viên Hệ thống',
      role: 'admin',
      title: 'Quản trị viên DịchHồSơ',
      organization: 'Ban Quản trị DịchHồSơ',
      bio: 'Tài khoản quản trị hệ thống.',
      avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
      passwordHash: creds.hash,
      passwordSalt: creds.salt,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(adminUser);
    ownerForSamples = adminUser;
  }

  if (customerPassword && !db.users.some((u) => u.email === customerEmail)) {
    const creds = hashPassword(customerPassword);
    db.users.push({
      id: crypto.randomUUID(),
      email: customerEmail,
      fullName: 'Khách hàng DịchHồSơ',
      role: 'customer',
      title: 'Khách hàng',
      organization: 'Khách hàng DịchHồSơ',
      bio: 'Tài khoản khách hàng.',
      avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
      passwordHash: creds.hash,
      passwordSalt: creds.salt,
      createdAt: now,
      updatedAt: now,
    });
  }

  // Ensure every business collection contains realistic sample data in MongoDB Atlas.
  if (db.dossiers.length === 0) {
    if (!ownerForSamples) {
      const creds = hashPassword(crypto.randomBytes(24).toString('hex'));
      ownerForSamples = {
        id: crypto.randomUUID(),
        email: 'sample@dichhoso.local',
        fullName: 'Nguyễn Minh Anh',
        role: 'translator',
        title: 'Biên dịch viên cấp cao',
        organization: 'Ban Biên dịch & Kiểm định Đa ngôn ngữ',
        bio: 'Dữ liệu mẫu khởi tạo trên MongoDB Atlas.',
        avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
        passwordHash: creds.hash,
        passwordSalt: creds.salt,
        isDemo: true,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(ownerForSamples);
    }
    saveDb();
    seedWorkspaceForOwner(ownerForSamples.id, ownerForSamples.fullName);
  }

  // Pick a real owner and sample dossiers to link the remaining 10 collections cleanly.
  const owner =
    ownerForSamples ||
    db.users.find((u) => u.role === 'admin' || u.role === 'translator') ||
    db.users[0];
  if (owner) {
    const ownerId = owner.id;
    const sampleDossier1 = db.dossiers.find((d) => d.ownerId === ownerId) || db.dossiers[0] || null;
    const sampleDossier2 =
      db.dossiers.find((d) => d.ownerId === ownerId && d.id !== sampleDossier1?.id) ||
      sampleDossier1;
    const futureDate = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    };

    if (db.customers.length === 0) {
      db.customers.push(
        {
          id: crypto.randomUUID(),
          ownerId,
          code: 'KH-2026-001',
          type: 'company',
          name: 'Phạm Hoàng Nam',
          companyName: 'Công ty Thiết bị Y tế Việt An',
          taxCode: '0316547890',
          representative: 'Phạm Hoàng Nam',
          phone: '0903123456',
          email: 'nam.pham@vietmed.vn',
          address: 'Quận 1, TP. Hồ Chí Minh',
          notes: 'Khách hàng định kỳ chuyên ngành thiết bị y tế.',
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          ownerId,
          code: 'KH-2026-002',
          type: 'company',
          name: 'Lê Thu Trang',
          companyName: 'Nordic Retail Vietnam',
          taxCode: '0317984512',
          representative: 'Lê Thu Trang',
          phone: '0918456789',
          email: 'trang.le@nordicretail.com',
          address: 'Quận 3, TP. Hồ Chí Minh',
          notes: 'Ưu tiên bản địa hóa UI/UX ứng dụng di động.',
          archived: false,
          createdAt: now,
          updatedAt: now,
        },
      );
    }

    const cust1 = db.customers[0] || null;
    const cust2 = db.customers[1] || cust1;

    if (db.collaborators.length === 0) {
      db.collaborators.push(
        {
          id: crypto.randomUUID(),
          ownerId,
          name: 'Trần Quốc Huy',
          phone: '0909888777',
          email: 'huy.tran@translator.local',
          languagePairs: ['en-vi', 'ja-vi'],
          domains: ['technical', 'medical'],
          ratePerWordVnd: 750,
          rating: 5,
          status: 'active',
          notes: 'Chuyên tài liệu hướng dẫn kỹ thuật & ISO y tế.',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          ownerId,
          name: 'Võ Thị Ngọc Lan',
          phone: '0938111222',
          email: 'lan.vo@translator.local',
          languagePairs: ['en-vi', 'fr-vi'],
          domains: ['legal', 'business'],
          ratePerWordVnd: 850,
          rating: 4.8,
          status: 'active',
          notes: 'Kinh nghiệm dịch hợp đồng thương mại.',
          createdAt: now,
          updatedAt: now,
        },
      );
    }

    const collab1 = db.collaborators[0] || null;

    if (db.quotes.length === 0) {
      db.quotes.push(
        {
          id: crypto.randomUUID(),
          ownerId,
          code: 'BG-2026-001',
          customerId: cust1?.id ?? null,
          customerName: cust1?.name ?? 'Phạm Hoàng Nam',
          customerEmail: cust1?.email ?? 'nam.pham@vietmed.vn',
          title: 'Báo giá dịch tài liệu kỹ thuật máy phân tích máu',
          domain: 'medical',
          sourceLangCode: 'ja',
          targetLangCode: 'vi',
          serviceType: 'standard',
          wordCount: 2500,
          pageCount: 10,
          unitRateVnd: 1500,
          translationFee: 3750000,
          reviewFee: 500000,
          notarizationFee: 0,
          printingFee: 0,
          surcharge: 0,
          discount: 250000,
          vatPercent: 8,
          subtotal: 4000000,
          vatAmount: 320000,
          totalAmount: 4320000,
          validUntil: futureDate(14),
          notes: 'Bao gồm kiểm tra thuật ngữ ISO y tế.',
          status: 'sent',
          linkedDossierId: sampleDossier1?.id ?? null,
          linkedDossierCode: sampleDossier1?.code ?? null,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          ownerId,
          code: 'BG-2026-002',
          customerId: cust2?.id ?? null,
          customerName: cust2?.name ?? 'Lê Thu Trang',
          customerEmail: cust2?.email ?? 'trang.le@nordicretail.com',
          title: 'Báo giá bản địa hóa màn hình thanh toán di động',
          domain: 'ui_ux',
          sourceLangCode: 'en',
          targetLangCode: 'vi',
          serviceType: 'urgent',
          wordCount: 1200,
          pageCount: 5,
          unitRateVnd: 1200,
          translationFee: 1440000,
          reviewFee: 300000,
          notarizationFee: 0,
          printingFee: 0,
          surcharge: 260000,
          discount: 0,
          vatPercent: 8,
          subtotal: 2000000,
          vatAmount: 160000,
          totalAmount: 2160000,
          validUntil: futureDate(7),
          notes: 'Cam kết giữ nguyên biến giữ chỗ giao diện.',
          status: 'approved',
          linkedDossierId: sampleDossier2?.id ?? null,
          linkedDossierCode: sampleDossier2?.code ?? null,
          createdAt: now,
          updatedAt: now,
        },
      );
    }

    if (db.transactions.length === 0) {
      db.transactions.push(
        {
          id: crypto.randomUUID(),
          ownerId,
          code: 'PT-2026-001',
          kind: 'income',
          category: 'Tạm ứng dịch thuật',
          amount: 2000000,
          method: 'transfer',
          referenceCode: 'VCB-2026001',
          dossierId: sampleDossier1?.id ?? null,
          dossierCode: sampleDossier1?.code ?? '',
          customerId: cust1?.id ?? null,
          customerName: cust1?.name ?? 'Phạm Hoàng Nam',
          collaboratorId: null,
          collaboratorName: '',
          status: 'confirmed',
          occurredAt: futureDate(-2),
          notes: 'Tạm ứng 50% đợt 1.',
          createdBy: owner.fullName,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          ownerId,
          code: 'PC-2026-001',
          kind: 'expense',
          category: 'Thù lao cộng tác viên',
          amount: 900000,
          method: 'transfer',
          referenceCode: 'CTV-2026001',
          dossierId: sampleDossier1?.id ?? null,
          dossierCode: sampleDossier1?.code ?? '',
          customerId: null,
          customerName: '',
          collaboratorId: collab1?.id ?? null,
          collaboratorName: collab1?.name ?? 'Trần Quốc Huy',
          status: 'confirmed',
          occurredAt: futureDate(-1),
          notes: 'Thanh toán biên dịch kỹ thuật đợt 1.',
          createdBy: owner.fullName,
          createdAt: now,
          updatedAt: now,
        },
      );
    }

    if (db.handovers.length === 0 && sampleDossier1) {
      db.handovers.push({
        id: crypto.randomUUID(),
        ownerId,
        code: 'BGHS-2026-001',
        dossierId: sampleDossier1.id,
        dossierCode: sampleDossier1.code,
        dossierTitle: sampleDossier1.title,
        receiverName: cust1?.name ?? 'Phạm Hoàng Nam',
        receiverContact: cust1?.email ?? 'nam.pham@vietmed.vn',
        delivererName: owner.fullName,
        handoverDate: futureDate(3),
        method: 'email',
        documentsSummary: 'Bản dịch PDF + DOCX hoàn chỉnh kèm báo cáo kiểm định thuật ngữ.',
        conditionNote: 'Đã rà soát đủ quy tắc hạn chế.',
        status: 'delivered',
        confirmedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (db.calendarEvents.length === 0) {
      db.calendarEvents.push(
        {
          id: crypto.randomUUID(),
          ownerId,
          title: 'Họp rà soát thuật ngữ dự án Y tế',
          type: 'meeting',
          date: futureDate(2),
          time: '09:30',
          dossierId: sampleDossier1?.id ?? null,
          dossierCode: sampleDossier1?.code ?? '',
          assigneeName: owner.fullName,
          notes: 'Đối chiếu danh mục thuật ngữ với khách hàng.',
          completed: false,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: crypto.randomUUID(),
          ownerId,
          title: 'Bàn giao bản dịch đợt 1',
          type: 'handover',
          date: futureDate(4),
          time: '16:00',
          dossierId: sampleDossier2?.id ?? null,
          dossierCode: sampleDossier2?.code ?? '',
          assigneeName: owner.fullName,
          notes: 'Gửi qua email và xác nhận biên nhận.',
          completed: false,
          createdAt: now,
          updatedAt: now,
        },
      );
    }

    if (db.tickets.length === 0) {
      db.tickets.push({
        id: crypto.randomUUID(),
        ownerId,
        code: 'KN-2026-001',
        dossierId: sampleDossier1?.id ?? null,
        dossierCode: sampleDossier1?.code ?? '',
        customerName: cust1?.name ?? 'Phạm Hoàng Nam',
        title: 'Yêu cầu thống nhất thuật ngữ thiết bị ở chương 2',
        category: 'revision',
        priority: 'medium',
        assigneeName: owner.fullName,
        dueDate: futureDate(3),
        status: 'open',
        description: 'Khách hàng đề nghị giữ nguyên mã model và viết hoa cụm thuật ngữ chuẩn ISO.',
        resolutionNote: '',
        createdAt: now,
        updatedAt: now,
      });
    }

    if (db.notifications.length === 0) {
      db.notifications.push(
        {
          id: crypto.randomUUID(),
          ownerId,
          type: 'system',
          title: 'Khởi tạo dữ liệu MongoDB Atlas thành công',
          message: 'Đủ 17 collections nghiệp vụ đã sẵn sàng hoạt động trên DịchHồSơ.',
          linkRoute: 'dashboard',
          isRead: false,
          createdAt: now,
        },
        {
          id: crypto.randomUUID(),
          ownerId,
          type: 'deadline',
          title: 'Hồ sơ sắp đến hạn hoàn thành',
          message: `Kiểm tra tiến độ hồ sơ ${sampleDossier1?.code ?? 'HS-2026-001'} trước hạn giao.`,
          linkRoute: 'dossiers',
          isRead: false,
          createdAt: now,
        },
      );
    }

    if (db.auditLogs.length === 0) {
      db.auditLogs.push({
        id: crypto.randomUUID(),
        ownerId,
        actorId: owner.id,
        actorName: owner.fullName,
        actorRole: owner.role,
        action: 'SEED_DATABASE',
        entityType: 'system',
        entityId: info.databaseName,
        summary: 'Khởi tạo dữ liệu mẫu đầy đủ cho 17 collections trên MongoDB Atlas.',
        createdAt: now,
      });
    }

    if (db.settings.length === 0) {
      db.settings.push({
        id: crypto.randomUUID(),
        ownerId,
        companyName: 'DịchHồSơ — Trung tâm Biên dịch & Kiểm định Đa ngôn ngữ',
        taxCode: '0316000123',
        address: 'TP. Hồ Chí Minh, Việt Nam',
        phone: '0900 123 456',
        email: 'lienhe@dichhoso.vn',
        website: 'https://quanglydichthuat.onrender.com',
        bankAccount: '0123456789',
        bankName: 'Vietcombank — CN TP.HCM',
        dossierPrefix: 'HS',
        quotePrefix: 'BG',
        defaultRatePerWordVnd: 1200,
        defaultVatPercent: 8,
        quoteValidDays: 14,
        defaultTurnaroundDays: 5,
        termsNote: 'Báo giá chưa bao gồm phí công chứng ngoài phạm vi thỏa thuận.',
        apkDownloadUrl: '',
        updatedAt: now,
      });
    }
  }

  saveDb();
  await syncDbNow();

  console.log(`Seed completed on MongoDB Atlas database "${info.databaseName}":`);
  for (const name of COLLECTION_NAMES) {
    console.log(`- ${name}: ${db[name].length} documents`);
  }

  await closeDatabase();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
