/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Dialog, type DialogProps } from '@template/ui/components/primitives/Dialog';
import { useActiveFlow } from '@template/ui/hooks/flow/useActiveFlow';
import { currentLocation } from '@template/ui/lib/currentLocation';
import { navigateToNextFlowStep } from '@template/ui/lib/flows/navigateToNextFlowStep';
import { nextFlowStepLink } from '@template/ui/lib/flows/nextFlowStepLink';

export type ModalProps = Omit<DialogProps, 'role' | 'closeButton'>;

export const Modal = (props: ModalProps) => {
  const flow = useActiveFlow();
  const next = flow && nextFlowStepLink(flow, currentLocation().pathname);
  if (!next) return <Dialog {...props} />;

  const closeAndContinue = () => {
    props.onClose();
    navigateToNextFlowStep(next);
  };
  return <Dialog {...props} closeButton={{ label: next.label, onClick: closeAndContinue }} />;
};
