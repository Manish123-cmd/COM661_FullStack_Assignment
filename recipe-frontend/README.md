# Recipe Finder – Angular front end

Front end for the COM661 Flask + MongoDB recipe API
(https://github.com/Manish123-cmd/COM661_FullStack_Assignment).

## Run it

1. Start MongoDB and the Flask backend (it listens on http://localhost:5003):
   ```
   python app.py
   ```
2. In this folder:
   ```
   npm install
   npm start
   ```
3. Open http://localhost:4200

## Build for production

```
npm run build
```

The site is written to **`dist/recipe-frontend/browser`** – that is the folder
to publish (Netlify "Publish directory", Vercel "Output directory").
`npm run build` first refreshes the recipe photo list
(`scripts/build-image-manifest.mjs`).

Deep links such as `/recipes/123` work after a refresh on the host thanks to
`public/_redirects` (Netlify) and `vercel.json` (Vercel), which send every
route to `index.html`.

## How the front end talks to the backend

The base URL comes from the build's environment (`src/environments/`, used by
`src/app/api.config.ts`):

| Build                        | `apiUrl`                    |
|------------------------------|-----------------------------|
| `npm start` (development)    | `/api`                      |
| `npm run build` (production) | `https://YOUR-BACKEND-URL`  |

In development the Angular dev server forwards every request that starts
with `/api` to Flask (see `proxy.conf.json`), so the browser never makes a
cross-origin call:

```
/api/guest/recipes  ->  http://localhost:5003/guest/recipes
```

For production, set `apiUrl` in `src/environments/environment.ts` to the
deployed backend, and list the site's address in the backend's
`CORS_ORIGINS`. See "Deploying" in the top-level README.

## Structure

```
src/app/
  api.config.ts              base URL for API calls (from src/environments/)
  models/recipe.ts           TypeScript interfaces matching the API JSON
  services/recipe.service.ts HttpClient calls for the /guest endpoints
  services/api-error.ts      turns HTTP errors into readable messages
  pages/recipe-list/         /recipes  – filters, pagination
  pages/recipe-detail/       /recipes/:id – ingredients, method, nutrition, reviews
  pages/not-found/           404 page for unknown URLs
  app.routes.ts              routes, '' redirects to /recipes
```

## Endpoints used so far

| Page          | Endpoint                                                        |
|---------------|-----------------------------------------------------------------|
| Recipe list   | `GET /guest/recipes?ingredient=&tag=&max_minutes=&page=&limit=` |
| Recipe detail | `GET /guest/recipes/<recipe_id>`                                |

Filters and the current page are kept in the URL query string, so searches
can be bookmarked and survive a refresh.
