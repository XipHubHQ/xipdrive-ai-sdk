// Each tool against the stand-in, called as an agent calls it: what it sends, and what the model
// reads.
import { createClient } from '@xiphub/xipdrive-sdk';
import { generateText, isStepCount } from 'ai';
import { describe, expect, it } from 'vitest';
import { xipDriveTools } from './index.js';
import { answered, scripted } from './testing/model.js';
import {
  download,
  FILE,
  FOLDER,
  json,
  KEY,
  PAGE,
  signed,
  SIGNED,
  SPACE,
  standIn,
} from './testing/stand-in.js';

async function called(toolName: string, input: object, abortSignal?: AbortSignal) {
  const model = scripted(toolName, input, 'done');
  await generateText({
    model,
    tools: xipDriveTools(createClient({ apiKey: KEY, retries: 0 })),
    prompt: 'List the files.',
    stopWhen: isStepCount(2),
    abortSignal,
  });
  // `given` is all the model was ever sent: the tools, the prompt and each answer.
  return { output: answered(model), given: JSON.stringify(model.doGenerateCalls) };
}

const readFile = () => called('xipdrive_read_file', { file_id: FILE });

const refused = (words: string) => ({ type: 'error-text', value: `Error: ${words}` });

describe('the tools', () => {
  it('lists a space with the key, and answers the page the API gave', async () => {
    const asked = standIn(json(PAGE));

    const { output, given } = await called('xipdrive_list_space', { space_id: SPACE });

    expect(output).toEqual({ type: 'json', value: PAGE });
    expect(asked).toHaveLength(1);
    expect(asked[0]?.url.pathname).toBe(`/spaces/${SPACE}/items`);
    expect(asked[0]?.url.searchParams.get('limit')).toBe('20');
    expect(asked[0]?.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    expect(given).not.toContain(KEY);
  });

  it('asks a folder for the page after the cursor', async () => {
    const asked = standIn(json(PAGE));

    await called('xipdrive_list_folder', {
      folder_id: FOLDER,
      limit: 5,
      starting_after: 'cursor_example',
    });

    expect(asked[0]?.url.pathname).toBe(`/folders/${FOLDER}/items`);
    expect(asked[0]?.url.searchParams.get('limit')).toBe('5');
    expect(asked[0]?.url.searchParams.get('starting_after')).toBe('cursor_example');
  });

  it('reads a file, sending no key to the signed address, which the model never reads', async () => {
    const asked = standIn(signed(), download('# Plan', 'application/octet-stream'));

    const { output, given } = await readFile();

    expect(output).toEqual({ type: 'text', value: '# Plan' });
    expect(asked[0]?.url.pathname).toBe(`/files/${FILE}/content`);
    expect(asked[0]?.url.searchParams.has('acknowledge_unscannable')).toBe(false);
    expect(asked[1]?.url.href).toBe(SIGNED);
    expect(asked[1]?.headers.has('authorization')).toBe(false);
    expect(given).not.toContain('signature=');
    expect(given).not.toContain(KEY);
  });

  it.each([
    ['100,000 characters whole', 'a'.repeat(100_000), 'text/plain', 'a'.repeat(100_000)],
    [
      'past them, the first 100,000',
      'a'.repeat(100_001),
      'text/plain',
      `${'a'.repeat(100_000)}\n[Cut at 100,000 characters.]`,
    ],
    [
      'a character of two code units uncut',
      `${'a'.repeat(99_999)}😀😀`,
      'text/plain',
      `${'a'.repeat(99_999)}😀\n[Cut at 100,000 characters.]`,
    ],
    ['a CSV without its byte order mark', '﻿date,café', 'text/csv', 'date,café'],
    ['JSON sent as plain bytes', '{"a": 1}', 'application/octet-stream', '{"a": 1}'],
    ['a PDF', '%PDF-1.7', 'application/pdf', 'Not a text file: application/pdf, 8 bytes.'],
    [
      'bytes with a NUL',
      new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]),
      'application/octet-stream',
      'Not a text file: application/octet-stream, 6 bytes.',
    ],
    [
      'bytes that are not UTF-8',
      new Uint8Array([0xff, 0xfe, 0xfd]),
      'application/octet-stream',
      'Not a text file: application/octet-stream, 3 bytes.',
    ],
  ])('reads %s', async (_what, body, type, value) => {
    standIn(signed(), download(body, type));

    const { output } = await readFile();

    expect(output).toEqual({ type: 'text', value });
  });

  it("answers a refusal with the API's error object", async () => {
    const error = {
      code: 'content_not_clean',
      details: [],
      request_id: '01JCB7A1B2C3D4E5F6G7H8J9K0',
      doc_url: 'https://developer.xipdrive.com/docs/',
    };
    const asked = standIn(json({ error }, 409));

    const { output } = await readFile();

    expect(output).toEqual(refused(JSON.stringify({ error })));
    expect(asked).toHaveLength(1);
  });

  it.each([
    ['an answer with no error object', [json('bad gateway', 502)], 'XipDrive answered 502.'],
    ['no answer', [], 'XipDrive could not be reached.'],
    [
      'a signed address that refuses',
      [signed(), download('<Error/>', 'application/xml', 403)],
      'XipDrive answered 403.',
    ],
    ['a signed address that gives no answer', [signed()], 'XipDrive could not be reached.'],
  ])('says so of %s', async (_what, answers, words) => {
    standIn(...answers);

    const { output, given } = await readFile();

    expect(output).toEqual(refused(words));
    expect(given).not.toContain('signature=');
  });

  it('says only that an answer it cannot read could not be read', async () => {
    standIn(json({ data: 'quoted-by-a-parser' }));

    const { output, given } = await called('xipdrive_list_space', { space_id: SPACE });

    expect(output).toEqual(refused('The answer could not be read.'));
    expect(given).not.toContain('quoted-by-a-parser');
  });

  it("gives the call's abort signal to the request and to the download", async () => {
    const asked = standIn(signed(), download('# Plan', 'text/plain'));
    const controller = new AbortController();

    await called('xipdrive_read_file', { file_id: FILE }, controller.signal);
    controller.abort();

    expect(asked.map((request) => request.signal?.aborted)).toEqual([true, true]);
  });
});
