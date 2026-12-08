import { getStore } from '@netlify/blobs';
import { handleDoc } from '../lib/core.mjs';

export const config = { path: '/api/doc' };
export default req => handleDoc(req, getStore({ name: 'itta', consistency: 'strong' }));
