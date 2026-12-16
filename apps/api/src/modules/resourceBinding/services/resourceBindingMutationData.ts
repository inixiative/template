/**
 * @atlas
 * @kind utils
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { Prisma } from '@template/db';
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import type { ResourceBindingSourceInput } from '#/modules/resourceBinding/validations/validateResourceBindingTypeAndSource';

export const resourceBindingSourceData = (input: ResourceBindingSourceInput) =>
  input.sourceModel === ResourceBindingSourceModel.url
    ? { sourceModel: ResourceBindingSourceModel.url, sourceArtifactId: null, url: input.url! }
    : {
        sourceModel: ResourceBindingSourceModel.Artifact,
        sourceArtifactId: input.sourceArtifactId!,
        url: null,
      };

export const resourceBindingJsonValue = (
  value: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined => {
  if (value === undefined) return undefined;
  return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);
};
