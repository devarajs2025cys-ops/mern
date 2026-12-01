import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}
