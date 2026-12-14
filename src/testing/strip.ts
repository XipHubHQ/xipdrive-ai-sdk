// Run before each spec file loads (vitest.config.ts), so no spec has a key from the shell.
import { strip } from './credentials.js';

strip();
