/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Modal, type ModalProps } from '@template/ui/components/layout/Modal';
import { useBreakpoint } from '@template/ui/hooks/useMediaQuery';

export type ResponsiveDrawerProps = Omit<ModalProps, 'placement' | 'size'> & {
  breakpoint?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
};

export const ResponsiveDrawer = ({ breakpoint = 'md', ...modalProps }: ResponsiveDrawerProps) => {
  const isDesktop = useBreakpoint(breakpoint);
  return <Modal {...modalProps} placement={isDesktop ? 'right' : 'center'} />;
};
