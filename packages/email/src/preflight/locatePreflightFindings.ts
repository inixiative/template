/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { PREFLIGHT_FIELD_CODES } from '@template/email/preflight/preflightFieldCodes';
import type {
  PreflightDraft,
  PreflightFinding,
  PreflightSourceRange,
  PreflightTarget,
} from '@template/email/preflight/types';
import { visitTemplateBlocks } from '@template/email/render/conditionParser/visitTemplateBlocks';
import { ruleFieldPaths } from '@template/email/rules/ruleFieldPaths';
import { tokenFieldPaths } from '@template/email/rules/tokenFieldPaths';
import { groupBy } from 'lodash-es';

const TARGET_BY_CODE: Record<string, PreflightTarget> = {
  'subject.missing': 'subject',
  'previewText.missing': 'previewText',
};

export type LocatePreflightFindingsContext = {
  draft: PreflightDraft;
  checkedMjml: string;
  draftFindings: PreflightFinding[];
};

const indexFieldOccurrences = (source: string): Map<string, PreflightSourceRange[]> => {
  const index = new Map<string, PreflightSourceRange[]>();
  const add = (path: string, range: PreflightSourceRange) =>
    index.set(path, [...(index.get(path) ?? []), range]);
  const addBlock = (paths: string[], block: PreflightSourceRange) => {
    for (const path of new Set(paths)) add(path, block);
  };
  visitTemplateBlocks(source, {
    text: (text, { bindings }, from) => {
      for (const token of tokenFieldPaths(text, bindings)) {
        add(token.path, { from: from + token.index, to: from + token.index + token.length });
      }
    },
    branch: ({ kind, rule }, _branchIndex, { from, to }, { bindings }) => {
      if (kind !== 'else' && rule) addBlock(ruleFieldPaths(rule, bindings), { from, to });
    },
    loop: ({ filter }, { iterated, bindings }, { from, to }) => {
      addBlock(
        [...(iterated ? [iterated] : []), ...(filter ? ruleFieldPaths(filter, bindings) : [])],
        { from, to },
      );
    },
  });
  return index;
};

const sliceOf = (text: string, range: PreflightSourceRange | undefined) =>
  range ? text.slice(range.from, range.to) : null;

const sourceTwinRanges = (
  finding: PreflightFinding,
  checkedSame: PreflightFinding[],
  sourceSame: PreflightFinding[],
  context: LocatePreflightFindingsContext,
): PreflightSourceRange[] | null => {
  if (checkedSame.length !== sourceSame.length) return null;
  const twin = sourceSame[checkedSame.indexOf(finding)];
  const isSameElement =
    sliceOf(context.checkedMjml, finding.ranges?.[0]) ===
    sliceOf(context.draft.mjml, twin?.ranges?.[0]);
  return isSameElement && twin?.ranges?.length ? twin.ranges : null;
};

export const locatePreflightFindings = (
  findings: PreflightFinding[],
  context: LocatePreflightFindingsContext,
): PreflightFinding[] => {
  const sourceFields = indexFieldOccurrences(context.draft.mjml);
  const subjectFields = indexFieldOccurrences(context.draft.subject);
  const checkedByCode = groupBy(findings, 'code');
  const sourceByCode = groupBy(context.draftFindings, 'code');

  return findings.map((finding): PreflightFinding => {
    const target = TARGET_BY_CODE[finding.code];
    if (target) return { ...finding, ranges: undefined, target };
    if (finding.ranges !== undefined) {
      const ranges = sourceTwinRanges(
        finding,
        checkedByCode[finding.code] ?? [],
        sourceByCode[finding.code] ?? [],
        context,
      );
      return ranges ? { ...finding, ranges } : { ...finding, ranges: undefined, target: 'email' };
    }
    if (PREFLIGHT_FIELD_CODES.has(finding.code) && finding.location) {
      const ranges = sourceFields.get(finding.location);
      if (ranges?.length) return { ...finding, ranges };
      if (subjectFields.has(finding.location)) return { ...finding, target: 'subject' };
    }
    return { ...finding, target: 'email' };
  });
};
