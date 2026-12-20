/** The `affectedUserIds` of every `socketAccessChange` message a spied Redis `publish` sent. */
export const publishedSocketAccessChanges = (publish: {
  mock: { calls: unknown[][] };
}): (string[] | null)[] =>
  publish.mock.calls
    .map(([, message]) => String(message))
    .filter((message) => message.includes('"type":"socketAccessChange"'))
    .map((message) => JSON.parse(message).affectedUserIds);
