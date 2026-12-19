import { validatePermission as checkPerm } from './validatePermission';

export const wrapper = () => checkPerm('read');
