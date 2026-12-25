/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Toaster as SonnerToaster } from 'sonner';

export const TOASTER_SELECTOR = '[data-toaster]';

export const Toaster = () => (
  <div data-toaster>
    <SonnerToaster position="top-right" closeButton richColors />
  </div>
);
