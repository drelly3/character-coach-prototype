// Serves the prototype from ./www. On animemindset.com the worker answers /arctracker*,
// so strip that prefix before looking up files; on workers.dev the files are at the root.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/arctracker' || url.pathname.startsWith('/arctracker/')) {
      url.pathname = url.pathname.slice('/arctracker'.length) || '/';
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
