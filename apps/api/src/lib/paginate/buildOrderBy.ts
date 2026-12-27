/**
 * @atlas
 * @kind query
 * @partOf infrastructure:prisma
 * @uses primitive:routeTemplates
 */

import { Prisma } from '@template/db';
import { castArray } from '@template/shared/utils/castArray';
import { uniqBy } from 'es-toolkit';
import { parseOrderBy } from '#/lib/routeTemplates/orderBySchema';

type OrderByEntry = Record<string, unknown>;

type BuildOrderByOptions = {
  callerOrderBy?: unknown;
  defaultOrderBy?: unknown;
  clientOrderBy?: string[];
};

// Dotted leaf path of a single-chain orderBy entry — `{ user: { name: 'asc' } }` → `user.name`.
// Dedupe key: distinct relation fields (`user.name` vs `user.email`) must NOT collapse.
const orderKey = (entry: OrderByEntry): string => {
  const path: string[] = [];
  let node: unknown = entry;
  while (node && typeof node === 'object') {
    const key = Object.keys(node)[0];
    if (!key) break;
    path.push(key);
    node = (node as Record<string, unknown>)[key];
  }
  return path.join('.');
};

export const buildOrderBy = ({
  callerOrderBy,
  defaultOrderBy,
  clientOrderBy,
}: BuildOrderByOptions): OrderByEntry[] => {
  const caller = callerOrderBy ? (castArray(callerOrderBy) as OrderByEntry[]) : [];
  const client = clientOrderBy?.length ? (parseOrderBy(clientOrderBy) as OrderByEntry[]) : [];
  const fallback =
    client.length === 0 && defaultOrderBy ? (castArray(defaultOrderBy) as OrderByEntry[]) : [];
  const tiebreaker: OrderByEntry[] = [{ id: Prisma.SortOrder.desc }];

  return uniqBy([...caller, ...client, ...fallback, ...tiebreaker], orderKey);
};
