import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

if (!location.hash || location.hash === '#home') {
  const face = {washi:'Shu',ukiyo:'Kaisei',glass:'Zen',yozakura:'Nocturne',anime:'Cinema'}[document.documentElement.dataset.theme ?? 'washi'];
  const fonts = ['Imprint','Kotonoha','Titles','"Instrument Serif"',face];
  void Promise.allSettled(fonts.map(font => document.fonts.load('500 20px ' + font)));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
