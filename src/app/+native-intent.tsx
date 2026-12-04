import { setDemo } from '@/demo';

// smarthome://demo opens the demo house (for App Review notes, screenshots and simulators); other links pass through.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (/^(smarthome:\/\/)?\/?demo\/?$/.test(path)) {
    setDemo(true);
    return '/';
  }
  return path;
}
