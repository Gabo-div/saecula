export interface ToolCall {
  name: string;
  input?: any;
  output?: any;
  ref?: string;
  status: 'started' | 'completed';
}

export interface StreamHandlers {
  onToken: (text: string) => void;
  onTool?: (name: string) => void;
  onToolStart?: (tool: ToolCall) => void;
  onToolEnd?: (tool: ToolCall) => void;
}

// parseFrame turns one SSE frame ("event: x\ndata: {...}") into its parts.
// Multiple data: lines are joined with newlines, per the SSE spec.
function parseFrame(frame: string): { event: string; data: string } {
  let event = '';
  const data: string[] = [];
  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  return { event, data: data.join('\n') };
}

export interface ChatDone {
  conversation_id: string;
  message_id: string;
  model?: string;
  toolCalls?: ToolCall[];
}

// readChatStream forwards the answer of the assistant as its Server-Sent Events
// arrive, and resolves with the ids it was stored under.
export async function readChatStream(body: ReadableStream<Uint8Array>, h: StreamHandlers): Promise<ChatDone> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let result: ChatDone | null = null;
  let errorMessage: string | null = null;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = buf.indexOf('\n\n')) !== -1) {
      const { event, data } = parseFrame(buf.slice(0, sep));
      buf = buf.slice(sep + 2);
      if (!event || !data) continue;
      const payload = JSON.parse(data);
      if (event === 'token') h.onToken(payload.text ?? '');
      else if (event === 'tool') h.onTool?.(payload.name ?? '');
      else if (event === 'tool_start') h.onToolStart?.({ name: payload.name, input: payload.input, ref: payload.ref, status: 'started' });
      else if (event === 'tool_end') h.onToolEnd?.({ name: payload.name, output: payload.output, ref: payload.ref, status: 'completed' });
      else if (event === 'done') result = payload;
      else if (event === 'error') errorMessage = payload.message ?? 'error';
    }
  }

  if (errorMessage) throw new Error(errorMessage);
  if (!result) throw new Error('stream ended without completion');
  return result;
}
