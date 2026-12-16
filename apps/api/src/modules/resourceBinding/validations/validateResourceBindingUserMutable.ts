/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses primitive:errors
 */
import type { ResourceBindingTypeDefinition } from '@template/shared/resourceBinding';
import { makeError } from '#/lib/errors';

export const validateResourceBindingUserMutable = (
  bindingType: string,
  definition: ResourceBindingTypeDefinition,
): void => {
  if (definition.systemManaged) {
    throw makeError({
      status: 422,
      message: `Binding type '${bindingType}' is managed by the system and cannot be created or updated directly`,
    });
  }
};
