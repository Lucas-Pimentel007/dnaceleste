import type { IncomingMessage, ServerResponse } from 'http';
import { createApp } from '../server/app.ts';

// Disable Vercel's default body parser so Express preserves exact raw bytes
// for Cakto HMAC-SHA256 webhook signature verification.
export const config = {
  api: {
    bodyParser: false,
  },
};

const app = createApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
