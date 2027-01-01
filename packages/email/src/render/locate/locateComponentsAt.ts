/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  type EnclosingComponent,
  scanBlockTagStack,
} from '@template/email/render/locate/scanBlockTagStack';

export type { EnclosingComponent };

export const locateComponentsAt = (content: string, offset: number): EnclosingComponent[] =>
  scanBlockTagStack(content, offset).flatMap((entry) =>
    entry.kind === 'component' ? [{ slug: entry.slug, from: entry.from, to: entry.to }] : [],
  );
