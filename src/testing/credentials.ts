// Keeps every credential out of the specs: anything in the environment shaped like one, or named
// for XipDrive, is removed before a spec file loads (./strip.ts). The day a real key sits in a
// developer's shell, a spec that could reach the API still has nothing to reach it with.

// A variable that is a secret in itself, in any case.
const SECRET = /TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH|APIKEY|API_KEY|_KEY$|_KEYS$|COOKIE|PRIVATE/i;

// The variables XipDrive's own examples read, such as XIPDRIVE_API_KEY.
const XIPDRIVE = /^XIPDRIVE_/i;

// The name of each such variable in the process's environment, sorted.
export function left(): string[] {
  return Object.keys(process.env)
    .filter((name) => SECRET.test(name) || XIPDRIVE.test(name))
    .sort();
}

// Removes each, answering the names it removed, sorted.
export function strip(): string[] {
  const removed = left();
  for (const name of removed) delete process.env[name];
  return removed;
}
