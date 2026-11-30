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

## How the front end talks to the backend

Flask does not send CORS headers, so the browser would block calls from
port 4200 to port 5003. Instead, the Angular dev server forwards every
request that starts with `/api` to Flask (see `proxy.conf.json`):

```
/api/guest/recipes  ->  http://localhost:5003/guest/recipes
```

The base URL lives in `src/app/api.config.ts`.

## Structure

```
src/app/
  api.config.ts              base URL for API calls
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
