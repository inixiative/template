/**
 * @atlas
 * @kind schema
 * @partOf feature:contact
 * @uses infrastructure:prisma
 */
import { ContactScalarSchema } from '@template/db';

export const contactReadSchema = ContactScalarSchema.partial().required({ id: true });
