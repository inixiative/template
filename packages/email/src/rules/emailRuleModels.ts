/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

// Pure email lens model names kept apart from emailLens.ts (which pulls @template/db)
// so browser-safe helpers like emailFieldLabels can read them without dragging Prisma into UI bundles.
export const EMAIL_MAP_NAME = 'email';
export const EMAIL_SURFACE_ROOT = 'Email';
export const EMAIL_DATA_MODEL = 'EmailData';
export const EMAIL_SYSTEM_MODEL = 'EmailSystem';
