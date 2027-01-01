import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Sample } from '@verifresh/shared';
import { z } from 'zod';
import { createApp } from './app.ts';
import { openDb } from './db.ts';
import { fakeGrader, geminiGrader } from './grader.ts';

const env = z
  .object({
    NODE_ENV: z.string().default('development'),
    PORT: z.coerce.number().default(3001),
    DATABASE_URL: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().optional(),
    GRADER: z.enum(['gemini', 'fake']).default('gemini'),
    CORS_ORIGIN: z.string().optional(),
    GRADES_PER_DAY: z.coerce.number().int().positive().optional(),
  })
  // An empty line in .env means "not set".
  .parse(Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== '')));

const production = env.NODE_ENV === 'production';
if (production && env.GRADER === 'fake') throw new Error('GRADER=fake is for local work only.');
if (production && !env.DATABASE_URL) throw new Error('DATABASE_URL is required in production.');
if (env.GRADER === 'gemini' && !env.GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY is missing. Add it to .env, or set GRADER=fake to work without AI grading.');
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const samplesDir = `${root}api/samples/`;
const samples = await Promise.all(
  z.array(Sample).parse(JSON.parse(await readFile(`${samplesDir}samples.json`, 'utf8')))
    .map(async (info) => ({ info, jpeg: await readFile(`${samplesDir}${info.id}.jpg`) })),
);

const app = createApp({
  db: await openDb({ url: env.DATABASE_URL, dataDir: `${root}.data` }),
  grader: env.GRADER === 'fake' ? fakeGrader : geminiGrader(env.GEMINI_API_KEY!, env.GEMINI_MODEL),
  samples,
  corsOrigin: env.CORS_ORIGIN,
  limits: env.GRADES_PER_DAY ? { gradesPerDay: env.GRADES_PER_DAY } : {},
});

const web = `${root}app/dist`;
if (existsSync(`${web}/index.html`)) {
  const index = await readFile(`${web}/index.html`, 'utf8');
  app.use('/*', serveStatic({ root: web }));
  app.get('/*', (c) => c.html(index)); // the app's own router handles every other path
}

const server = serve({ fetch: app.fetch, port: env.PORT }, () => console.log(`VeriFresh is running on http://localhost:${env.PORT}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.close(() => process.exit(0)));
