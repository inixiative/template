/**
 * @atlas
 * @kind registry
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { InquiryType } from '@template/ui/lib/inquiries/queryKeys';
import { changeEntitlementsComponents } from '@template/ui/lib/inquiries/typeComponents/changeEntitlements';
import { createSpaceComponents } from '@template/ui/lib/inquiries/typeComponents/createSpace';
import { inviteOrganizationUserComponents } from '@template/ui/lib/inquiries/typeComponents/inviteOrganizationUser';
import { transferSpaceComponents } from '@template/ui/lib/inquiries/typeComponents/transferSpace';
import type { InquiryTypeComponents } from '@template/ui/lib/inquiries/typeComponents/types';
import { updateSpaceComponents } from '@template/ui/lib/inquiries/typeComponents/updateSpace';

const inquiryTypeComponents: Record<InquiryType, InquiryTypeComponents | undefined> = {
  inviteOrganizationUser: inviteOrganizationUserComponents,
  createSpace: createSpaceComponents,
  updateSpace: updateSpaceComponents,
  transferSpace: transferSpaceComponents,
  transferArtifact: undefined,
  changeEntitlements: changeEntitlementsComponents,
};

export const inquiryTypeComponentsFor = (type: InquiryType): InquiryTypeComponents | undefined =>
  inquiryTypeComponents[type];
