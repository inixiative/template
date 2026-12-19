/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses primitive:authz
 */
import { streamAppendFrame, type WSStreamAppendEvent } from '@template/shared/ws';
import type { ProjectRows } from '#/types/appEnv';

// Removes and filtered-out updates require a new view without disclosing the hidden id.
export const projectStreamAppend = async (
  project: ProjectRows,
  message: string,
): Promise<string | null> => {
  const { stream, seq, type, payload, revive } = JSON.parse(message) as WSStreamAppendEvent;
  if (type !== 'upsert' || !payload || typeof payload !== 'object' || !('id' in payload))
    return null;
  const [row] = await project([payload]);
  return row
    ? JSON.stringify(streamAppendFrame(stream, seq, { type, payload: row, revive }))
    : null;
};
