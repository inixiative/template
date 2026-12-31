/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { ApiError } from '@inixiative/api-client';
import { acceptedCredentialMethods } from '@inixiative/integrations/catalog/acceptedCredentialMethods';
import { integrationFamilyDefinition } from '@inixiative/integrations/catalog/integrationFamilyDefinition';
import type { RenewalOwner } from '@inixiative/integrations/credentials/renewalOwner';
import { validateCredentialSecret } from '@inixiative/integrations/credentials/validateCredentialSecret';
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { fetchCredentialResource } from '#/lib/credentials/fetchCredentialResource';
import { redactCredential } from '#/lib/credentials/redactCredential';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { credentialUpdateRoute } from '#/modules/credential/routes/credentialUpdate';
import { claimRefreshToken } from '#/modules/credential/services/claimRefreshToken';
import { replaceCredentialSecret } from '#/modules/credential/services/replaceCredentialSecret';

const acceptedMethodsForOwner = (owner: RenewalOwner | null): string[] => {
  if (!owner) return [];
  if ('provider' in owner) return acceptedCredentialMethods(owner.provider);
  return integrationFamilyDefinition(owner.integrationFamily)?.authMethods ?? [];
};

export const credentialUpdateController = makeController(
  credentialUpdateRoute,
  async (c, respond) => {
    const record = contextResource<'credential'>(c);
    c.header('Cache-Control', 'no-store');
    const { name, secret, grantedScopes, expiresAt } = c.req.valid('json');
    if (expiresAt && new Date(expiresAt) <= new Date()) {
      throw makeError({ status: 400, message: 'Credential already expired' });
    }
    const credential = await db.txn(async () => {
      await db.findForUpdate(record.resourceModel, { id: record.resourceId });
      const current = await db.credential.findUnique({ where: { id: record.id } });
      if (!current) {
        throw makeError({
          status: 409,
          message: 'Revoked credentials cannot be reconnected; add a new credential',
        });
      }
      const resource = await fetchCredentialResource(current);
      if (secret) {
        const owner = resource.renewalOwner;
        if (owner) {
          const accepted = acceptedMethodsForOwner(owner);
          if (!accepted.includes(current.method)) {
            throw makeError({ status: 400, message: 'Unsupported credential method' });
          }
          try {
            validateCredentialSecret(
              current.method,
              secret,
              'provider' in owner ? owner.provider : owner.integrationFamily,
            );
          } catch (error) {
            if (error instanceof ApiError) throw makeError({ status: 400, message: error.message });
            throw error;
          }
          try {
            if (secret.oauth) await claimRefreshToken(current.id, owner, secret.oauth.refreshToken);
          } catch (error) {
            if (error instanceof ApiError) throw makeError({ status: 409, message: error.code });
            throw error;
          }
        }
        return await replaceCredentialSecret(
          current,
          secret,
          expiresAt === undefined ? current.expiresAt : expiresAt,
          {
            ...(name !== undefined ? { name } : {}),
            ...(grantedScopes !== undefined ? { grantedScopes } : {}),
          },
        );
      }
      return await db.credential.update({
        where: { id: current.id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(grantedScopes !== undefined ? { grantedScopes } : {}),
          ...(expiresAt !== undefined ? { expiresAt: expiresAt ? new Date(expiresAt) : null } : {}),
        },
      });
    });
    return respond.ok(redactCredential(credential));
  },
);
