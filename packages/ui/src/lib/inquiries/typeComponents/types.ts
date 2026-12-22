/**
 * @atlas
 * @kind type
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryItem } from '@template/sdk';
import type { ComponentType } from 'react';

export type InquirySourceComponents = {
  summary: ComponentType<{ inquiry: InquiryItem }>;
  detail?: ComponentType<{ inquiry: InquiryItem; onClose: () => void }>;
  compose?: ComponentType<{ inquiry?: InquiryItem; onClose: () => void }>;
};

export type InquiryTargetComponents = {
  summary?: ComponentType<{ inquiry: InquiryItem }>;
  detail?: ComponentType<{ inquiry: InquiryItem; onClose: () => void }>;
  canApproveWithoutReview?: boolean;
  review?: ComponentType<{ inquiry: InquiryItem; onClose: () => void }>;
};

export type InquiryTypeComponents = {
  label: string;
  source?: InquirySourceComponents;
  target?: InquiryTargetComponents;
};
