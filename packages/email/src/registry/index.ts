/**
 * @atlas
 * @kind barrel
 * @partOf feature:email
 * @uses none
 */
export { emailLensFor, fetchStoredLensAndBuildEmailLens } from './emailLensFor';
export {
  type EmailEntry,
  emailTemplateRegistry,
  narrowSlotLensToRowsMatchingOrThrow,
  type RecipientTarget,
  type RenderIssuePolicy,
  type RenderSpec,
  renderPolicyFor,
} from './emailTemplateRegistry';
export { type EmailTemplateLensSurface, fetchEmailTemplateLens } from './fetchEmailTemplateLens';
export type { CommunicationLogSenderModel, Sender } from './sender';
export { senderLensOwner } from './senderLensOwner';
