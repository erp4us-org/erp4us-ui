// Fixture identity providers behave like a fresh browser: without an SSO
// session, a silent (prompt=none) request returns login_required. Tests that
// cover session restore opt in with providerSession.
export function fixtureAuthorizationRedirect(
  requestUrl: string,
  callbackUrl: string,
  code: string,
  { providerSession = false }: { providerSession?: boolean } = {},
): string {
  const request = new URL(requestUrl);
  const callback = new URL(callbackUrl);
  callback.search = '';
  callback.searchParams.set('state', request.searchParams.get('state') ?? '');
  if (request.searchParams.get('prompt') === 'none' && !providerSession)
    callback.searchParams.set('error', 'login_required');
  else callback.searchParams.set('code', code);
  return callback.href;
}
