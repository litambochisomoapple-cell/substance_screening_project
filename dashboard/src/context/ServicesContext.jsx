// Provides the API services to the component tree.
// Components ask for "the api" instead of importing axios directly (Dependency Inversion),
// so a test can render any page with a fake api.
import { createContext, useContext, useMemo } from 'react';
import { createHttpClient } from '../lib/http';
import { createApi } from '../api';
import { session } from '../lib/session';

const ServicesContext = createContext(null);

export function ServicesProvider({ api: injected, children }) {
  const api = useMemo(() => injected ?? createApi(createHttpClient({
    getToken: session.getToken,
    onUnauthorized: () => session.clear(),
  })), [injected]);
  return <ServicesContext.Provider value={api}>{children}</ServicesContext.Provider>;
}

export function useApi() {
  const api = useContext(ServicesContext);
  if (!api) throw new Error('useApi must be used inside <ServicesProvider>');
  return api;
}
