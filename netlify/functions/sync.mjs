import { getStore } from '@netlify/blobs';
import { handleSync } from '../lib/core.mjs';

export const config = { path: '/api/sync' };
export default req => handleSync(req, getStore({ name: 'itta', consistency: 'strong' }));
