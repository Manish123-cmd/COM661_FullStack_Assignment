# Recipe Finder (COM661 Full Stack Assignment)

[![CI](https://github.com/Manish123-cmd/COM661_FullStack_Assignment/actions/workflows/ci.yml/badge.svg)](https://github.com/Manish123-cmd/COM661_FullStack_Assignment/actions/workflows/ci.yml)

A recipe site: a Flask + MongoDB REST API (`Backend/`) and an Angular front end
(`recipe-frontend/`). 110 food.com recipes with reviews; users can register,
review recipes, and admins manage recipes and reviews.

## Run it locally

1. Start MongoDB on `localhost:27017` with the `receipes_db` database
   (load `Backend/recipes_110_with_tags.json` into its `recipes` collection).
2. Backend, from `Backend/`:
   ```sh
   pip install -r requirement.txt
   python app.py              # http://localhost:5003
   ```
3. Front end, from `recipe-frontend/`:
   ```sh
   npm install
   npm start                  # http://localhost:4200
   ```
   The dev server forwards `/api/...` to Flask (`proxy.conf.json`), so nothing
   else needs configuring. No environment variables are needed locally.

## Deploying

Three free services: **MongoDB Atlas** (database), **Render** (Flask API) and
**Netlify** or **Vercel** (Angular site). Do them in this order, because each
step needs an address from the one before.

### 1. MongoDB Atlas – the database

1. Create a free **M0** cluster at <https://cloud.mongodb.com>.
2. **Database Access** > Add New Database User: username + password (role
   "Read and write to any database"). Keep the password for the URI.
3. **Network Access** > Add IP Address: `0.0.0.0/0` (allow from anywhere).
   Render's free services have no fixed outgoing IP, so this is needed.
4. **Connect** > Drivers: copy the connection string, e.g.
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority`
5. Import the recipes: see [`Backend/scripts/import_to_atlas.md`](Backend/scripts/import_to_atlas.md)
   (`mongoimport ... --collection recipes --file recipes_110_with_tags.json --jsonArray`).

### 2. Render – the Flask API

1. <https://render.com> > New > **Web Service** > connect this GitHub repository.
2. Settings:

   | Setting        | Value                                         |
   |----------------|-----------------------------------------------|
   | Root Directory | `Backend`                                     |
   | Runtime        | Python 3                                      |
   | Build Command  | `pip install -r requirement.txt`              |
   | Start Command  | `gunicorn app:app --bind 0.0.0.0:$PORT`       |
   | Instance Type  | Free                                          |

   (The same start command is in `Backend/Procfile`.)
3. **Environment** variables (see `Backend/.env.example`):

   | Key            | Value                                                        |
   |----------------|--------------------------------------------------------------|
   | `MONGO_URI`    | the Atlas connection string from step 1                      |
   | `MONGO_DB`     | `receipes_db`                                                |
   | `JWT_SECRET`   | a long random string: `python -c "import secrets; print(secrets.token_hex(32))"` |
   | `CORS_ORIGINS` | the site's address from step 3, e.g. `https://recipe-finder.netlify.app` (comma-separate several) |

   Set `JWT_SECRET` here: without it the server makes a new key on every
   deploy or restart, which logs everyone out.
4. Deploy, then open `https://<your-service>.onrender.com/guest/recipes?limit=1`
   – it should return JSON. Free services sleep when idle; the first request
   after a while can take ~30 seconds.

### 3. Netlify or Vercel – the Angular site

1. Put the API's address into
   [`recipe-frontend/src/environments/environment.ts`](recipe-frontend/src/environments/environment.ts):
   `apiUrl: 'https://<your-service>.onrender.com'` (no trailing slash), and commit.
2. **Netlify**: Add new site > Import from Git > this repository.
   [`netlify.toml`](netlify.toml) already sets everything:

   | Setting           | Value                                   |
   |-------------------|-----------------------------------------|
   | Base directory    | `recipe-frontend`                       |
   | Build command     | `npm run build`                         |
   | Publish directory | `dist/recipe-frontend/browser` (inside the base directory) |
   | Node version      | 22                                      |

   **Vercel**: Add New > Project > this repository, Root Directory
   `recipe-frontend`. `vercel.json` already sets the build command and the
   output directory `dist/recipe-frontend/browser`.
3. Deep links (refreshing `/recipes/123`) work on both: `public/_redirects`
   (Netlify) and `vercel.json` (Vercel) send every route to `index.html`.
4. Copy the site's address into the API's `CORS_ORIGINS` on Render (step 2.3)
   and redeploy the API if you changed it.

### Promote an admin

New accounts are ordinary users. Register on the deployed site, then in Atlas:
**Browse Collections** > `receipes_db` > `users` > find your username > edit
the document and change `"role": "user"` to `"role": "admin"`. Or in the Atlas
shell (mongosh):

```js
use receipes_db
db.users.updateOne({ username: "YOUR_USERNAME" }, { $set: { role: "admin" } })
```

Log out and in again on the site; the **Admin** link appears in the navbar.

### What is configured where

| Setting                | Local (default)               | Deployed                         |
|------------------------|-------------------------------|----------------------------------|
| MongoDB                | `mongodb://localhost:27017`   | `MONGO_URI`, `MONGO_DB`          |
| Token signing key      | generated `Backend/.jwt_secret` (gitignored) | `JWT_SECRET`      |
| Allowed site origins   | `http://localhost:4200`       | `CORS_ORIGINS`                   |
| API port               | 5003 (`PORT` if set)          | Render's `$PORT` via gunicorn    |
| Front end → API        | `/api` through the dev proxy  | `apiUrl` in `environment.ts`     |

Never commit real secrets: `.env` files and `.jwt_secret` are gitignored.
