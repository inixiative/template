export {
  type ActorGrant,
  type ActorRequirement,
  type EntitlementCandidate,
  entitlementProblem,
  pseudoRecordsBelowAnchor,
  pseudoRecordsOfEntitlement,
  relationDelegationResources,
  resourceDelegationActions,
  validateActionRule,
} from '@inixiative/permissions';
export { admittedActors, makeAdmittedActors } from './admittedActors';
export {
  type AdmittedRecordsCallOptions,
  admittedRecords,
  makeAdmittedRecords,
} from './admittedRecords';
export { canGrantEntitlement } from './canGrantEntitlement';
export { check, makeCheck } from './check';
export { entitlementInputSchema, entitlementInputsSchema } from './entitlementInputSchema';
export { schemaMap } from './schema';
export type {
  ActionRule,
  AdditionalRules,
  AdmittedActors,
  AdmittedRecordsOptions,
} from './types';
