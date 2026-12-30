// Canonical host: the site is served on hafizhamdani.my.id; www redirects there.
export const onRequest = async (context: { request: Request; next: () => Promise<Response> }) => {
  const url = new URL(context.request.url);
  if (url.hostname === "www.hafizhamdani.my.id") {
    url.hostname = "hafizhamdani.my.id";
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
};
