#!/usr/bin/env bun
import { resolve } from 'node:path';
import { recordSlowTests } from './recordSlowTests';
import { runForwardingSignals } from './runForwardingSignals';
import { testTimingReportPath } from './testTimingReportPath';
import { timedBunTestArgs } from './timedBunTestArgs';

const bunTestArgs = process.argv.slice(2);
const cwdFlagIndex = bunTestArgs.indexOf('--cwd');
const testDirectory = resolve(cwdFlagIndex >= 0 ? (bunTestArgs[cwdFlagIndex + 1] ?? '.') : '.');
const reportPath = testTimingReportPath('bun-test');

const exitCode = await runForwardingSignals(
  ['bun', 'test', ...timedBunTestArgs(reportPath), ...bunTestArgs],
  {},
);
recordSlowTests([{ reportPath, testDirectory }]);
process.exit(exitCode);
