// 游戏本身是 public/ 里的静态文件，由 Workers 静态资源直接返回。
// 只有找不到对应文件的请求才会走到这里。
export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/healthz') return Response.json({ status: 'ok' });
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found\n', { status: 404 });
  },
};
