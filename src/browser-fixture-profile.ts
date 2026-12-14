export const isLoopback = () =>
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

/**
 * The browser suites opt in on their disposable HTTP origin. Installed
 * Workspace sign-in does not fall back to a pasted bearer.
 */
export function browserFixtureAccess(): boolean {
  try {
    return (
      location.protocol === 'http:' &&
      isLoopback() &&
      localStorage.getItem('erp4us.browser-fixture-access') === 'enabled'
    );
  } catch {
    return false;
  }
}
