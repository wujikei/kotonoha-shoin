import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { site } from './scripts/static-site.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'atelier-content',
    transformIndexHtml(html, {bundle}) {
      if (!bundle) return html;
      const prefetched=new Set<string>();
      function graph(name:string) {
        const files:string[]=[];
        function visit(key:string) {
          const part=bundle![key];
          if (part?.type!=='chunk'||part.isEntry||prefetched.has(key))return;
          prefetched.add(key);
          files.push(key);
          const meta=part as {viteMetadata?:{importedCss:Set<string>}};
          for(const css of meta.viteMetadata?.importedCss??[]) {
            if (!prefetched.has(css)) files.push(css);
            prefetched.add(css);
          }
          part.imports.forEach(visit);
        }
        const root=Object.values(bundle!).find(file=>file.type==='chunk'&&file.name===name);
        if (root) visit(root.fileName);
        return JSON.stringify(files);
      }
      return html.replace('</title>', `</title>
    <script>
      if (/^#atlas(?:\\/|$)/.test(location.hash)) {
        const prime = (files,priority) => {
          for (const file of files) {
            if (document.querySelector('link[href="/'+file+'"]')) continue;
            const link = document.createElement('link');
            if (file.endsWith('.css')) { link.rel='preload'; link.as='style'; }
            else link.rel='modulepreload';
            link.fetchPriority=priority; link.crossOrigin='anonymous';
            link.href='/'+file; document.head.append(link);
          }
        };
        prime(${graph('Atlas')},'high');
        if (/^#atlas\\/\\d{5}/.test(location.hash)) prime(${graph('CityArticle')},'low');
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
