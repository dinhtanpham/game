import { defineConfig } from 'vite';

/** `BASE_PATH` is where the site is served from: `/` by default, `/game/` on GitHub Pages. */
export default defineConfig({ base: process.env.BASE_PATH ?? '/' });
