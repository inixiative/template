/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
export type ActorCandidateIds = {
  userIds: Set<string>;
  tokenIds: Set<string>;
};

export const emptyActorCandidateIds = (): ActorCandidateIds => ({
  userIds: new Set(),
  tokenIds: new Set(),
});

export const mergeActorCandidateIds = (
  ...sources: readonly ActorCandidateIds[]
): ActorCandidateIds => {
  const merged = emptyActorCandidateIds();
  for (const source of sources) {
    for (const id of source.userIds) merged.userIds.add(id);
    for (const id of source.tokenIds) merged.tokenIds.add(id);
  }
  return merged;
};
