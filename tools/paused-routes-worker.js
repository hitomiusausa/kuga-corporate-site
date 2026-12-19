// The source remains in Git; these services are deliberately unavailable publicly.
// Guard the routes before asset delivery so older cached assets cannot reopen them.
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const paused = ['/check', '/visit-card', '/docs/revenue-business'];
    if (paused.some(prefix => path === prefix || path.startsWith(prefix + '/'))) {
      return new Response(request.method === 'HEAD' ? null : 'このサービスは一時非公開です。', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store, max-age=0, must-revalidate',
          'CDN-Cache-Control': 'no-store',
          'Cloudflare-CDN-Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }
    return env.ASSETS.fetch(request);
  }
};
