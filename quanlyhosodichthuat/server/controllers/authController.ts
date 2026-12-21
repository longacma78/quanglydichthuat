import crypto from 'crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb, saveDb } from '../config/database.ts';
import {
  hashPassword,
  issueToken,
  revokeToken,
  toPublicUser,
  verifyPassword,
} from '../middleware/auth.ts';
import type { AuthenticatedRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errors.ts';
import { seedWorkspaceForOwner } from '../models/seedData.ts';
import type { User } from '../models/types.ts';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự.').max(80),
  email: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.').max(128),
  title: z.string().trim().max(80).optional(),
  organization: z.string().trim().max(100).optional(),
  seedSampleData: z.boolean().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

export function register(req: Request, res: Response): void {
  const input = registerSchema.parse(req.body);
  const db = getDb();

  const existing = db.users.find((u) => u.email === input.email);
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'Địa chỉ email này đã được đăng ký.');
  }

  const { hash, salt } = hashPassword(input.password);
  const now = new Date().toISOString();
  const user: User = {
    id: crypto.randomUUID(),
    email: input.email,
    fullName: input.fullName,
    role: 'translator',
    title: input.title || 'Biên dịch viên',
    organization: input.organization || 'Phòng Biên dịch Độc lập',
    bio: '',
    avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(user);
  saveDb();

  if (input.seedSampleData !== false) {
    seedWorkspaceForOwner(user.id, user.fullName);
  }

  const token = issueToken(user);
  res.status(201).json({
    success: true,
    message: 'Đăng ký tài khoản thành công.',
    data: {
      token,
      user: toPublicUser(user),
    },
  });
}

function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || 'admin@dichhoso.vn').trim().toLowerCase();
}

function getCustomerEmail(): string {
  return (process.env.CUSTOMER_EMAIL || 'khach@dichhoso.vn').trim().toLowerCase();
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf-8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf-8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

const setupAccountsSchema = z.object({
  adminPassword: z.string().min(8, 'Mật khẩu quản trị phải có ít nhất 8 ký tự.').max(128),
  adminName: z.string().trim().min(2).max(80).optional(),
  customerPassword: z.string().min(6, 'Mật khẩu khách hàng phải có ít nhất 6 ký tự.').max(128).optional(),
  customerName: z.string().trim().min(2).max(80).optional(),
});

export function getSetupStatus(_req: Request, res: Response): void {
  const db = getDb();
  const adminEmail = getAdminEmail();
  const customerEmail = getCustomerEmail();
  const adminViaEnv = Boolean(process.env.ADMIN_PASSWORD);
  const customerViaEnv = Boolean(process.env.CUSTOMER_PASSWORD);
  const hasAdminInDb = db.users.some((u) => u.role === 'admin');
  const hasCustomerInDb = db.users.some((u) => u.email === customerEmail && u.role === 'customer');

  res.status(200).json({
    success: true,
    data: {
      adminEmail,
      customerEmail,
      adminConfigured: adminViaEnv || hasAdminInDb,
      adminViaEnv,
      customerConfigured: customerViaEnv || hasCustomerInDb,
      customerViaEnv,
    },
  });
}

export function setupInitialAccounts(req: Request, res: Response): void {
  const db = getDb();
  if (process.env.ADMIN_PASSWORD || db.users.some((u) => u.role === 'admin')) {
    throw new AppError(
      409,
      'SETUP_ALREADY_COMPLETED',
      'Tài khoản quản trị đã được thiết lập. Vui lòng đăng nhập bằng email và mật khẩu.',
    );
  }

  const input = setupAccountsSchema.parse(req.body);
  const now = new Date().toISOString();
  const adminEmail = getAdminEmail();
  const customerEmail = getCustomerEmail();

  if (db.users.some((u) => u.email === adminEmail)) {
    throw new AppError(409, 'EMAIL_EXISTS', 'Email quản trị đã tồn tại trong hệ thống.');
  }

  const adminCreds = hashPassword(input.adminPassword);
  const adminUser: User = {
    id: crypto.randomUUID(),
    email: adminEmail,
    fullName: input.adminName || 'Quản trị viên Hệ thống',
    role: 'admin',
    title: 'Quản trị viên DịchHồSơ',
    organization: 'Ban Quản trị DịchHồSơ',
    bio: 'Tài khoản quản trị toàn quyền quản lý hồ sơ dịch thuật, ngôn ngữ, quy tắc hạn chế và yêu cầu khách hàng.',
    avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
    passwordHash: adminCreds.hash,
    passwordSalt: adminCreds.salt,
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(adminUser);
  const createdAccounts: string[] = [adminEmail];

  if (
    input.customerPassword &&
    !process.env.CUSTOMER_PASSWORD &&
    !db.users.some((u) => u.email === customerEmail)
  ) {
    const custCreds = hashPassword(input.customerPassword);
    const customerUser: User = {
      id: crypto.randomUUID(),
      email: customerEmail,
      fullName: input.customerName || 'Khách hàng DịchHồSơ',
      role: 'customer',
      title: 'Khách hàng',
      organization: 'Khách hàng DịchHồSơ',
      bio: 'Tài khoản khách hàng dùng để gửi yêu cầu và theo dõi tiến độ dịch thuật cá nhân.',
      avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
      passwordHash: custCreds.hash,
      passwordSalt: custCreds.salt,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(customerUser);
    createdAccounts.push(customerEmail);
  }

  saveDb();
  seedWorkspaceForOwner(adminUser.id, adminUser.fullName);

  const token = issueToken(adminUser);
  res.status(201).json({
    success: true,
    message:
      createdAccounts.length > 1
        ? 'Đã thiết lập tài khoản Quản trị (Admin) và tài khoản Khách hàng thành công.'
        : 'Đã thiết lập tài khoản Quản trị (Admin) thành công.',
    data: {
      token,
      user: toPublicUser(adminUser),
      createdAccounts,
    },
  });
}

const registerCustomerSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên phải có ít nhất 2 ký tự.').max(80),
  email: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.').max(128),
  organization: z.string().trim().max(100).optional(),
});

export function registerCustomer(req: Request, res: Response): void {
  const input = registerCustomerSchema.parse(req.body);
  const db = getDb();

  if (input.email === getAdminEmail()) {
    throw new AppError(409, 'RESERVED_EMAIL', 'Email này được dành cho tài khoản quản trị.');
  }

  if (db.users.some((u) => u.email === input.email)) {
    throw new AppError(409, 'EMAIL_EXISTS', 'Địa chỉ email này đã được đăng ký.');
  }

  const { hash, salt } = hashPassword(input.password);
  const now = new Date().toISOString();
  const user: User = {
    id: crypto.randomUUID(),
    email: input.email,
    fullName: input.fullName,
    role: 'customer',
    title: 'Khách hàng',
    organization: input.organization || 'Khách hàng cá nhân',
    bio: '',
    avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(user);
  saveDb();

  const token = issueToken(user);
  res.status(201).json({
    success: true,
    message: 'Đăng ký tài khoản khách hàng thành công.',
    data: {
      token,
      user: toPublicUser(user),
    },
  });
}

export function login(req: Request, res: Response): void {
  const input = loginSchema.parse(req.body);
  const db = getDb();
  const adminEmail = getAdminEmail();
  const envAdminPassword = process.env.ADMIN_PASSWORD;
  const customerEmail = getCustomerEmail();
  const envCustomerPassword = process.env.CUSTOMER_PASSWORD;

  // Server-configured env password always overrides any claimed fallback hash.
  if (input.email === adminEmail && envAdminPassword) {
    if (!safeEqualStrings(input.password, envAdminPassword)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }
    let user = db.users.find((u) => u.email === adminEmail);
    if (!user) {
      const now = new Date().toISOString();
      const creds = hashPassword(crypto.randomBytes(24).toString('hex'));
      user = {
        id: crypto.randomUUID(),
        email: adminEmail,
        fullName: 'Quản trị viên Hệ thống',
        role: 'admin',
        title: 'Quản trị viên DịchHồSơ',
        organization: 'Ban Quản trị DịchHồSơ',
        bio: 'Tài khoản quản trị toàn quyền DịchHồSơ.',
        avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
        passwordHash: creds.hash,
        passwordSalt: creds.salt,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      saveDb();
      seedWorkspaceForOwner(user.id, user.fullName);
    } else if (user.role !== 'admin') {
      user.role = 'admin';
      saveDb();
    }
    const token = issueToken(user);
    res.status(200).json({
      success: true,
      message: 'Đăng nhập quản trị thành công.',
      data: { token, user: toPublicUser(user) },
    });
    return;
  }

  if (input.email === customerEmail && envCustomerPassword) {
    if (!safeEqualStrings(input.password, envCustomerPassword)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }
    let user = db.users.find((u) => u.email === customerEmail);
    if (!user) {
      const now = new Date().toISOString();
      const creds = hashPassword(crypto.randomBytes(24).toString('hex'));
      user = {
        id: crypto.randomUUID(),
        email: customerEmail,
        fullName: 'Khách hàng DịchHồSơ',
        role: 'customer',
        title: 'Khách hàng',
        organization: 'Khách hàng DịchHồSơ',
        bio: '',
        avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
        passwordHash: creds.hash,
        passwordSalt: creds.salt,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(user);
      saveDb();
    }
    const token = issueToken(user);
    res.status(200).json({
      success: true,
      message: 'Đăng nhập khách hàng thành công.',
      data: { token, user: toPublicUser(user) },
    });
    return;
  }

  const user = db.users.find((u) => u.email === input.email);
  if (!user || !verifyPassword(input.password, user.passwordSalt, user.passwordHash)) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
  }

  const token = issueToken(user);
  res.status(200).json({
    success: true,
    message: 'Đăng nhập thành công.',
    data: {
      token,
      user: toPublicUser(user),
    },
  });
}

export function demoSession(_req: Request, res: Response): void {
  const db = getDb();
  const now = new Date().toISOString();
  const shortId = crypto.randomBytes(4).toString('hex');
  // Ephemeral random password hashed with scrypt so no shared hardcoded credential exists.
  const ephemeralPassword = crypto.randomBytes(24).toString('hex');
  const { hash, salt } = hashPassword(ephemeralPassword);

  const user: User = {
    id: crypto.randomUUID(),
    email: `demo-${shortId}@dichhoso.local`,
    fullName: 'Nguyễn Minh Anh',
    role: 'translator',
    title: 'Biên dịch viên cấp cao',
    organization: 'Ban Biên dịch & Kiểm định Đa ngôn ngữ',
    bio: 'Phụ trách hồ sơ dịch thuật pháp lý, giao diện sản phẩm và tài liệu kỹ thuật Anh–Việt–Nhật.',
    avatarUrl: '/src/assets/images/translator_avatar_1797812938316.jpg',
    passwordHash: hash,
    passwordSalt: salt,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(user);
  saveDb();
  seedWorkspaceForOwner(user.id, user.fullName);

  const token = issueToken(user);
  res.status(201).json({
    success: true,
    message: 'Đã khởi tạo không gian làm việc dùng thử với dữ liệu mẫu.',
    data: {
      token,
      user: toPublicUser(user),
    },
  });
}

export function logout(req: AuthenticatedRequest, res: Response): void {
  if (req.authToken) {
    revokeToken(req.authToken);
  }
  res.status(200).json({
    success: true,
    message: 'Đã đăng xuất an toàn.',
  });
}

export function me(req: AuthenticatedRequest, res: Response): void {
  res.status(200).json({
    success: true,
    data: req.user,
  });
}
