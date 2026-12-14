// The specs run with no credential in their environment.
import { describe, expect, it, vi } from 'vitest';
import { left, strip } from './credentials.js';

describe('the environment of the specs', () => {
  it('holds no credential', () => {
    expect(left()).toEqual([]);
  });

  it('loses a key, a token and the XipDrive variables, and keeps the rest', () => {
    vi.stubEnv('XIPDRIVE_API_KEY', 'stand-in');
    vi.stubEnv('XIPDRIVE_SPACE_ID', 'stand-in');
    vi.stubEnv('AI_GATEWAY_API_KEY', 'stand-in');
    vi.stubEnv('GITHUB_TOKEN', 'stand-in');
    vi.stubEnv('SPACE_ID', 'kept');

    expect(strip()).toEqual([
      'AI_GATEWAY_API_KEY',
      'GITHUB_TOKEN',
      'XIPDRIVE_API_KEY',
      'XIPDRIVE_SPACE_ID',
    ]);
    expect(process.env['SPACE_ID']).toBe('kept');
  });
});
