import { Router } from 'express';
import { getDatabaseEngineInfo } from '../config/database.ts';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.ts';
import { asyncHandler } from '../middleware/errors.ts';
import {
  demoSession,
  forgotPassword,
  getSetupStatus,
  login,
  logout,
  me,
  register,
  registerCustomer,
  resetPassword,
  setupInitialAccounts,
} from '../controllers/authController.ts';
import { changePassword, getProfile, updateProfile } from '../controllers/profileController.ts';
import {
  cleanupDemoUsers,
  deleteAdminUser,
  listAdminUsers,
  updateAdminUserRole,
} from '../controllers/usersController.ts';
import { getDashboard } from '../controllers/dashboardController.ts';
import {
  createLanguage,
  deleteLanguage,
  getLanguage,
  listLanguages,
  updateLanguage,
} from '../controllers/languageController.ts';
import {
  bulkUpdateStatus,
  createDossier,
  deleteDossier,
  duplicateDossier,
  getDossier,
  listDossiers,
  updateDossier,
} from '../controllers/dossierController.ts';
import {
  createConstraint,
  deleteConstraint,
  getConstraint,
  listConstraints,
  testConstraints,
  updateConstraint,
} from '../controllers/constraintController.ts';
import {
  compareVersions,
  createVersion,
  deleteVersion,
  getVersion,
  listVersions,
  restoreVersion,
  updateVersion,
} from '../controllers/versionController.ts';
import {
  getDossierAnalysis,
  listAllAnalyses,
  runDossierAnalysis,
} from '../controllers/analysisController.ts';
import {
  downloadPostmanCollection,
  exportDossiersCsv,
  getApiContract,
} from '../controllers/exportController.ts';
import {
  convertRequestToDossier,
  deleteManagerRequest,
  getPublicCatalog,
  listCustomerRequests,
  listManagerRequests,
  respondCustomerRequest,
  submitPublicRequest,
  trackPublicRequest,
  updateManagerRequest,
} from '../controllers/requestController.ts';
import { translateText } from '../controllers/translateController.ts';
import {
  deleteAndroidApk,
  downloadAndroidApk,
  getAndroidAppInfo,
  updateAndroidApkUrl,
  uploadAndroidApk,
} from '../controllers/appDownloadController.ts';
import {
  createCustomer,
  getCustomerDetail,
  listCustomers,
  syncCustomersFromWorkspace,
  updateCustomer,
} from '../controllers/customerController.ts';
import {
  convertQuoteToDossier,
  createQuote,
  deleteQuote,
  listQuotes,
  updateQuote,
} from '../controllers/quoteController.ts';
import {
  adjustTransaction,
  createTransaction,
  exportFinanceCsv,
  listTransactions,
} from '../controllers/financeController.ts';
import {
  createHandover,
  deleteHandover,
  listHandovers,
  updateHandoverStatus,
} from '../controllers/handoverController.ts';
import {
  createCalendarEvent,
  createCollaborator,
  createTicket,
  deleteCalendarEvent,
  deleteCollaborator,
  deleteTicket,
  getCompanySettings,
  listAuditLogs,
  listCalendarEvents,
  listCollaborators,
  listNotifications,
  listTickets,
  markAllNotificationsRead,
  markNotificationRead,
  updateCalendarEvent,
  updateCollaborator,
  updateCompanySettings,
  updateTicket,
} from '../controllers/operationsController.ts';

const apiRouter = Router();
const requireManager = requireRole('translator', 'reviewer', 'admin');

// Public health, docs & customer portal routes
apiRouter.get('/health', (_req, res) => {
  const dbInfo = getDatabaseEngineInfo();
  res.status(200).json({
    success: true,
    status: 'ok',
    service: 'dichhoso-api',
    database: {
      mode: dbInfo.mode,
      name: dbInfo.databaseName,
      mongoStatus: dbInfo.mongoStatus,
      collections: dbInfo.collections,
    },
  });
});
apiRouter.get('/docs/contract', getApiContract);
apiRouter.get('/docs/postman', downloadPostmanCollection);
apiRouter.get('/public/catalog', getPublicCatalog);
apiRouter.post('/public/requests', optionalAuth, asyncHandler(submitPublicRequest));
apiRouter.get('/public/track', asyncHandler(trackPublicRequest));
apiRouter.post('/translate', optionalAuth, asyncHandler(translateText));
apiRouter.get('/app/android-info', getAndroidAppInfo);
apiRouter.get('/app/download/android.apk', downloadAndroidApk);
apiRouter.post('/app/android-apk', requireAuth, requireRole('admin'), uploadAndroidApk);
apiRouter.put('/app/android-apk-url', requireAuth, requireRole('admin'), asyncHandler(updateAndroidApkUrl));
apiRouter.delete('/app/android-apk', requireAuth, requireRole('admin'), deleteAndroidApk);

// Auth & Account Setup routes
apiRouter.get('/auth/setup-status', getSetupStatus);
apiRouter.post('/auth/setup-accounts', asyncHandler(setupInitialAccounts));
apiRouter.post('/auth/register-customer', asyncHandler(registerCustomer));
apiRouter.post('/auth/register', asyncHandler(register));
apiRouter.post('/auth/login', asyncHandler(login));
apiRouter.post('/auth/forgot-password', asyncHandler(forgotPassword));
apiRouter.post('/auth/reset-password', asyncHandler(resetPassword));
apiRouter.post('/auth/demo', asyncHandler(demoSession));
apiRouter.post('/auth/logout', requireAuth, asyncHandler(logout));
apiRouter.get('/auth/me', requireAuth, asyncHandler(me));

// Customer account routes
apiRouter.get('/customer/requests', requireAuth, asyncHandler(listCustomerRequests));
apiRouter.post('/customer/requests/:id/respond', requireAuth, asyncHandler(respondCustomerRequest));

// Protected profile routes (any authenticated user)
apiRouter.get('/profile', requireAuth, asyncHandler(getProfile));
apiRouter.put('/profile', requireAuth, asyncHandler(updateProfile));
apiRouter.put('/profile/password', requireAuth, asyncHandler(changePassword));

// Manager & translator workspace routes (customer role receives 403 Forbidden)
apiRouter.get('/dashboard', requireAuth, requireManager, asyncHandler(getDashboard));

// Languages CRUD
apiRouter.get('/languages', requireAuth, requireManager, asyncHandler(listLanguages));
apiRouter.post('/languages', requireAuth, requireManager, asyncHandler(createLanguage));
apiRouter.get('/languages/:id', requireAuth, requireManager, asyncHandler(getLanguage));
apiRouter.put('/languages/:id', requireAuth, requireManager, asyncHandler(updateLanguage));
apiRouter.delete('/languages/:id', requireAuth, requireManager, asyncHandler(deleteLanguage));

// Dossiers CRUD & Analysis
apiRouter.patch('/dossiers/bulk-status', requireAuth, requireManager, asyncHandler(bulkUpdateStatus));
apiRouter.get('/dossiers', requireAuth, requireManager, asyncHandler(listDossiers));
apiRouter.post('/dossiers', requireAuth, requireManager, asyncHandler(createDossier));
apiRouter.get('/dossiers/:id', requireAuth, requireManager, asyncHandler(getDossier));
apiRouter.put('/dossiers/:id', requireAuth, requireManager, asyncHandler(updateDossier));
apiRouter.delete('/dossiers/:id', requireAuth, requireManager, asyncHandler(deleteDossier));
apiRouter.post('/dossiers/:id/duplicate', requireAuth, requireManager, asyncHandler(duplicateDossier));
apiRouter.get('/dossiers/:id/analysis', requireAuth, requireManager, asyncHandler(getDossierAnalysis));
apiRouter.post('/dossiers/:id/analyze', requireAuth, requireManager, asyncHandler(runDossierAnalysis));
apiRouter.post('/dossiers/:id/versions', requireAuth, requireManager, asyncHandler(createVersion));

apiRouter.get('/analyses', requireAuth, requireManager, asyncHandler(listAllAnalyses));

// Constraints CRUD & Compliance Tester
apiRouter.post('/constraints/test', requireAuth, requireManager, asyncHandler(testConstraints));
apiRouter.get('/constraints', requireAuth, requireManager, asyncHandler(listConstraints));
apiRouter.post('/constraints', requireAuth, requireManager, asyncHandler(createConstraint));
apiRouter.get('/constraints/:id', requireAuth, requireManager, asyncHandler(getConstraint));
apiRouter.put('/constraints/:id', requireAuth, requireManager, asyncHandler(updateConstraint));
apiRouter.delete('/constraints/:id', requireAuth, requireManager, asyncHandler(deleteConstraint));

// Translation Versions CRUD, Diff & Restore
apiRouter.get('/versions/compare', requireAuth, requireManager, asyncHandler(compareVersions));
apiRouter.get('/versions', requireAuth, requireManager, asyncHandler(listVersions));
apiRouter.get('/versions/:id', requireAuth, requireManager, asyncHandler(getVersion));
apiRouter.put('/versions/:id', requireAuth, requireManager, asyncHandler(updateVersion));
apiRouter.delete('/versions/:id', requireAuth, requireManager, asyncHandler(deleteVersion));
apiRouter.post('/versions/:id/restore', requireAuth, requireManager, asyncHandler(restoreVersion));

// Manager client requests inbox
apiRouter.get('/requests', requireAuth, requireManager, asyncHandler(listManagerRequests));
apiRouter.put('/requests/:id', requireAuth, requireManager, asyncHandler(updateManagerRequest));
apiRouter.post('/requests/:id/convert', requireAuth, requireManager, asyncHandler(convertRequestToDossier));
apiRouter.delete('/requests/:id', requireAuth, requireManager, asyncHandler(deleteManagerRequest));

// Admin-only user management routes
const requireAdmin = requireRole('admin');
apiRouter.delete('/admin/users/demo/cleanup', requireAuth, requireAdmin, asyncHandler(cleanupDemoUsers));
apiRouter.get('/admin/users', requireAuth, requireAdmin, asyncHandler(listAdminUsers));
apiRouter.patch('/admin/users/:id/role', requireAuth, requireAdmin, asyncHandler(updateAdminUserRole));
apiRouter.delete('/admin/users/:id', requireAuth, requireAdmin, asyncHandler(deleteAdminUser));

// Customers CRM
apiRouter.post('/customers/sync', requireAuth, requireManager, asyncHandler(syncCustomersFromWorkspace));
apiRouter.get('/customers', requireAuth, requireManager, asyncHandler(listCustomers));
apiRouter.post('/customers', requireAuth, requireManager, asyncHandler(createCustomer));
apiRouter.get('/customers/:id', requireAuth, requireManager, asyncHandler(getCustomerDetail));
apiRouter.put('/customers/:id', requireAuth, requireManager, asyncHandler(updateCustomer));

// Quotes & Conversion to Dossier
apiRouter.get('/quotes', requireAuth, requireManager, asyncHandler(listQuotes));
apiRouter.post('/quotes', requireAuth, requireManager, asyncHandler(createQuote));
apiRouter.put('/quotes/:id', requireAuth, requireManager, asyncHandler(updateQuote));
apiRouter.post('/quotes/:id/convert', requireAuth, requireManager, asyncHandler(convertQuoteToDossier));
apiRouter.delete('/quotes/:id', requireAuth, requireManager, asyncHandler(deleteQuote));

// Finance / Ledger / Debt / Expenses
apiRouter.get('/finance/export/csv', requireAuth, requireManager, asyncHandler(exportFinanceCsv));
apiRouter.get('/finance/transactions', requireAuth, requireManager, asyncHandler(listTransactions));
apiRouter.post('/finance/transactions', requireAuth, requireManager, asyncHandler(createTransaction));
apiRouter.patch('/finance/transactions/:id/adjust', requireAuth, requireManager, asyncHandler(adjustTransaction));

// Handovers
apiRouter.get('/handovers', requireAuth, requireManager, asyncHandler(listHandovers));
apiRouter.post('/handovers', requireAuth, requireManager, asyncHandler(createHandover));
apiRouter.patch('/handovers/:id/status', requireAuth, requireManager, asyncHandler(updateHandoverStatus));
apiRouter.delete('/handovers/:id', requireAuth, requireManager, asyncHandler(deleteHandover));

// Collaborators
apiRouter.get('/collaborators', requireAuth, requireManager, asyncHandler(listCollaborators));
apiRouter.post('/collaborators', requireAuth, requireManager, asyncHandler(createCollaborator));
apiRouter.put('/collaborators/:id', requireAuth, requireManager, asyncHandler(updateCollaborator));
apiRouter.delete('/collaborators/:id', requireAuth, requireManager, asyncHandler(deleteCollaborator));

// Calendar Events
apiRouter.get('/calendar', requireAuth, requireManager, asyncHandler(listCalendarEvents));
apiRouter.post('/calendar', requireAuth, requireManager, asyncHandler(createCalendarEvent));
apiRouter.put('/calendar/:id', requireAuth, requireManager, asyncHandler(updateCalendarEvent));
apiRouter.delete('/calendar/:id', requireAuth, requireManager, asyncHandler(deleteCalendarEvent));

// Support Tickets & Revisions
apiRouter.get('/tickets', requireAuth, requireManager, asyncHandler(listTickets));
apiRouter.post('/tickets', requireAuth, requireManager, asyncHandler(createTicket));
apiRouter.put('/tickets/:id', requireAuth, requireManager, asyncHandler(updateTicket));
apiRouter.delete('/tickets/:id', requireAuth, requireManager, asyncHandler(deleteTicket));

// Notifications Center
apiRouter.patch('/notifications/read-all', requireAuth, requireManager, asyncHandler(markAllNotificationsRead));
apiRouter.get('/notifications', requireAuth, requireManager, asyncHandler(listNotifications));
apiRouter.patch('/notifications/:id/read', requireAuth, requireManager, asyncHandler(markNotificationRead));

// Immutable Audit Logs & Company Settings
apiRouter.get('/audit-logs', requireAuth, requireManager, asyncHandler(listAuditLogs));
apiRouter.get('/settings', requireAuth, requireManager, asyncHandler(getCompanySettings));
apiRouter.put('/settings', requireAuth, requireRole('admin'), asyncHandler(updateCompanySettings));

// Export
apiRouter.get('/export/csv', requireAuth, requireManager, asyncHandler(exportDossiersCsv));

// Unknown API route fallback
apiRouter.use((_req, res) => {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: 'Đường dẫn API không tồn tại.',
  });
});

export default apiRouter;
