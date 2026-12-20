/**
 * @atlas
 * @kind service
 * @partOf primitive:websockets
 * @uses none
 */
import { redisClient } from '@template/db';
import {
  streamDefinitionForChannelKey,
  streamSnapshotFrame,
  WS_MAX_STREAM_NAME_LENGTH,
} from '@template/shared/ws';
import { sendFrame, sendTo } from '#/ws/delivery';
import { setSocketIdentityAndDropSubscriptionsOnChange } from '#/ws/identity';
import { claimStreamSeq } from '#/ws/queries/claimStreamSeq';
import { fetchStreamSeq } from '#/ws/queries/fetchStreamSeq';
import { connectionsById } from '#/ws/registry';
import { rejectDataStream } from '#/ws/rejectDataStream';
import { streamSeqKeyFor } from '#/ws/streamSeq';
import { fetchStreamSnapshot, type StreamRead } from '#/ws/streamSnapshot';
import { subscribeToStream, unsubscribeFromStream } from '#/ws/streamSubscriptions';
import type { WSSocket } from '#/ws/types';

const SEQ_CLAIM_ATTEMPTS = 3;

const isOpenableStreamName = (stream: unknown): stream is string =>
  typeof stream === 'string' &&
  stream.length <= WS_MAX_STREAM_NAME_LENGTH &&
  streamDefinitionForChannelKey(stream) !== null;

// Seq first: every append at or below it is already in the snapshot that follows.
const fetchSeqAndSnapshot = async (
  ws: WSSocket,
  stream: string,
  attempt = 1,
): Promise<{ seq: number; read: StreamRead }> => {
  const redis = redisClient();
  const seqKey = streamSeqKeyFor(stream, ws.data.userId);
  const counter = await fetchStreamSeq(redis, seqKey);
  const read = await fetchStreamSnapshot(ws.data.headers, stream, ws.data.userId);
  if (read.access !== 'granted' || (await claimStreamSeq(redis, seqKey, counter)))
    return { seq: counter.seq, read };
  if (attempt >= SEQ_CLAIM_ATTEMPTS) return { seq: counter.seq, read: { access: 'retryable' } };
  return fetchSeqAndSnapshot(ws, stream, attempt + 1);
};

// Subscribed before the snapshot read so no later append is missed; held appends flush after it.
export const openDataStream = async (ws: WSSocket, stream: string): Promise<void> => {
  if (!connectionsById.has(ws.data.connectionId)) return;
  if (!isOpenableStreamName(stream)) return rejectDataStream(ws, stream, 'rejected');
  subscribeToStream(ws, stream);
  const { accessChangeCount } = ws.data;
  const held: string[] = [];
  ws.data.heldAppends.set(stream, held);

  const snapshot = await fetchSeqAndSnapshot(ws, stream).catch((error: unknown) => {
    if (accessChangeCount !== ws.data.accessChangeCount) return null;
    unsubscribeFromStream(ws, stream);
    throw error;
  });
  if (!connectionsById.has(ws.data.connectionId)) return;

  if (!snapshot || accessChangeCount !== ws.data.accessChangeCount) return;
  const { seq, read } = snapshot;
  if (read.access === 'spoofRejected') {
    rejectDataStream(ws, stream, 'rejected');
    setSocketIdentityAndDropSubscriptionsOnChange(ws, null, {});
    sendTo(ws, { type: 'spoofRejected' });
    return;
  }
  if (read.access !== 'granted') return rejectDataStream(ws, stream, read.access);
  ws.data.heldAppends.delete(stream);
  sendTo(ws, { type: 'opened', stream });
  sendTo(ws, streamSnapshotFrame(stream, seq, read.payload));
  for (const message of held) sendFrame(ws, message);
};

export const closeDataStream = (ws: WSSocket, stream: string): void => {
  unsubscribeFromStream(ws, stream);
  sendTo(ws, { type: 'closed', stream });
};
