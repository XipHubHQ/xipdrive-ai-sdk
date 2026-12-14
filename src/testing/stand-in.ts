// The stand-in, which answers in place of the API and of the address it signs: a fetch that keeps
// each request and answers it with the next answer given. No request leaves the process.
import { vi } from 'vitest';

export const KEY = 'xd_key_test_example';
export const SPACE = '01JCB6S8E9F0G1H2J3K4M5N6S1';
export const FOLDER = '01JCB6S8E9F0G1H2J3K4M5N6F1';
export const FILE = '01JCB6S8E9F0G1H2J3K4M5N6A1';
export const SIGNED = 'https://storage.example.com/plan?signature=example';

export const PAGE = {
  data: [
    {
      id: FILE,
      type: 'file',
      space_id: SPACE,
      parent_id: null,
      name: 'plan.md',
      created_at: '2026-12-14T10:00:00.000Z',
      size_bytes: 6,
      media_type: 'text/markdown',
      scan: 'clean',
    },
  ],
  has_more: false,
  next_cursor: null,
  previous_cursor: null,
};

export interface Asked {
  readonly url: URL;
  readonly headers: Headers;
  readonly signal: AbortSignal | null | undefined;
}

// Stands in for `fetch` until the spec ends: each request in its order. An answer that is an Error
// is raised, and so is a network failure once the answers run out.
export function standIn(...answers: (Response | Error)[]): Asked[] {
  const asked: Asked[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    asked.push({
      url: new URL(String(input)),
      headers: new Headers(init?.headers),
      signal: init?.signal,
    });
    const answer = answers.shift() ?? new TypeError('fetch failed');
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return asked;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// The API's redirect to the signed address.
export function signed(): Response {
  return new Response(null, { status: 302, headers: { location: SIGNED } });
}

// The signed address's answer, which states its length as the storage does.
export function download(bytes: Uint8Array | string, type: string, status = 200): Response {
  const body = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  return new Response(body, {
    status,
    headers: { 'content-type': type, 'content-length': String(body.length) },
  });
}
