const TEST_TIMEOUT_MS = 30_000;

export const timedBunTestArgs = (reportPath: string): string[] => [
  `--timeout=${TEST_TIMEOUT_MS}`,
  '--reporter=junit',
  `--reporter-outfile=${reportPath}`,
];
