# Loading the recipes into MongoDB Atlas

The backend reads recipes from the `recipes` collection of the database named
by `MONGO_DB` (default `receipes_db`). Load `recipes_110_with_tags.json` into
Atlas once, with `mongoimport` from the
[MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools).

1. In Atlas, open your cluster > **Connect** > **Drivers** and copy the
   connection string (`mongodb+srv://...`). Put your database user's name and
   password into it.
2. From the `Backend/` folder, run (one line):

   ```sh
   mongoimport --uri "mongodb+srv://<user>:<password>@<cluster>.mongodb.net/receipes_db" --collection recipes --file recipes_110_with_tags.json --jsonArray
   ```

   The file is one JSON array, so `--jsonArray` is required. The database
   name goes in the URI path (`/receipes_db`); use the same name as `MONGO_DB`.
3. Check it: Atlas > **Browse Collections** > `receipes_db.recipes` should show
   **110** documents.

To load it again from scratch, add `--drop` (this deletes the collection
first, including any reviews written since).

Users are not imported: register on the deployed site, then make your account
an admin (see "Promote an admin" in the top-level README).
