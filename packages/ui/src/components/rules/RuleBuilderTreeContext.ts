/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { RuleBuilderTree } from '@template/ui/lib/rules/RuleBuilderTree';
import { createContext } from 'react';

export const RuleBuilderTreeContext = createContext<RuleBuilderTree>({});
