/**
 * @atlas
 * @kind constant
 * @partOf feature:email
 * @uses primitive:ui
 */
import { defineLocalization } from '@template/shared/localization';

export const emailModes = defineLocalization({
  id: 'ui.emailModes',
  locales: {
    en: {
      visual: 'Visual',
      source: 'MJML',
      ai: 'AI chat',
      soon: 'Coming soon',
      about: 'Describe a change and review the proposed MJML before applying it.',
      undo: 'Undo',
      redo: 'Redo',
      add: 'Add a block',
      body: 'Body',
      move: 'Drag or use the arrows',
      up: 'Move up',
      down: 'Move down',
      remove: 'Remove block',
      heading: 'Heading',
      text: 'Text',
      button: 'Button',
      image: 'Image',
      divider: 'Divider',
      spacer: 'Spacer',
      href: 'Link URL',
      src: 'Image URL',
      alt: 'Alt text',
      height: 'Height',
      'border-width': 'Line width',
      content: 'Content',
      component: 'Shared component',
      slot: 'Slot',
      loop: 'Loop',
      condition: 'Condition',
      custom: 'Custom MJML',
      editSource: 'Edit in MJML',
      unsupported: 'Finish the MJML body in the source editor to use Visual.',
      protected:
        'This block uses custom markup or template logic. Edit it in MJML to preserve its structure.',
      empty: 'Choose a block to start writing.',
    },
  },
});
