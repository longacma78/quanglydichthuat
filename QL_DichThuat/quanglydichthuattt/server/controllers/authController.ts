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
import type { User, UserEnvironment } from '../models/types.ts';

const ENVIRONMENT_VALUES: [UserEnvironment, ...UserEnvironment[]] = [
  'student',
  'teacher',
  'office',
  'business',
  'organization',
  'freelancer',
  'research',
  'personal',
  'other',
];

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9._-]{3,32}$/,
    'Tên tài khoản (TK) gồm 3–32 ký tự chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.',
  );

const phoneSchema = z
  .string()
  .trim()
  .refine((val) => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 15;
  }, 'Số điện thoại không hợp lệ (cần từ 8 đến 15 chữ số).');

const environmentSchema = z.enum(ENVIRONMENT_VALUES);

const registerSchema = z.object({
  username: usernameSchema,
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.').max(128),
  lastName: z.string().trim().min(1, 'Vui lòng nhập họ.').max(50),
  firstName: z.string().trim().min(1, 'Vui lòng nhập tên.').max(50),
  phone: phoneSchema,
  email: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  environment: environmentSchema,
  title: z.string().trim().max(80).optional(),
  organization: z.string().trim().max(100).optional(),
  seedSampleData: z.boolean().optional(),
});

const registerCustomerSchema = z.object({
  username: usernameSchema,
  password: z.string().min(6, 'Mật khẩu phải có ít nhất 6 ký tự.').max(128),
  lastName: z.string().trim().min(1, 'Vui lòng nhập họ.').max(50),
  firstName: z.string().trim().min(1, 'Vui lòng nhập tên.').max(50),
  phone: phoneSchema,
  email: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  environment: environmentSchema,
  organization: z.string().trim().max(100).optional(),
});

const loginSchema = z.object({
  identifier: z.string().trim().max(160).optional(),
  username: z.string().trim().max(160).optional(),
  email: z.string().trim().max(160).optional(),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập TK hoặc email đã đăng ký.').max(160),
  email: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  phone: z.string().trim().max(24).optional(),
});

const resetPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Vui lòng nhập TK hoặc email.').max(160),
  email: z.string().trim().toLowerCase().email('Địa chỉ email không hợp lệ.'),
  resetCode: z.string().trim().regex(/^\d{6}$/, 'Mã xác nhận gồm đúng 6 chữ số.'),
  newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự.').max(128),
});

const ENVIRONMENT_TITLES: Record<UserEnvironment, string> = {
  student: 'Học sinh / Sinh viên',
  teacher: 'Giáo viên / Giảng viên',
  office: 'Nhân viên văn phòng',
  business: 'Doanh nghiệp / Công ty',
  organization: 'Tổ chức / Cơ quan',
  freelancer: 'Biên dịch viên tự do',
  research: 'Nghiên cứu sinh / Học thuật',
  personal: 'Cá nhân',
  other: 'Người dùng',
};

// Short-lived in-memory password reset codes (SHA-256 hashed, single-use, 10-min TTL).
const RESET_CODE_TTL_MS = 10 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;
const FORGOT_WINDOW_MS = 10 * 60 * 1000;
const FORGOT_MAX_PER_WINDOW = 8;

const resetEntries = new Map<string, { codeHash: string; expiresAt: number; attempts: number }>();
const forgotRateHits = new Map<string, number[]>();

function hashText(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf-8').digest('hex');
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '');
}

function checkForgotRateLimit(ip: string): void {
  const now = Date.now();
  const hits = (forgotRateHits.get(ip) ?? []).filter((t) => now - t < FORGOT_WINDOW_MS);
  if (hits.length >= FORGOT_MAX_PER_WINDOW) {
    throw new AppError(
      429,
      'RATE_LIMITED',
      'Bạn đã gửi yêu cầu khôi phục mật khẩu quá nhiều lần. Vui lòng thử lại sau vài phút.',
    );
  }
  hits.push(now);
  forgotRateHits.set(ip, hits);
}

function getAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || 'admin1234').trim().toLowerCase();
}

function getCustomerUsername(): string {
  return (process.env.CUSTOMER_USERNAME || 'khach1234').trim().toLowerCase();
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

function findUserByIdentifier(users: User[], identifier: string): User | undefined {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return undefined;
  return users.find(
    (u) =>
      (u.username && u.username.toLowerCase() === normalized) ||
      u.email.toLowerCase() === normalized,
  );
}

function isReservedUsername(username: string): boolean {
  return username === getAdminUsername() || username === getCustomerUsername();
}

function isReservedEmail(email: string): boolean {
  return email === getAdminEmail() || email === getCustomerEmail();
}

export function register(req: Request, res: Response): void {
  const input = registerSchema.parse(req.body);
  const db = getDb();

  if (isReservedUsername(input.username)) {
    throw new AppError(
      409,
      'RESERVED_USERNAME',
      'Tên tài khoản này được hệ thống dành riêng. Vui lòng chọn TK khác.',
    );
  }
  if (isReservedEmail(input.email)) {
    throw new AppError(
      409,
      'RESERVED_EMAIL',
      'Email này được hệ thống dành riêng. Vui lòng dùng email khác.',
    );
  }
  if (db.users.some((u) => u.username && u.username.toLowerCase() === input.username)) {
    throw new AppError(409, 'USERNAME_EXISTS', 'Tên tài khoản (TK) này đã tồn tại.');
  }
  if (db.users.some((u) => u.email.toLowerCase() === input.email)) {
    throw new AppError(409, 'EMAIL_EXISTS', 'Địa chỉ email này đã được đăng ký.');
  }

  const { hash, salt } = hashPassword(input.password);
  const now = new Date().toISOString();
  const fullName = `${input.lastName} ${input.firstName}`.trim();
  const user: User = {
    id: crypto.randomUUID(),
    username: input.username,
    email: input.email,
    firstName: input.firstName,
    lastName: input.lastName,
    fullName,
    phone: input.phone,
    environment: input.environment,
    role: 'translator',
    title: input.title || ENVIRONMENT_TITLES[input.environment] || 'Biên dịch viên',
    organization: input.organization || ENVIRONMENT_TITLES[input.environment] || 'Phòng Biên dịch Độc lập',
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

const setupAccountsSchema = z.object({
  adminPassword: z.string().min(8, 'Mật khẩu quản trị phải có ít nhất 8 ký tự.').max(128),
  adminName: z.string().trim().min(2).max(80).optional(),
  customerPassword: z
    .string()
    .min(6, 'Mật khẩu khách hàng phải có ít nhất 6 ký tự.')
    .max(128)
    .optional(),
  customerName: z.string().trim().min(2).max(80).optional(),
});

export function getSetupStatus(_req: Request, res: Response): void {
  const db = getDb();
  const adminUsername = getAdminUsername();
  const customerUsername = getCustomerUsername();
  const adminEmail = getAdminEmail();
  const customerEmail = getCustomerEmail();
  const adminViaEnv = Boolean(process.env.ADMIN_PASSWORD);
  const customerViaEnv = Boolean(process.env.CUSTOMER_PASSWORD);
  const hasAdminInDb = db.users.some((u) => u.role === 'admin');
  const hasCustomerInDb = db.users.some(
    (u) =>
      u.role === 'customer' &&
      ((u.username && u.username.toLowerCase() === customerUsername) ||
        u.email.toLowerCase() === customerEmail),
  );

  res.status(200).json({
    success: true,
    data: {
      adminUsername,
      customerUsername,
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
      'Tài khoản quản trị đã được thiết lập. Vui lòng đăng nhập bằng TK và MK.',
    );
  }

  const input = setupAccountsSchema.parse(req.body);
  const now = new Date().toISOString();
  const adminUsername = getAdminUsername();
  const customerUsername = getCustomerUsername();
  const adminEmail = getAdminEmail();
  const customerEmail = getCustomerEmail();

  if (
    db.users.some(
      (u) =>
        u.email.toLowerCase() === adminEmail ||
        (u.username && u.username.toLowerCase() === adminUsername),
    )
  ) {
    throw new AppError(409, 'ACCOUNT_EXISTS', 'Tài khoản quản trị đã tồn tại trong hệ thống.');
  }

  const adminCreds = hashPassword(input.adminPassword);
  const adminUser: User = {
    id: crypto.randomUUID(),
    username: adminUsername,
    email: adminEmail,
    firstName: 'Quản trị',
    lastName: 'Hệ thống',
    fullName: input.adminName || 'Quản trị viên Hệ thống',
    environment: 'organization',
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
  const createdAccounts: string[] = [adminUsername];

  if (
    input.customerPassword &&
    !process.env.CUSTOMER_PASSWORD &&
    !db.users.some(
      (u) =>
        u.email.toLowerCase() === customerEmail ||
        (u.username && u.username.toLowerCase() === customerUsername),
    )
  ) {
    const custCreds = hashPassword(input.customerPassword);
    const customerUser: User = {
      id: crypto.randomUUID(),
      username: customerUsername,
      email: customerEmail,
      firstName: 'DịchHồSơ',
      lastName: 'Khách hàng',
      fullName: input.customerName || 'Khách hàng DịchHồSơ',
      environment: 'personal',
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
    createdAccounts.push(customerUsername);
  }

  saveDb();
  seedWorkspaceForOwner(adminUser.id, adminUser.fullName);

  const token = issueToken(adminUser);
  res.status(201).json({
    success: true,
    message:
      createdAccounts.length > 1
        ? `Đã thiết lập tài khoản Quản trị (${adminUsername}) và tài khoản Khách hàng (${customerUsername}) thành công.`
        : `Đã thiết lập tài khoản Quản trị (${adminUsername}) thành công.`,
    data: {
      token,
      user: toPublicUser(adminUser),
      createdAccounts,
    },
  });
}

export function registerCustomer(req: Request, res: Response): void {
  const input = registerCustomerSchema.parse(req.body);
  const db = getDb();

  if (isReservedUsername(input.username)) {
    throw new AppError(
      409,
      'RESERVED_USERNAME',
      'Tên tài khoản này được hệ thống dành riêng. Vui lòng chọn TK khác.',
    );
  }
  if (isReservedEmail(input.email)) {
    throw new AppError(
      409,
      'RESERVED_EMAIL',
      'Email này được hệ thống dành riêng. Vui lòng dùng email khác.',
    );
  }
  if (db.users.some((u) => u.username && u.username.toLowerCase() === input.username)) {
    throw new AppError(409, 'USERNAME_EXISTS', 'Tên tài khoản (TK) này đã được đăng ký.');
  }
  if (db.users.some((u) => u.email.toLowerCase() === input.email)) {
    throw new AppError(409, 'EMAIL_EXISTS', 'Địa chỉ email này đã được đăng ký.');
  }

  const { hash, salt } = hashPassword(input.password);
  const now = new Date().toISOString();
  const fullName = `${input.lastName} ${input.firstName}`.trim();
  const user: User = {
    id: crypto.randomUUID(),
    username: input.username,
    email: input.email,
    firstName: input.firstName,
    lastName: input.lastName,
    fullName,
    phone: input.phone,
    environment: input.environment,
    role: 'customer',
    title: ENVIRONMENT_TITLES[input.environment] || 'Khách hàng',
    organization: input.organization || ENVIRONMENT_TITLES[input.environment] || 'Khách hàng cá nhân',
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
  const rawIdentifier = (input.identifier || input.username || input.email || '').trim().toLowerCase();
  if (!rawIdentifier) {
    throw new AppError(400, 'MISSING_IDENTIFIER', 'Vui lòng nhập tài khoản (TK) hoặc email.');
  }

  const db = getDb();
  const adminUsername = getAdminUsername();
  const adminEmail = getAdminEmail();
  const envAdminPassword = process.env.ADMIN_PASSWORD;
  const customerUsername = getCustomerUsername();
  const customerEmail = getCustomerEmail();
  const envCustomerPassword = process.env.CUSTOMER_PASSWORD;

  // Server-configured env password always overrides any claimed fallback hash.
  if ((rawIdentifier === adminUsername || rawIdentifier === adminEmail) && envAdminPassword) {
    if (!safeEqualStrings(input.password, envAdminPassword)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Tài khoản (TK) hoặc mật khẩu (MK) không chính xác.');
    }
    let user = db.users.find(
      (u) =>
        (u.username && u.username.toLowerCase() === adminUsername) ||
        u.email.toLowerCase() === adminEmail,
    );
    if (!user) {
      const now = new Date().toISOString();
      const creds = hashPassword(crypto.randomBytes(24).toString('hex'));
      user = {
        id: crypto.randomUUID(),
        username: adminUsername,
        email: adminEmail,
        firstName: 'Quản trị',
        lastName: 'Hệ thống',
        fullName: 'Quản trị viên Hệ thống',
        environment: 'organization',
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
    } else if (user.role !== 'admin' || !user.username) {
      user.role = 'admin';
      user.username = user.username || adminUsername;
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

  if (
    (rawIdentifier === customerUsername || rawIdentifier === customerEmail) &&
    envCustomerPassword
  ) {
    if (!safeEqualStrings(input.password, envCustomerPassword)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Tài khoản (TK) hoặc mật khẩu (MK) không chính xác.');
    }
    let user = db.users.find(
      (u) =>
        (u.username && u.username.toLowerCase() === customerUsername) ||
        u.email.toLowerCase() === customerEmail,
    );
    if (!user) {
      const now = new Date().toISOString();
      const creds = hashPassword(crypto.randomBytes(24).toString('hex'));
      user = {
        id: crypto.randomUUID(),
        username: customerUsername,
        email: customerEmail,
        firstName: 'DịchHồSơ',
        lastName: 'Khách hàng',
        fullName: 'Khách hàng DịchHồSơ',
        environment: 'personal',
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
    } else if (!user.username) {
      user.username = customerUsername;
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

  const user = findUserByIdentifier(db.users, rawIdentifier);
  if (!user || !verifyPassword(input.password, user.passwordSalt, user.passwordHash)) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Tài khoản (TK) hoặc mật khẩu (MK) không chính xác.');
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

export function forgotPassword(req: Request, res: Response): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  checkForgotRateLimit(ip);

  const input = forgotPasswordSchema.parse(req.body);
  const rawIdentifier = input.identifier.trim().toLowerCase();
  const db = getDb();

  const adminUsername = getAdminUsername();
  const adminEmail = getAdminEmail();
  const customerUsername = getCustomerUsername();
  const customerEmail = getCustomerEmail();

  if (rawIdentifier === adminUsername || rawIdentifier === adminEmail) {
    throw new AppError(
      403,
      'ADMIN_RESET_RESTRICTED',
      'Tài khoản Quản trị không hỗ trợ đặt lại mật khẩu tự động. Vui lòng cập nhật biến môi trường ADMIN_PASSWORD trên máy chủ.',
    );
  }

  const user = findUserByIdentifier(db.users, rawIdentifier);
  if (user?.role === 'admin') {
    throw new AppError(
      403,
      'ADMIN_RESET_RESTRICTED',
      'Tài khoản Quản trị không hỗ trợ đặt lại mật khẩu tự động. Vui lòng cập nhật biến môi trường ADMIN_PASSWORD trên máy chủ.',
    );
  }

  if (
    process.env.CUSTOMER_PASSWORD &&
    (rawIdentifier === customerUsername || rawIdentifier === customerEmail)
  ) {
    throw new AppError(
      403,
      'ENV_MANAGED_ACCOUNT',
      'Tài khoản này đang được cấu hình qua biến môi trường CUSTOMER_PASSWORD trên máy chủ.',
    );
  }

  if (!user || user.email.toLowerCase() !== input.email) {
    throw new AppError(
      404,
      'ACCOUNT_NOT_MATCHED',
      'Không tìm thấy tài khoản khớp với TK và email đã nhập.',
    );
  }

  if (user.phone) {
    const providedPhone = normalizePhone(input.phone || '');
    if (!providedPhone || providedPhone !== normalizePhone(user.phone)) {
      throw new AppError(
        400,
        'PHONE_MISMATCH',
        'Vui lòng nhập đúng số điện thoại đã đăng ký của tài khoản.',
      );
    }
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  resetEntries.set(user.id, {
    codeHash: hashText(code),
    expiresAt: Date.now() + RESET_CODE_TTL_MS,
    attempts: 0,
  });

  res.status(200).json({
    success: true,
    message:
      'Đã tạo mã xác nhận đặt lại mật khẩu (hiệu lực 10 phút). Hiện ứng dụng chưa nối máy chủ email SMTP nên mã được hiển thị trực tiếp bên dưới để thử nghiệm.',
    data: {
      expiresInMinutes: 10,
      deliveryMode: 'preview',
      previewCode: code,
      accountHint: user.username || user.email,
    },
  });
}

export function resetPassword(req: Request, res: Response): void {
  const input = resetPasswordSchema.parse(req.body);
  const rawIdentifier = input.identifier.trim().toLowerCase();
  const db = getDb();

  const user = findUserByIdentifier(db.users, rawIdentifier);
  if (!user || user.email.toLowerCase() !== input.email) {
    throw new AppError(400, 'INVALID_RESET_REQUEST', 'Thông tin khôi phục mật khẩu không khớp.');
  }
  if (user.role === 'admin') {
    throw new AppError(
      403,
      'ADMIN_RESET_RESTRICTED',
      'Tài khoản Quản trị không hỗ trợ đặt lại mật khẩu tự động.',
    );
  }
  if (
    process.env.CUSTOMER_PASSWORD &&
    (rawIdentifier === getCustomerUsername() || rawIdentifier === getCustomerEmail())
  ) {
    throw new AppError(
      403,
      'ENV_MANAGED_ACCOUNT',
      'Tài khoản này đang được cấu hình qua biến môi trường CUSTOMER_PASSWORD.',
    );
  }

  const entry = resetEntries.get(user.id);
  if (!entry || Date.now() > entry.expiresAt) {
    resetEntries.delete(user.id);
    throw new AppError(
      400,
      'RESET_CODE_EXPIRED',
      'Mã xác nhận không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu mã mới.',
    );
  }

  entry.attempts += 1;
  if (entry.attempts > RESET_MAX_ATTEMPTS) {
    resetEntries.delete(user.id);
    throw new AppError(
      429,
      'TOO_MANY_ATTEMPTS',
      'Bạn đã nhập sai mã quá số lần cho phép. Vui lòng yêu cầu mã xác nhận mới.',
    );
  }

  const submittedHash = Buffer.from(hashText(input.resetCode), 'hex');
  const storedHash = Buffer.from(entry.codeHash, 'hex');
  if (submittedHash.length !== storedHash.length || !crypto.timingSafeEqual(submittedHash, storedHash)) {
    throw new AppError(400, 'INVALID_RESET_CODE', 'Mã xác nhận chưa chính xác.');
  }

  resetEntries.delete(user.id);
  const { hash, salt } = hashPassword(input.newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  user.updatedAt = new Date().toISOString();
  saveDb();

  res.status(200).json({
    success: true,
    message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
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
    username: `demo_${shortId}`,
    email: `demo-${shortId}@dichhoso.local`,
    firstName: 'Minh Anh',
    lastName: 'Nguyễn',
    fullName: 'Nguyễn Minh Anh',
    environment: 'freelancer',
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
