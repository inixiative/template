/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { createContext, useContext } from 'react';

export const SkeletonContext = createContext(false);

export const useIsSkeleton = () => useContext(SkeletonContext);
