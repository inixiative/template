/**
 * @atlas
 * @kind route
 * @partOf superadmin
 * @uses feature:auditLogs, primitive:caching, feature:auth, feature:contact, feature:email, feature:inquiry, feature:tenancy, feature:webhooks
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { validateSuperadmin } from '#/middleware/validations/validateSuperadmin';
import { adminAuditLogRouter } from '#/modules/admin/auditLog';
import { adminCacheRouter } from '#/modules/admin/cache';
import { adminCronJobRouter } from '#/modules/admin/cronJob';
import { adminJobRouter } from '#/modules/admin/job';
import { adminAuthProviderRouter } from '#/modules/authProvider';
import { adminBillingAccountRouter } from '#/modules/billingAccount';
import { adminBillingResourceRouter } from '#/modules/billingResource';
import { adminContactRouter } from '#/modules/contact';
import { adminEmailComponentRouter } from '#/modules/emailComponent';
import { adminEmailTemplateRouter } from '#/modules/emailTemplate';
import { adminInquiryRouter } from '#/modules/inquiry';
import { adminIntegrationRouter } from '#/modules/integration';
import { adminOrganizationRouter } from '#/modules/organization';
import { adminProjectRouter } from '#/modules/project';
import { adminProjectIntegrationRouter } from '#/modules/projectIntegration';
import { adminSettingRouter } from '#/modules/setting';
import { adminSpaceRouter } from '#/modules/space';
import { adminUserRouter } from '#/modules/user';
import { adminWebhookSubscriptionRouter } from '#/modules/webhookSubscription';
import type { AppEnv } from '#/types/appEnv';

export const adminRouter = new OpenAPIHono<AppEnv>();

adminRouter.use('*', validateSuperadmin);

adminRouter.route('/auditLog', adminAuditLogRouter);
adminRouter.route('/authProvider', adminAuthProviderRouter);
adminRouter.route('/cache', adminCacheRouter);
adminRouter.route('/contact', adminContactRouter);
adminRouter.route('/cronJob', adminCronJobRouter);
adminRouter.route('/emailComponent', adminEmailComponentRouter);
adminRouter.route('/emailTemplate', adminEmailTemplateRouter);
adminRouter.route('/job', adminJobRouter);
adminRouter.route('/inquiry', adminInquiryRouter);
adminRouter.route('/integration', adminIntegrationRouter);
adminRouter.route('/organization', adminOrganizationRouter);
adminRouter.route('/space', adminSpaceRouter);
adminRouter.route('/user', adminUserRouter);
adminRouter.route('/webhookSubscription', adminWebhookSubscriptionRouter);
adminRouter.route('/project', adminProjectRouter);
adminRouter.route('/projectIntegration', adminProjectIntegrationRouter);
adminRouter.route('/setting', adminSettingRouter);
adminRouter.route('/billingAccount', adminBillingAccountRouter);
adminRouter.route('/billingResource', adminBillingResourceRouter);
