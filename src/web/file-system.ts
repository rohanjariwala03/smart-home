// The bits of expo-file-system Kestrel uses, for the Mac app: small cache files live in localStorage, downloads
// become blob: URLs. ponytail: teaching faces (vision.ts posts a File as a body) doesn't work on Mac yet.
export const Paths = { cache: 'cache' };
export class Directory {
  constructor(readonly name: string) {}
}

export class File {
  readonly uri: string;
  constructor(...parts: (string | Directory)[]) {
    this.uri = parts.map((p) => (typeof p === 'string' ? p : p.name)).join('/');
  }
  get exists() {
    return localStorage.getItem(this.uri) !== null;
  }
  delete() {
    localStorage.removeItem(this.uri);
  }
  write(text: string) {
    localStorage.setItem(this.uri, text);
  }
  async text() {
    const v = localStorage.getItem(this.uri);
    if (v === null) throw new Error('no such file');
    return v;
  }
  static async downloadFileAsync(url: string, _dir: Directory, opts?: { headers?: Record<string, string> }) {
    const r = await fetch(url, { headers: opts?.headers });
    if (!r.ok) throw new Error(`Download failed (HTTP ${r.status}).`);
    const f = new File(URL.createObjectURL(await r.blob()));
    return f;
  }
}
