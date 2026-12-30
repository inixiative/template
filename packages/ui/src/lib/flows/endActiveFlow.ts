/**
 * @atlas
 * @kind utils
 * @partOf primitive:flows
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { useAppStore } from '@template/ui/store';

export const endActiveFlow = (): void => {
  const { flowId, setFlowId } = useAppStore.getState().navigation;
  setFlowId(null);
  if (flowId) apiMutation(sdk.flow.delete)({ path: { id: flowId } }).catch(() => undefined);
};
