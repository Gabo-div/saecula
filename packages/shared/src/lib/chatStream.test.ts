import { readChatStream } from './chatStream';

function body(...chunks: string[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(c) {
      for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk));
      c.close();
    },
  });
}

it('puts the words back together wherever the network cut them', async () => {
  let text = '';
  const done = await readChatStream(
    body('event: token\ndata: {"text":"Dios es', ' amor"}\n\nevent: tok', 'en\ndata: {"text":"."}\n\nevent: done\ndata: {"conversation_id":"c","message_id":"m"}\n\n'),
    { onToken: (t) => (text += t) },
  );
  expect(text).toBe('Dios es amor.');
  expect(done).toEqual({ conversation_id: 'c', message_id: 'm' });
});

it('an answer without an end is a failure', async () => {
  await expect(readChatStream(body('event: token\ndata: {"text":"a"}\n\n'), { onToken() {} })).rejects.toThrow('completion');
  await expect(
    readChatStream(body('event: error\ndata: {"message":"no model"}\n\n'), { onToken() {} }),
  ).rejects.toThrow('no model');
});
