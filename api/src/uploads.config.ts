import { resolve } from 'node:path';

export const uploadsDirectory = resolve(process.env.UPLOADS_DIR || 'uploads');
