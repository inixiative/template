import { join, relative } from 'node:path';

type SlowTest = { file: string; name: string; seconds: number };

const XML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

const decodeXml = (text: string): string =>
  text.replace(/&(amp|lt|gt|quot|apos);/g, (entity) => XML_ENTITIES[entity] ?? entity);

const testCaseAttributes = (junitXml: string): Record<string, string>[] =>
  [...junitXml.matchAll(/<testcase\s([^>]*?)\/?>/g)].map(([, attributes = '']) =>
    Object.fromEntries(
      [...attributes.matchAll(/(\w+)="([^"]*)"/g)].map(([, key = '', value = '']) => [
        key,
        decodeXml(value),
      ]),
    ),
  );

type SlowTestsInReportInput = {
  junitXml: string;
  testDirectory: string;
  repoRoot: string;
  minimumSeconds: number;
};

export const slowTestsInReport = ({
  junitXml,
  testDirectory,
  repoRoot,
  minimumSeconds,
}: SlowTestsInReportInput): SlowTest[] =>
  testCaseAttributes(junitXml)
    .filter((testCase) => Number(testCase.time) >= minimumSeconds)
    .map((testCase) => ({
      file: relative(repoRoot, join(testDirectory, testCase.file ?? '')),
      name: [...(testCase.classname?.split(' > ').reverse() ?? []), testCase.name]
        .filter(Boolean)
        .join(' > '),
      seconds: Number(Number(testCase.time).toFixed(2)),
    }));
