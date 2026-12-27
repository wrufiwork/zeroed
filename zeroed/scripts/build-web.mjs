// Builds the web app in one mode, whatever .env.local says.
//   node scripts/build-web.mjs offline [outDir]   demo mode, no Supabase (for the e2e suite)
//   node scripts/build-web.mjs online  [outDir]   uses .env.local (your Supabase project)
// --clear every time: Expo caches the inlined EXPO_PUBLIC_* values otherwise.
import { spawnSync } from 'node:child_process';

const [mode = 'online', out = mode === 'offline' ? 'dist' : 'dist-online'] = process.argv.slice(2);
if (!['offline', 'online'].includes(mode)) { console.error('mode is offline or online'); process.exit(2); }
// Tree shaking drops unused code (most of the icon set): 4.9 MB of JavaScript becomes 2.1 MB.
const env = { ...process.env, CI: '1', EXPO_UNSTABLE_TREE_SHAKING: '1', EXPO_UNSTABLE_METRO_OPTIMIZE_GRAPH: '1' };
// Expo does not override variables that are already set, so empty ones switch the online keys off.
if (mode === 'offline') Object.assign(env, { EXPO_PUBLIC_SUPABASE_URL: '', EXPO_PUBLIC_SUPABASE_ANON_KEY: '' });
const r = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--clear', '--output-dir', out], { env, stdio: 'inherit', shell: true });
process.exit(r.status ?? 1);
