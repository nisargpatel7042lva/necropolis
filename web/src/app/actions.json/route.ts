import type { ActionsJson } from '@solana/actions-spec';
import { actionJson, preflight } from '@/lib/actions';

export const OPTIONS = preflight;

// Lets blink clients unfurl our normal page URLs (e.g. /grave/<mint>) as blinks.
export function GET() {
  const body: ActionsJson = {
    rules: [
      { pathPattern: '/grave/*', apiPath: '/api/actions/grave/*' },
      { pathPattern: '/seance', apiPath: '/api/actions/seance' },
      { pathPattern: '/api/actions/**', apiPath: '/api/actions/**' },
    ],
  };
  return actionJson(body);
}
