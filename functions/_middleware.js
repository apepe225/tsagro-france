// L'ancienne adresse renvoie vers le nom de domaine (les aperçus *.tsagro-france.pages.dev restent accessibles).
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname === 'tsagro-france.pages.dev') {
    url.hostname = 'tsagro-france.com';
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
}
