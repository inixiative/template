import type { PreflightCheck } from '../types';
import { buttonsHaveLinks } from './buttonsHaveLinks';
import { imagesHaveAlt } from './imagesHaveAlt';
import { imagesHaveSources } from './imagesHaveSources';
import { previewTextPresent } from './previewTextPresent';
import { renderWarningFindings } from './renderWarningFindings';
import { spamTriggerPhrases } from './spamTriggerPhrases';
import { subjectPresent } from './subjectPresent';
import { unresolvedLensPaths } from './unresolvedLensPaths';
import { unsubscribeLinkPresent } from './unsubscribeLinkPresent';

export { buttonsHaveLinks } from './buttonsHaveLinks';
export { imagesHaveAlt } from './imagesHaveAlt';
export { imagesHaveSources } from './imagesHaveSources';
export { previewTextPresent } from './previewTextPresent';
export { renderWarningFindings } from './renderWarningFindings';
export { SPAM_TRIGGER_PHRASES, spamTriggerPhrases } from './spamTriggerPhrases';
export { subjectPresent } from './subjectPresent';
export { unresolvedLensPaths } from './unresolvedLensPaths';
export { unsubscribeLinkPresent } from './unsubscribeLinkPresent';

export const ALL_PREFLIGHT_CHECKS: readonly PreflightCheck[] = [
  subjectPresent,
  previewTextPresent,
  unsubscribeLinkPresent,
  buttonsHaveLinks,
  imagesHaveAlt,
  imagesHaveSources,
  unresolvedLensPaths,
  renderWarningFindings,
  spamTriggerPhrases,
];

export const SOURCE_LOCATED_CHECKS: readonly PreflightCheck[] = [
  buttonsHaveLinks,
  imagesHaveAlt,
  imagesHaveSources,
];
