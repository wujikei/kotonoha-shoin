// Pages cannot set isolation headers. Keep the actual network response, including normal HTTP caching.
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  const page = request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname);
  const worker = request.destination === 'worker' && /^\/(assets|reading-voice)\//.test(url.pathname);
  if (!page && !worker) return;
  event.respondWith(fetch(request).then(response => {
    if (!response.ok || response.redirected) return response;
    const headers = new Headers(response.headers);
    headers.set('Cross-Origin-Embedder-Policy', 'credentialless');
    if (page) headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers});
  }));
});
