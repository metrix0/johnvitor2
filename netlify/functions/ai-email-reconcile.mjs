import { reconcileEmailOutbox } from './ai.mjs';
export const config = { schedule: '0 * * * *' };
export default async function handler() {
  await reconcileEmailOutbox();
  return new Response(null, { status: 204 });
}
