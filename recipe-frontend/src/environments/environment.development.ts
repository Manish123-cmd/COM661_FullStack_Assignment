// Development settings (npm start). '/api' is forwarded to Flask on
// http://localhost:5003 by proxy.conf.json, so there is no cross-origin call.
export const environment = {
  production: false,
  apiUrl: '/api',
};
