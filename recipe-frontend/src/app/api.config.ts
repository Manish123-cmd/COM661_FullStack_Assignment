import { environment } from '../environments/environment';

// Base URL for every backend call, from the build's environment:
// development '/api' (proxied to Flask), production the deployed backend.
export const API_URL = environment.apiUrl;
