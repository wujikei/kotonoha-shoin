import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { site } from './scripts/static-site.mjs';
import { xy } from './src/atlas/space.ts';

// Town codes mostly follow geography: ~50 runs instead of a second round trip for 1,912 rows.
function firstTiles() {
  const {places}=JSON.parse(readFileSync('public/atlas/gazetteer.json','utf8'));
  const ranges:[number,string][]=[];
  for (const [id,,,,,lng,lat] of places.sort()) {
    const key=xy(lng,lat).map(n=>Math.floor(n/2048)).join('-');
    const last=ranges.at(-1);
    if (last && last[1]===key) last[0]=Number(id);
    else ranges.push([Number(id),key]);
  }
  return JSON.stringify(ranges);
}

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'atelier-content',
    transformIndexHtml(html, {bundle}) {
      if (!bundle) return html;
      function graph(name:string) {
        const prefetched=new Set<string>();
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
      return html.replace('/* firstTiles */[]',firstTiles()).replace('</title>', `</title>
    <script>
      {
        const [section, part] = location.hash.split('/');
        const prime = (files,priority='high') => {
          for (const file of files) {
            if (document.querySelector('link[href="/'+file+'"]')) continue;
            const link = document.createElement('link');
            if (file.endsWith('.css')) { link.rel='preload'; link.as='style'; }
            else link.rel='modulepreload';
            link.fetchPriority=priority; link.crossOrigin='anonymous';
            link.href='/'+file; document.head.append(link);
          }
        };
        if (section === '#atlas') {
          prime(${graph('Atlas')});
          addEventListener('DOMContentLoaded', () => {
            if (/^#atlas\\/\\d{5}/.test(location.hash)) prime(${graph('CityArticle')},'low');
            if (location.hash === '#atlas') prime(${graph('AtlasIndex')},'low');
          },{once:true});
        } else if (section === '#path') {
          prime(${graph('Path')});
        } else if (section === '#tree') {
          prime(${graph('Tree')});
        } else if (section === '#scene') {
          prime(${graph('Scene')});
        } else if (section === '#learn') {
          prime(${graph('Lessons')});
        } else if (section === '#kana') {
          prime(${graph('KanaStudio')});
        } else if (section === '#reading') {
          prime(${graph('ReadingSalon')});
          if (part === 'book') prime(${graph('BookReader')});
          if (part === 'along') prime(${graph('Lantern')});
          if (part === 'listen') prime(${graph('ListeningShelf')});
        }
      }
    </script>`);
    },
    configureServer(server) {
      // These large directories are outside Vite's watcher and its startup-only public file list.
      const serve=site(server.config.publicDir);
      server.middlewares.use((req,res,next)=>{
        if (/^\/(atlas|books|voices|word-audio|diction|recitals|oral)\//.test(req.url??'')) return serve(req,res);
        next();
      });
    },
  }],
  server: {
    watch: { ignored: ['**/.work/**', '**/public/atlas/**', '**/public/voices/**', '**/public/books/**', '**/public/diction/**', '**/public/recitals/**', '**/public/oral/**'] },
  },
  build: {
    copyPublicDir: process.env.KOTO_SHELL !== '1',
    target: process.env.KOTO_SHELL ? 'chrome110' : 'esnext',
    cssCodeSplit: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'atlas-routes',
              test: /src[\\/]atlas[\\/](postRoads|exchanges|trails|gazetteer|space|encounters|lookup|useIndex)\.ts$/,
              includeDependenciesRecursively: false,
            },
            { name: 'vendor-motion', test: /node_modules[\\/]motion/ },
            { name: 'vendor-ui', test: /node_modules[\\/](lucide-react|@number-flow|liquid-glass-react|bezier-easing)/ },
            { name: 'corpus-literature', test: /src[\\/]data[\\/](literatureCorpus|curatedBooklistData)/ },
          ],
        },
      },
    },
  },
});
