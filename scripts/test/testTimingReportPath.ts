import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { testTimingsDirectory } from './testTimingsDirectory';

export const testTimingReportPath = (label: string): string => {
  mkdirSync(testTimingsDirectory, { recursive: true });
  return join(testTimingsDirectory, `${label}-${process.pid}-${Date.now()}.xml`);
};
