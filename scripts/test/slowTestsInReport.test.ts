import { describe, expect, test } from 'bun:test';
import { slowTestsInReport } from './slowTestsInReport';

const REPO = '/repo/template';

const junitXml = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="bun test" tests="4" time="12.5">
  <testsuite name="src/user.test.ts" file="src/user.test.ts" tests="4" time="12.5">
    <testcase name="quick" classname="user" time="0.010" file="src/user.test.ts" line="3" />
    <testcase name="exactly five" classname="user" time="5.000" file="src/user.test.ts" line="4" />
    <testcase name="seven &amp; &quot;more&quot;" classname="create &gt; user" time="7.456" file="src/user.test.ts" line="5">
      <failure type="AssertionError" />
    </testcase>
    <testcase name="no describe" classname="" time="6" file="src/user.test.ts" line="9" />
  </testsuite>
</testsuites>`;

describe('slowTestsInReport', () => {
  test('keeps tests at or over the minimum, failed ones included, with paths from the repo root', () => {
    expect(
      slowTestsInReport({
        junitXml,
        testDirectory: `${REPO}/apps/api`,
        repoRoot: REPO,
        minimumSeconds: 5,
      }),
    ).toEqual([
      { file: 'apps/api/src/user.test.ts', name: 'user > exactly five', seconds: 5 },
      { file: 'apps/api/src/user.test.ts', name: 'user > create > seven & "more"', seconds: 7.46 },
      { file: 'apps/api/src/user.test.ts', name: 'no describe', seconds: 6 },
    ]);
  });

  test('a report with no slow tests gives none', () => {
    expect(
      slowTestsInReport({ junitXml, testDirectory: REPO, repoRoot: REPO, minimumSeconds: 60 }),
    ).toEqual([]);
  });
});
