/**
 * @atlas
 * @kind utils
 * @partOf primitive:appEvents
 * @uses feature:contact, primitive:websockets
 */
import type { Contact } from '@template/db/generated/client/client';
import { STREAM_DEFINITIONS } from '@template/shared/ws';
import { parseRowWithRouteResponseSchema } from '#/appEvents/routeRow';
import { streamAppendHandoff } from '#/appEvents/streamAppendHandoff';
import type { WSHandoff } from '#/appEvents/types';
import { organizationReadManyContactsRoute } from '#/modules/organization/routes/organizationReadManyContacts';

const stream = STREAM_DEFINITIONS.organizationReadManyContacts;

export const parseOrganizationContactAppend = (contact: Contact) => {
  const row = parseRowWithRouteResponseSchema(organizationReadManyContactsRoute, contact);
  if (!row.updatedAt) throw new Error('Expected a versioned contact append');
  return { ...row, updatedAt: row.updatedAt };
};

export const organizationContactUpsert = (contact: Contact): WSHandoff[] | null =>
  contact.organizationId
    ? [
        streamAppendHandoff(
          stream,
          { id: contact.organizationId },
          'upsert',
          parseOrganizationContactAppend(contact),
        ),
      ]
    : null;

export const organizationContactRemove = (contact: Contact): WSHandoff[] | null =>
  contact.organizationId
    ? [streamAppendHandoff(stream, { id: contact.organizationId }, 'remove', { id: contact.id })]
    : null;
