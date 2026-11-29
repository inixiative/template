export const readRailwayCliJson = (stdout: string): Record<string, unknown> => {
  const jsonLine = stdout.split('\n').find((line) => line.trim().startsWith('{'));
  if (!jsonLine) throw new Error(`No JSON output found. Raw output: ${stdout}`);
  return JSON.parse(jsonLine);
};
