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
    const take = ([c, url]: readonly [C, string]) => {
      if (chosen) return c !== chosen && c.close();
      chosen = c;
      resolve([c, url]);
    };
    const remote = tag(away, 5);
    atHome.then(take, (err) => (fatal(err) ? reject(err) : remote.then(take, reject)));
    remote.then((r) => setTimeout(() => take(r), grace), () => {});
  });
}
