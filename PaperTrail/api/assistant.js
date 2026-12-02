// Vercel serverless function: POST /api/assistant. Keys come from server-side environment variables only.
import { createNodeHandler } from './_lib/node-adapter.js';

export const config = { maxDuration: 60 };
export default createNodeHandler();
