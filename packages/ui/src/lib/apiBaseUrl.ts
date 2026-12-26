/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { appUrls } from '@template/shared/utils/appUrls';

const DEFAULT_LOCAL_API_URL = 'http://localhost:8000';

export const apiBaseUrl = (): string => appUrls.baseUrls.api ?? DEFAULT_LOCAL_API_URL;
