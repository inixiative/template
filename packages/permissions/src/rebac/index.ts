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
export { check, makeCheck, recordAdmissions } from './check';
export { entitlementInputSchema, entitlementInputsSchema } from './entitlementInputSchema';
export { schemaMap } from './schema';
export type {
  ActionRule,
  AdditionalRules,
  Admission,
  AdmittedActors,
  AdmittedRecordsOptions,
} from './types';
