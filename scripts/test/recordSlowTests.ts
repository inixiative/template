import { appendFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { slowTestsInReport } from './slowTestsInReport';
import { testTimingsDirectory } from './testTimingsDirectory';

const SLOW_TEST_SECONDS = 5;
const REPO_ROOT = resolve(import.meta.dir, '../..');
const SLOW_TEST_LOG = join(testTimingsDirectory, 'slow-tests.jsonl');

type TestReport = { reportPath: string; testDirectory: string };

const gitOutput = (args: string[]): string =>
  Bun.spawnSync(['git', ...args], { cwd: REPO_ROOT })
    .stdout.toString()
    .trim();

export const recordSlowTests = (reports: TestReport[]): void => {
  const slowTests = reports
    .filter(({ reportPath }) => existsSync(reportPath))
    .flatMap(({ reportPath, testDirectory }) => {
      const junitXml = readFileSync(reportPath, 'utf8');
      rmSync(reportPath);
      return slowTestsInReport({
        junitXml,
        testDirectory,
        repoRoot: REPO_ROOT,
        minimumSeconds: SLOW_TEST_SECONDS,
      });
    })
    .sort((a, b) => b.seconds - a.seconds);
  if (!slowTests.length) return;

  const run = {
    recordedAt: new Date().toISOString(),
    branch: gitOutput(['branch', '--show-current']),
    commit: gitOutput(['rev-parse', '--short', 'HEAD']),
    loadAverage: Number(loadavg()[0]?.toFixed(1)),
  };
  appendFileSync(
    SLOW_TEST_LOG,
    slowTests.map((slowTest) => `${JSON.stringify({ ...run, ...slowTest })}\n`).join(''),
  );

  console.log(
    `\nTests that took ${SLOW_TEST_SECONDS} s or more (load average ${run.loadAverage}), logged to ${relative(REPO_ROOT, SLOW_TEST_LOG)}:`,
  );
  for (const slowTest of slowTests) {
    console.log(`  ${slowTest.seconds.toFixed(1)} s  ${slowTest.file} > ${slowTest.name}`);
  }
};
