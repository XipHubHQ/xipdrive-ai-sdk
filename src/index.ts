import { XipDriveError, type Client } from '@xiphub/xipdrive-sdk';
import { tool, type Tool } from 'ai';
import { z } from 'zod';

const TEXT_CHARACTERS = 100_000;
const CUT = '[Cut at 100,000 characters.]';
const UNREACHED = 'XipDrive could not be reached.';
const UNREADABLE = 'The answer could not be read.';
const PLAIN_BYTES = 'application/octet-stream';

const limit = z
  .number()
  .int()
  .min(1)
  .max(100)
  .default(20)
  .describe('Items per page, 1 to 100; 20 unless given.');
const startingAfter = z
  .string()
  .max(256)
  .optional()
  .describe("The page after this cursor: a page's `next_cursor`.");

// What the tools ask of the client: any release of the SDK with these three calls serves.
type ReadingClient = Pick<Client, 'listSpaceItems' | 'listFolderItems' | 'getFileContent'>;

export function xipDriveTools(
  client: ReadingClient,
): Record<'xipdrive_list_space' | 'xipdrive_list_folder' | 'xipdrive_read_file', Tool> {
  return {
    xipdrive_list_space: tool({
      description: 'Lists what is in a space.',
      inputSchema: z.object({
        space_id: z.string().describe('The space.'),
        limit,
        starting_after: startingAfter,
      }),
      execute: (input, { abortSignal }) =>
        asked(() => client.listSpaceItems(input, { signal: abortSignal }), abortSignal),
    }),
    xipdrive_list_folder: tool({
      description: 'Lists what is in a folder.',
      inputSchema: z.object({
        folder_id: z.string().describe('The folder.'),
        limit,
        starting_after: startingAfter,
      }),
      execute: (input, { abortSignal }) =>
        asked(() => client.listFolderItems(input, { signal: abortSignal }), abortSignal),
    }),
    xipdrive_read_file: tool({
      description: "Reads a file's text.",
      inputSchema: z.object({ file_id: z.string().describe('The file.') }),
      // The API's acknowledge_unscannable stays unsent: a file the scanner could not check is
      // refused, as an infected or unchecked one is.
      execute: async ({ file_id }, { abortSignal }) => {
        const address = await asked(
          () => client.getFileContent({ file_id }, { signal: abortSignal }),
          abortSignal,
        );
        return read(address, abortSignal);
      },
    }),
  };
}

// What a failure raises is what the model reads, so it holds XipDrive's own answer or the tools'
// own words. The cause is left off: a parser's error quotes what it read, and a download's could
// carry the signed address.
async function asked<Answer>(
  call: () => Promise<Answer>,
  signal: AbortSignal | undefined,
): Promise<Answer> {
  try {
    return await call();
  } catch (failure) {
    // A cancelled call fails as itself.
    if (signal?.aborted === true) throw failure;
    throw new Error(said(failure));
  }
}

function said(failure: unknown): string {
  if (failure instanceof XipDriveError) {
    // A refusal is the API's error object, as the API sent it.
    if (failure.error !== null) return JSON.stringify({ error: failure.error });
    return failure.status < 400 ? UNREADABLE : `XipDrive answered ${failure.status}.`;
  }
  // `fetch` raises a TypeError for a network failure; anything else came of reading an answer.
  return failure instanceof TypeError ? UNREACHED : UNREADABLE;
}

// The signed address needs no key, so it is fetched by itself, and it goes no further than here.
async function read(address: string, signal: AbortSignal | undefined): Promise<string> {
  const download = await asked(() => fetch(address, { redirect: 'manual', signal }), signal);
  if (download.status !== 200) throw new Error(`XipDrive answered ${download.status}.`);
  const type = download.headers.get('content-type') ?? PLAIN_BYTES;
  // The API types only a .txt or a .csv as text; a Markdown, JSON or log file comes as plain
  // bytes, so those are read and their bytes say whether they are text.
  if (type.startsWith('text/') || type.startsWith(PLAIN_BYTES)) {
    const text = await asked(() => textOf(download), signal);
    if (text !== null) return text;
  } else {
    await download.body?.cancel();
  }
  return `Not a text file: ${type}, ${download.headers.get('content-length')} bytes.`;
}

// The download's text, cut at TEXT_CHARACTERS; null where its bytes aren't UTF-8 text.
async function textOf(download: Response): Promise<string | null> {
  if (download.body === null) return '';
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let characters = 0;
  // Leaving the loop early cancels the rest of the download.
  for await (const chunk of download.body) {
    const bytes = chunk as Uint8Array;
    if (bytes.includes(0)) return null;
    const part = decoded(decoder, bytes);
    if (part === null) return null;
    // By code point, so the cut never splits a character.
    for (const character of part) {
      if (characters === TEXT_CHARACTERS) return `${text}\n${CUT}`;
      text += character;
      characters += 1;
    }
  }
  return decoded(decoder) === null ? null : text;
}

// The next bytes decoded, or the end where none are given; null where they aren't UTF-8.
function decoded(decoder: InstanceType<typeof TextDecoder>, bytes?: Uint8Array): string | null {
  try {
    return decoder.decode(bytes, { stream: bytes !== undefined });
  } catch {
    return null;
  }
}
