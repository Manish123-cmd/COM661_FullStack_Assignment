// These interfaces mirror the JSON used by the Flask /auth endpoints.

// Body of POST /auth/register and POST /auth/login
export interface Credentials {
  username: string;
  password: string;
}

// 201 response of POST /auth/register. No token is returned;
// the user has to log in separately.
export interface RegisterResponse {
  message: string;
  username: string;
  role: string;
}

// 200 response of POST /auth/login. The token is a JWT valid for 30 minutes.
export interface LoginResponse {
  message: string;
  username: string;
  role: string;
  token: string;
}

// 200 response of GET /auth/check
export interface SessionCheckResponse {
  message: string;
  username: string;
  role: string;
}

// The logged-in user, kept in a signal and in localStorage.
export interface CurrentUser {
  username: string;
  role: string;
  token: string;
}
