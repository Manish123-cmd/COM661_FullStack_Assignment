import os

from pymongo import MongoClient

# Connection settings come from the environment when deployed (MongoDB Atlas);
# the fallbacks are the local development database.
MONGO_URI = os.environ.get("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB = os.environ.get("MONGO_DB", "receipes_db")

client = MongoClient(
    MONGO_URI,
    serverSelectionTimeoutMS=5000
)

db = client[MONGO_DB]
recipes = db["recipes"]
users = db["users"]
