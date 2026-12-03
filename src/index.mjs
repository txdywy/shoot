export default {
  fetch(request) {
    switch (new URL(request.url).pathname) {
      case '/':
        return new Response('shoot\n');
      case '/healthz':
        return Response.json({ status: 'ok' });
      default:
        return new Response('Not found\n', { status: 404 });
    }
  },
};
