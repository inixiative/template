export const checkProblem = (ok: boolean): Error | null => (ok ? null : new Error('bad'));
