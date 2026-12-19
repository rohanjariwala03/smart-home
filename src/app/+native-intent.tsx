import { setDemo } from '@/demo';
import { showPro } from '@/pro';

// smarthome://demo opens the demo house (for App Review notes, screenshots and simulators), smarthome://pro the
// Kestrel Pro paywall over Settings; other links pass through.
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  if (/^(smarthome:\/\/)?\/?demo\/?$/.test(path)) {
    setDemo(true);
    return '/';
  }
  if (/^(smarthome:\/\/)?\/?pro\/?$/.test(path)) {
    showPro();
    return '/settings';
  }
  return path;
}
