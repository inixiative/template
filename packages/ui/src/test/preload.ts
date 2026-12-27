/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses primitive:testFactories
 */
import '@template/db/test/forbidDatabase';
import { registerBundledIconCollections } from '@template/ui/lib/icons/registerBundledIconCollections';
import { printElementsAsHtml } from '@template/ui/test/printElementsAsHtml';

registerBundledIconCollections();
printElementsAsHtml();
