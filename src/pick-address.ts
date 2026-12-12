/**
 * Connects to the home address, or the away one when home doesn't answer. Both are tried at once; home wins if it
 * answers within `grace` ms of the away address, so it's used whenever it's reachable. A fatal error from home (a
 * wrong token) fails at once. Whichever connection isn't chosen is closed.
 */
export function pickAddress<C extends { close: () => void }>(
  open: (url: string, retries: number) => Promise<C>,
  home: string,
  away: string | undefined,
  fatal: (err: unknown) => boolean,
  grace = 1000,
): Promise<readonly [C, string]> {
  const tag = (url: string, retries: number) => open(url, retries).then((c) => [c, url] as const);
  if (!away) return tag(home, 5);
  const atHome = tag(home, 0);
  return new Promise((resolve, reject) => {
    let chosen: C | undefined;
    let failed = false;
    // Whatever connects after the pick is made (or given up) is closed.
    const take = ([c, url]: readonly [C, string]) => {
      if (chosen || failed) return c !== chosen && c.close();
      chosen = c;
      resolve([c, url]);
    };
    const fail = (err: unknown) => {
      if (chosen || failed) return;
      failed = true;
      reject(err);
    };
    const remote = tag(away, 5);
    atHome.then(take, (err) => (fatal(err) ? fail(err) : remote.then(take, fail)));
    // Away answered: home gets `grace` to beat it. Away failed: home gets a little longer, not the OS's TCP timeout.
    remote.then(
      (r) => setTimeout(() => take(r), grace),
      (err) => setTimeout(() => fail(err), grace * 4),
    );
  });
}
