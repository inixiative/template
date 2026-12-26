/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import {
  type Localization,
  type Messages,
  resolveLocalization,
} from '@template/shared/localization';
import { useMemo } from 'react';

export const useLocalization = <T extends Messages>(block: Localization<T>, locale = 'en') =>
  useMemo(() => resolveLocalization(block, locale), [block, locale]);
