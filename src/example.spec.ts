// The guide's and the registry entry's code, run as written: a stand-in model where a model string
// resolves, and the stand-in in XipDrive's place.
import { MockProviderV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { scripted } from './testing/model.js';
import { json, KEY, PAGE, SPACE, standIn } from './testing/stand-in.js';

describe('the example', () => {
  it('lists the team folder and prints what the model says', async () => {
    const words = 'The team folder holds plan.md.';
    const model = scripted('xipdrive_list_space', { space_id: SPACE }, words);
    vi.stubGlobal(
      'AI_SDK_DEFAULT_PROVIDER',
      new MockProviderV4({ languageModels: { 'example-model': model } }),
    );
    vi.stubEnv('XIPDRIVE_API_KEY', KEY);
    vi.stubEnv('SPACE_ID', SPACE);
    vi.stubEnv('MODEL', 'example-model');
    const asked = standIn(json(PAGE));
    const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await import('../examples/agent.js');

    expect(asked.map((request) => request.url.pathname)).toEqual([`/spaces/${SPACE}/items`]);
    expect(asked[0]?.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(printed).toHaveBeenCalledWith(words);
  });
});
