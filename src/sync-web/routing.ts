import { useEffect, useState } from 'react';

export type ViewName = 'resumen' | 'cuadernos' | 'carpetas' | 'pdf' | 'conexion';

export interface Route {
  view: ViewName;
  notebookId?: string;
  pageId?: string;
  folderId?: string;
  newNotebook?: boolean;
}

const VIEWS: ViewName[] = ['resumen', 'cuadernos', 'carpetas', 'pdf', 'conexion'];

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = clean.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const params = new URLSearchParams(queryPart);
  const first = segments[0] as ViewName | undefined;
  const view: ViewName = first && VIEWS.includes(first) ? first : 'resumen';

  const route: Route = { view };
  if (view === 'cuadernos') {
    if (segments[1]) route.notebookId = safeDecode(segments[1]);
    const folder = params.get('carpeta');
    if (folder) route.folderId = folder;
    const page = params.get('pagina');
    if (page) route.pageId = page;
    if (params.get('nuevo') === '1') route.newNotebook = true;
  }
  return route;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function routeToHash(route: Partial<Route> & { view: ViewName }): string {
  const view = route.view;
  if (view === 'cuadernos' && route.notebookId) {
    const params = new URLSearchParams();
    if (route.pageId) params.set('pagina', route.pageId);
    const query = params.toString();
    return `#/cuadernos/${encodeURIComponent(route.notebookId)}${query ? `?${query}` : ''}`;
  }
  const params = new URLSearchParams();
  if (view === 'cuadernos') {
    if (route.folderId) params.set('carpeta', route.folderId);
    if (route.newNotebook) params.set('nuevo', '1');
  }
  const query = params.toString();
  return `#/${view}${query ? `?${query}` : ''}`;
}

export function navigate(route: Partial<Route> & { view: ViewName }, replace = false): void {
  const hash = routeToHash(route);
  if (replace) {
    const url = `${window.location.pathname}${window.location.search}${hash}`;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else if (window.location.hash !== hash) {
    window.location.hash = hash;
  }
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    if (!window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/resumen`);
    }
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
