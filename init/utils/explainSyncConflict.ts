import { ApiError } from '@inixiative/api-client';

const disableSecretDeletion = 'syncOptions.disableSecretDeletion';

const fieldGuidance = (field: string) =>
  field === disableSecretDeletion
    ? `  - ${field}: turn on "Disable Secret Deletion" on this sync in Infisical, then continue`
    : `  - ${field}: change it on this sync in Infisical to match this project (or delete the sync), then continue`;

export const explainSyncConflict =
  (syncName: string) =>
  (error: unknown): never => {
    if (!(error instanceof ApiError) || error.code !== 'conflict') throw error;
    const fields = (error.detail ?? disableSecretDeletion).split(', ').filter(Boolean);
    throw new Error(
      `Infisical sync "${syncName}" exists with mismatched config:\n${fields.map(fieldGuidance).join('\n')}`,
    );
  };
