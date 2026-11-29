import { createLocalRepo } from './local.js';
import { createCloudRepo } from './cloud.js';
export const readConfig = (env = import.meta.env) => ({ url: (env.VITE_SUPABASE_URL || '').replace(/\/$/, ''), anonKey: env.VITE_SUPABASE_ANON_KEY || '', mailto: env.VITE_CONTACT_EMAIL || '' });
export { createLocalRepo, createCloudRepo };
