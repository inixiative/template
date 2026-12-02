/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import type { PreflightTarget } from '@template/email/preflight/types';
import type { EmailBlock, EmailBlockDocument } from '@template/ui/lib/email/emailBlockTypes';
import type { PreflightFindingGroup } from '@template/ui/lib/email/preflightReportTypes';
import { UNEDITABLE_PART_REASON } from '@template/ui/lib/email/uneditablePartReason';
import { uniq } from 'lodash-es';

export type EmailErrorItem = {
  key: string;
  message: string;
  blockKey: string | null;
  target: PreflightTarget | null;
};

export type LocatedEmailErrors = {
  items: EmailErrorItem[];
  byBlock: Map<string, string[]>;
  subject: string[];
  previewText: string[];
};

const blockAt = (blocks: EmailBlock[], offset: number) =>
  blocks.find((block) => block.range.from <= offset && offset < block.range.to) ?? null;

export const locateEmailErrors = (
  groups: readonly PreflightFindingGroup[],
  document: EmailBlockDocument,
): LocatedEmailErrors => {
  const blocks = document.groups.flatMap((group) => group.blocks);
  const byBlock = new Map<string, string[]>();
  const subject: string[] = [];
  const previewText: string[] = [];
  const items: EmailErrorItem[] = [];

  for (const group of groups.filter((candidate) => candidate.severity === 'error')) {
    const ranges = group.ranges ?? [];
    const placed = ranges.map((range) => blockAt(blocks, range.from));
    const placedBlocks = uniq(
      placed.filter((candidate): candidate is EmailBlock => candidate !== null),
    );
    for (const block of placedBlocks) {
      const message =
        block.kind === 'custom' ? `${group.message} ${UNEDITABLE_PART_REASON}` : group.message;
      byBlock.set(block.key, [...(byBlock.get(block.key) ?? []), message]);
      items.push({ key: `${group.key}:${block.key}`, message, blockKey: block.key, target: null });
    }
    const unplacedCount = ranges.length
      ? placed.filter((block) => block === null).length
      : group.count;
    if (ranges.length && unplacedCount === 0) continue;
    if (group.target === 'subject') subject.push(group.message);
    if (group.target === 'previewText') previewText.push(group.message);
    const target =
      group.target === 'subject' || group.target === 'previewText' ? group.target : 'email';
    items.push({ key: group.key, message: group.message, blockKey: null, target });
  }
  return { items, byBlock, subject, previewText };
};
