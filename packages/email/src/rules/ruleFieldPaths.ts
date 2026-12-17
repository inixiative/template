/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses primitive:shared
 */
import type { Condition } from '@inixiative/json-rules';
import { type BindingChain, resolveBindingPath } from '@template/email/rules/resolveBindingPath';
import { walkConditionTree } from '@template/email/rules/walkConditionTree';

const addPath = (out: Set<string>, prefix: string, field: unknown): void => {
  if (typeof field !== 'string' || !field) return;
  out.add(prefix ? `${prefix}.${field}` : field);
};

const addPathRef = (out: Set<string>, prefix: string, path: unknown): void => {
  if (typeof path !== 'string' || !path) return;
  if (path.startsWith('$.')) addPath(out, prefix, path.slice(2));
  else addPath(out, '', path);
};

const childPrefixOf = (currentPrefix: string, field: unknown): string => {
  if (typeof field !== 'string' || !field) return currentPrefix;
  return currentPrefix ? `${currentPrefix}.${field}` : field;
};

const walkCondition = (cond: Condition | undefined, prefix: string, out: Set<string>): void => {
  walkConditionTree(cond, prefix, (leaf, currentPrefix) => {
    const node = leaf as Record<string, unknown>;

    if ('arrayOperator' in node || 'aggregate' in node) {
      addPath(out, currentPrefix, node.field);
      addPathRef(out, currentPrefix, node.path);
      const childPrefix = childPrefixOf(currentPrefix, node.field);
      const aggregate = node.aggregate as { field?: unknown } | undefined;
      if (typeof aggregate === 'object' && aggregate !== null)
        addPath(out, childPrefix, aggregate.field);
      if (Array.isArray(node.orderBy)) {
        for (const entry of node.orderBy as { field?: unknown }[]) {
          if (typeof entry === 'object' && entry !== null) addPath(out, childPrefix, entry.field);
        }
      }
      return [
        { condition: node.condition as Condition | undefined, context: childPrefix },
        { condition: node.filter as Condition | undefined, context: childPrefix },
      ];
    }

    addPath(out, currentPrefix, node.field);
    addPathRef(out, currentPrefix, node.path);
    return undefined;
  });
};

export const ruleFieldPaths = (rule: Condition, bindings: BindingChain): string[] => {
  const raw = new Set<string>();
  walkCondition(rule, '', raw);
  return [...raw].flatMap((path) => resolveBindingPath(path, bindings) ?? []);
};
