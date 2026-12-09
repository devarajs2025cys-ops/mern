import { env } from 'node:process';

const defaultOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://pulsework-snowy.vercel.app',
];

const configuredOrigins = (env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const origins = [...new Set([...defaultOrigins, ...configuredOrigins])];

const corsConfig = {
  origin: origins.length === 1 ? origins[0] : origins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

export default corsConfig;
