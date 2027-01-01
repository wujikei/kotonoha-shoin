import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { site } from './scripts/static-site.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'atelier-content',
    transformIndexHtml(html, {bundle}) {
      if (!bundle) return html;
      const atlas=Object.values(bundle).find(file=>file.type==='chunk' && file.name==='Atlas');
      if (!atlas) return html;
      return html.replace('</title>', `</title>
    <script>
      if (/^#atlas(?:\\/|$)/.test(location.hash)) {
        const link = document.createElement('link');
        link.rel = 'modulepreload'; link.crossOrigin = 'anonymous';
        link.href = '/${atlas.fileName}'; document.head.append(link);
      }
    </script>`);
    },
    configureServer(server) {
      // These large directories are outside Vite's watcher and its startup-only public file list.
      const serve=site(server.config.publicDir);
      server.middlewares.use((req,res,next)=>{
        if (/^\/(atlas|books|voices)\//.test(req.url??'')) return serve(req,res);
        next();
      });
    },
  }],
  server: {
    watch: { ignored: ['**/.work/**', '**/public/atlas/**', '**/public/voices/**', '**/public/books/**'] },
  },
  build: {
    copyPublicDir: process.env.KOTO_SHELL !== '1',
    target: process.env.KOTO_SHELL ? 'chrome110' : 'esnext',
    cssCodeSplit: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-motion', test: /node_modules[\\/]motion/ },
            { name: 'vendor-ui', test: /node_modules[\\/](lucide-react|@number-flow|liquid-glass-react|bezier-easing)/ },
            { name: 'corpus-literature', test: /src[\\/]data[\\/](literatureCorpus|curatedBooklistData)/ },
          ],
        },
      },
    },
  },
});
