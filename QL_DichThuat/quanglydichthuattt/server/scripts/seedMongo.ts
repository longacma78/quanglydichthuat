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
  } else {
    saveDb();
  }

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
