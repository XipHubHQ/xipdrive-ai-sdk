// The scripted model, in the place of a real one: it asks for a tool, then says its last words.
import { MockLanguageModelV4 } from 'ai/test';

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

export function scripted(toolName: string, input: object, words: string): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doGenerate: [
      {
        content: [
          {
            type: 'tool-call',
            toolCallId: 'call_example',
            toolName,
            input: JSON.stringify(input),
          },
        ],
        finishReason: { unified: 'tool-calls', raw: undefined },
        usage,
        warnings: [],
      },
      {
        content: [{ type: 'text', text: words }],
        finishReason: { unified: 'stop', raw: undefined },
        usage,
        warnings: [],
      },
    ],
  });
}

// What the model was given back for the tool it asked for: what it reads.
export function answered(model: MockLanguageModelV4): unknown {
  const last = model.doGenerateCalls[1]?.prompt.at(-1);
  const part = last?.role === 'tool' ? last.content[0] : undefined;
  if (part?.type !== 'tool-result') throw new Error('No tool answered.');
  return part.output;
}
