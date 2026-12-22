export const runForwardingSignals = async (
  command: string[],
  options: Bun.SpawnOptions.OptionsObject<'inherit', 'inherit', 'inherit'>,
): Promise<number> => {
  const proc = Bun.spawn(command, { ...options, stdio: ['inherit', 'inherit', 'inherit'] });
  let signalCode: number | null = null;
  const forward = (code: number) => {
    signalCode = code;
    try {
      proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  };
  process.on('SIGINT', () => forward(130));
  process.on('SIGTERM', () => forward(143));
  const code = await proc.exited;
  return signalCode ?? code;
};
