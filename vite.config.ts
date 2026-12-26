import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { readFileSync, writeFileSync } from 'fs';

// Link previews (WhatsApp and the like) do not run JavaScript, so /read needs its own HTML with the book's details.
const readPage = () => ({
  name: 'read-page',
  apply: 'build' as const,
  closeBundle() {
    const title = 'Gentle Architect: The Lonely Build, by Aaron Prince';
    const text = 'Read the preface free.';
    const image = 'https://aaronprince.vercel.app/read/share.jpg';
    const values: Record<string, string> = {
      'og:title': title,
      'og:description': text,
      'og:site_name': 'Gentle Architect',
      'og:image': image,
      'og:image:alt': 'Cover of Gentle Architect',
      'twitter:image': image,
      description: text,
    };
    const html = readFileSync(path.resolve(__dirname, 'dist/index.html'), 'utf8')
      .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
      .replace(/(<meta\s+(?:property|name)="([^"]+)"\s+content=")[^"]*"/g, (all, start, key) =>
        values[key] ? `${start}${values[key]}"` : all,
      );
    writeFileSync(path.resolve(__dirname, 'dist/read.html'), html);
  },
});

export default defineConfig({
  plugins: [react(), readPage()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
