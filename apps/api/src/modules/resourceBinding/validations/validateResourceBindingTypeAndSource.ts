/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses primitive:errors
 */
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import {
  type ResourceBindingTypeDefinition,
  resourceBindingTypeDefinition,
} from '@template/shared/resourceBinding';
import { makeError } from '#/lib/errors';

export type ResourceBindingSourceInput = {
  sourceModel: ResourceBindingSourceModel;
  sourceArtifactId?: string | null;
  url?: string | null;
};

export const validateResourceBindingTypeAndSource = (
  resourceModel: string,
  bindingType: string,
  source: ResourceBindingSourceInput,
): ResourceBindingTypeDefinition => {
  const definition = resourceBindingTypeDefinition(bindingType);
  if (!definition) {
    throw makeError({ status: 422, message: `Unknown bindingType '${bindingType}'` });
  }
  if (!(definition.resources as readonly string[]).includes(resourceModel)) {
    throw makeError({
      status: 422,
      message: `Binding type '${bindingType}' is not allowed on ${resourceModel}`,
    });
  }

  if (source.sourceModel === ResourceBindingSourceModel.url) {
    if (!definition.accepts.allowUrl) {
      throw makeError({
        status: 422,
        message: `Binding type '${bindingType}' does not accept URL sources`,
      });
    }
    if (!source.url) {
      throw makeError({ status: 422, message: 'url is required when sourceModel is url' });
    }
    try {
      if (new URL(source.url).protocol !== 'https:') {
        throw makeError({ status: 422, message: 'URL must use https' });
      }
    } catch (error) {
      if (error instanceof Error && 'status' in error) throw error;
      throw makeError({ status: 422, message: 'url must be a valid https URL' });
    }
    if (source.sourceArtifactId) {
      throw makeError({
        status: 422,
        message: 'sourceArtifactId must not be provided when sourceModel is url',
      });
    }
    return definition;
  }

  if (!source.sourceArtifactId) {
    throw makeError({
      status: 422,
      message: 'sourceArtifactId is required when sourceModel is Artifact',
    });
  }
  if (source.url) {
    throw makeError({
      status: 422,
      message: 'url must not be provided when sourceModel is Artifact',
    });
  }
  return definition;
};
