from flask import Flask, jsonify, request, g
from flask_cors import CORS
from flask_limiter import Limiter
from bson import ObjectId
from db import recipes, users
from werkzeug.security import generate_password_hash, check_password_hash
import jwt
import datetime
import math
from functools import wraps
from pathlib import Path
import secrets
import re
import os
app = Flask(__name__)

# Reject request bodies over 100 KB (see the 413 handler below).
app.config["MAX_CONTENT_LENGTH"] = 100 * 1024


# The visitor's IP, used as the rate-limit key.
#
# On Render a request goes visitor -> Cloudflare -> Render's internal proxy -> app.
# request.remote_addr is that internal proxy (e.g. 10.29.x.x), the same for
# every visitor, so limiting on it would make all users share one count.
# Cloudflare puts the address it received the request from in True-Client-IP and
# CF-Connecting-IP (checked in Render's logs: both held the real visitor IP).
# The left-most X-Forwarded-For entry is not used: a client can send that header
# itself, and proxies only append to it. Locally (no Cloudflare) neither header
# is set, so remote_addr is used.
def client_ip():
    for header in ("True-Client-IP", "CF-Connecting-IP"):
        value = request.headers.get(header, "").strip()
        if value:
            return value
    return request.remote_addr or "unknown"


# Rate limits per client IP, kept in memory (reset when the server restarts).
# This needs a single server process: gunicorn --workers 1 (see Procfile).
limiter = Limiter(
    key_func=client_ip,
    app=app,
    storage_uri="memory://",
)

# Input limits (checked with 400 responses).
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.\-@]{3,30}$")
PASSWORD_MIN, PASSWORD_MAX = 8, 128
COMMENT_MAX = 2000
RECIPE_NAME_MAX = 200
LIST_ITEM_MAX = 500
LIST_ITEMS_MAX = 100
NUTRITION_KEYS = {
    "calories", "total_fat_pdv", "sugar_pdv", "sodium_pdv",
    "protein_pdv", "saturated_fat_pdv", "carbohydrates_pdv",
}


@app.errorhandler(429)
def too_many_requests(_error):
    return jsonify({"message": "Too many attempts. Try again in a minute."}), 429


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify({"message": "Request is too large (maximum 100 KB)."}), 413


# Shared checks for the admin create/update recipe body.
# Returns an error message, or None when the fields are valid.
def recipe_body_error(data):
    name = data.get("name")
    minutes = data.get("minutes")

    if not isinstance(name, str) or not name.strip():
        return "Recipe name is required"

    if len(name.strip()) > RECIPE_NAME_MAX:
        return f"Recipe name must be at most {RECIPE_NAME_MAX} characters"

    if type(minutes) is not int or minutes < 0:
        return "minutes must be a non-negative integer"

    # Check that these fields contain lists of non-empty strings.
    for field in ["ingredients", "steps", "tags"]:
        value = data.get(field)

        if not isinstance(value, list):
            return f"{field} must be a list"

        if field != "tags" and not value:
            return f"{field} cannot be empty"

        if len(value) > LIST_ITEMS_MAX:
            return f"{field} can have at most {LIST_ITEMS_MAX} items"

        for item in value:
            if not isinstance(item, str) or not item.strip():
                return f"{field} must contain non-empty strings"

            if len(item) > LIST_ITEM_MAX:
                return f"Each item in {field} must be at most {LIST_ITEM_MAX} characters"

    nutrition = data.get("nutrition")

    if not isinstance(nutrition, dict):
        return "nutrition must be a JSON object"

    unknown = set(nutrition) - NUTRITION_KEYS
    if unknown:
        return "nutrition has unknown fields: " + ", ".join(sorted(unknown))

    for key, value in nutrition.items():
        # bool is a subclass of int in Python, so rule it out explicitly.
        if (
            type(value) not in (int, float)
            or not math.isfinite(value)
            or value < 0
        ):
            return f"nutrition.{key} must be a number of at least 0"

    return None


# Shared checks for a review body. Returns an error message or None.
def review_body_error(data):
    rating = data.get("rating")
    comment = data.get("comment")

    if type(rating) is not int or rating < 1 or rating > 5:
        return "Rating must be a whole number between 1 and 5"

    if not isinstance(comment, str) or not comment.strip():
        return "Comment is required"

    if len(comment.strip()) > COMMENT_MAX:
        return f"Comment must be at most {COMMENT_MAX} characters"

    return None


# Signing key for login tokens. When deployed it comes from the JWT_SECRET
# environment variable. For local development, if that is not set, a key is
# created on the first run and kept in .jwt_secret (gitignored).
def load_jwt_secret():
    secret = os.environ.get("JWT_SECRET", "").strip()
    if secret:
        return secret

    secret_file = Path(__file__).parent / ".jwt_secret"
    if not secret_file.exists():
        secret_file.write_text(secrets.token_hex(32), encoding="utf-8")
    return secret_file.read_text(encoding="utf-8").strip()


app.config["JWT_SECRET_KEY"] = load_jwt_secret()

# Let the deployed frontend call this API from another origin.
# CORS_ORIGINS is a comma-separated list, e.g. "https://my-site.netlify.app".
# (Locally the Angular dev server proxies /api, so no cross-origin call is made.)
cors_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ORIGINS", "http://localhost:4200").split(",")
    if origin.strip()
]
CORS(
    app,
    origins=cors_origins,
    allow_headers=["Content-Type", "Authorization"],
    methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
)

# Get recipes with ingredient, tag, time filters and pagination.
@app.route("/guest/recipes", methods=["GET"])
def get_recipes():
    ingredient = request.args.get("ingredient", "").strip()
    tag = request.args.get("tag", "").strip()
    max_minutes = request.args.get("max_minutes")

    try:
        page = int(request.args.get("page", 1))
        limit = int(request.args.get("limit", 10))
    except ValueError:
        return jsonify({
            "message": "page and limit must be whole numbers"
        }), 400

    if page < 1 or limit < 1 or limit > 50:
        return jsonify({
            "message": "page must be at least 1 and limit must be between 1 and 50"
        }), 400

    query = {}

    # Search for an ingredient, ignoring capital letters.
    if ingredient:
        query["ingredients"] = {
            "$regex": re.escape(ingredient),
            "$options": "i"
        }

    # Match a complete tag, ignoring capital letters.
    if tag:
        query["tags"] = {
            "$regex": "^" + re.escape(tag) + "$",
            "$options": "i"
        }

    # Only include recipes within the requested cooking time.
    if max_minutes is not None:
        try:
            max_minutes = int(max_minutes)
        except ValueError:
            return jsonify({
                "message": "max_minutes must be a whole number"
            }), 400

        if max_minutes < 0:
            return jsonify({
                "message": "max_minutes must be at least 0"
            }), 400

        query["minutes"] = {"$lte": max_minutes}

    total = recipes.count_documents(query)

    records = list(
        recipes.find(query, {"_id": 0})
        .sort("recipe_id", 1)
        .skip((page - 1) * limit)
        .limit(limit)
    )

    return jsonify({
        "page": page,
        "limit": limit,
        "total": total,
        "recipes": records
    }), 200

# Get the full details of one recipe using its recipe ID.
@app.route("/guest/recipes/<int:recipe_id>", methods=["GET"])
def get_recipe(recipe_id):
    recipe = recipes.find_one(
        {"recipe_id": recipe_id},
        {"_id": 0}
    )

    if recipe is None:
        return jsonify({"message": "Recipe not found"}), 404

    return jsonify(recipe), 200


# Get the nested reviews belonging to one recipe.
@app.route("/guest/recipes/<int:recipe_id>/reviews", methods=["GET"])
def get_recipe_reviews(recipe_id):
    recipe = recipes.find_one(
        {"recipe_id": recipe_id},
        {"_id": 0, "reviews": 1}
    )

    if recipe is None:
        return jsonify({"message": "Recipe not found"}), 404

    return jsonify({
        "recipe_id": recipe_id,
        "reviews": recipe.get("reviews", [])
    }), 200


# Get one specific review belonging to a recipe.
@app.route(
    "/guest/recipes/<int:recipe_id>/reviews/<string:review_id>",
    methods=["GET"]
)
def get_one_review(recipe_id, review_id):
    recipe = recipes.find_one(
        {"recipe_id": recipe_id},
        {"_id": 0, "reviews": 1}
    )

    if recipe is None:
        return jsonify({"message": "Recipe not found"}), 404

    for review in recipe.get("reviews", []):
        if review.get("review_id") == review_id:
            return jsonify(review), 200

    return jsonify({"message": "Review not found"}), 404

# Register a new application user.
@app.route("/auth/register", methods=["POST"])
@limiter.limit("3 per minute", methods=["POST"])
def register():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "A JSON object is required"}), 400

    username = data.get("username")
    password = data.get("password")

    if not isinstance(username, str) or not username.strip():
        return jsonify({"message": "Username is required"}), 400

    username = username.strip()

    if not USERNAME_PATTERN.match(username):
        return jsonify({
            "message": "Username must be 3–30 characters: letters, numbers, _ . - or @"
        }), 400

    if not isinstance(password, str) or len(password) < PASSWORD_MIN:
        return jsonify({
            "message": f"Password must be at least {PASSWORD_MIN} characters"
        }), 400

    if len(password) > PASSWORD_MAX:
        return jsonify({
            "message": f"Password must be at most {PASSWORD_MAX} characters"
        }), 400

    if users.find_one({"username": username}):
        return jsonify({"message": "Username already exists"}), 409

    user = {
        "username": username,
        "password_hash": generate_password_hash(password),
        "role": "user"
    }

    users.insert_one(user)

    return jsonify({
        "message": "User registered successfully",
        "username": username,
        "role": "user"
    }), 201


# Check the token and find the logged-in user.
def jwt_required(func):
    @wraps(func)
    def jwt_required_wrapper(*args, **kwargs):
        authorization = request.headers.get("Authorization", "")

        if not authorization.startswith("Bearer "):
            return jsonify({"message": "Bearer token is required"}), 401

        token = authorization[7:].strip()

        try:
            data = jwt.decode(
                token,
                app.config["JWT_SECRET_KEY"],
                algorithms=["HS256"],
                options={"require": ["sub", "exp"]}
            )
        except jwt.ExpiredSignatureError:
            return jsonify({"message": "Token has expired"}), 401
        except jwt.InvalidTokenError:
            return jsonify({"message": "Token is invalid"}), 401

        # Check that the token contains a valid MongoDB user ID.
        if not ObjectId.is_valid(data["sub"]):
            return jsonify({"message": "Token is invalid"}), 401

        user = users.find_one({"_id": ObjectId(data["sub"])})

        if user is None:
            return jsonify({"message": "User not found"}), 401

        # Make the account available to the protected function.
        g.current_user = user

        return func(*args, **kwargs)

    return jwt_required_wrapper

# Allow access only to a logged-in administrator.
def admin_required(func):
    @wraps(func)
    def admin_required_wrapper(*args, **kwargs):
        if g.current_user.get("role") != "admin":
            return jsonify({"message": "Admin access required"}), 403

        return func(*args, **kwargs)

    return admin_required_wrapper

# Show the account identified by the login token.
@app.route("/auth/check", methods=["GET"])
@jwt_required
def check_login():
    return jsonify({
        "message": "Token is valid",
        "username": g.current_user["username"],
        "role": g.current_user["role"]
    }), 200

# Let an administrator view recipes using the existing search and pagination.
@app.route("/admin/recipes", methods=["GET"])
@jwt_required
@admin_required
def get_admin_recipes():
    return get_recipes()


# Let a logged-in user view their own account details.
@app.route("/user/profile", methods=["GET"])
@jwt_required
def get_user_profile():
    return jsonify({
        "user_id": str(g.current_user["_id"]),
        "username": g.current_user["username"],
        "role": g.current_user["role"]
    }), 200

# Check the username and password, then create a login token.
@app.route("/auth/login", methods=["POST"])
@limiter.limit("5 per minute", methods=["POST"])
def login():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "A JSON object is required"}), 400

    username = data.get("username")
    password = data.get("password")

    if not isinstance(username, str) or not isinstance(password, str):
        return jsonify({"message": "Username and password are required"}), 400

    # No pattern or minimum here, so existing accounts can always log in;
    # the cap only stops very long inputs from reaching the password hasher.
    if len(username) > 100 or len(password) > PASSWORD_MAX:
        return jsonify({"message": "Invalid username or password"}), 401

    user = users.find_one({"username": username.strip()})

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify({"message": "Invalid username or password"}), 401

    token = jwt.encode(
        {
            "sub": str(user["_id"]),
            "exp": datetime.datetime.now(datetime.timezone.utc)
            + datetime.timedelta(minutes=30)
        },
        app.config["JWT_SECRET_KEY"],
        algorithm="HS256"
    )

    return jsonify({
        "message": "Login successful",
        "username": user["username"],
        "role": user["role"],
        "token": token
    }), 200

# Allow an administrator to create a recipe.
@app.route("/admin/recipes", methods=["POST"])
@jwt_required
@admin_required
def add_recipe():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "A JSON object is required"}), 400

    recipe_id = data.get("recipe_id")
    name = data.get("name")
    minutes = data.get("minutes")

    if type(recipe_id) is not int or recipe_id < 1:
        return jsonify({"message": "recipe_id must be a positive integer"}), 400

    error = recipe_body_error(data)
    if error:
        return jsonify({"message": error}), 400

    if recipes.find_one({"recipe_id": recipe_id}):
        return jsonify({"message": "Recipe ID already exists"}), 409

    recipe = {
        "recipe_id": recipe_id,
        "name": name.strip(),
        "minutes": minutes,
        "ingredients": data["ingredients"],
        "steps": data["steps"],
        "tags": data["tags"],
        "nutrition": data["nutrition"],
        "reviews": []
    }

    recipes.insert_one(recipe)

    return jsonify({
        "message": "Recipe created successfully",
        "recipe_id": recipe_id
    }), 201

# Allow an administrator to update a recipe's details.
@app.route("/admin/recipes/<int:recipe_id>", methods=["PUT"])
@jwt_required
@admin_required
def update_recipe(recipe_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "A JSON object is required"}), 400

    name = data.get("name")
    minutes = data.get("minutes")

    error = recipe_body_error(data)
    if error:
        return jsonify({"message": error}), 400

    result = recipes.update_one(
        {"recipe_id": recipe_id},
        {
            "$set": {
                "name": name.strip(),
                "minutes": minutes,
                "ingredients": data["ingredients"],
                "steps": data["steps"],
                "tags": data["tags"],
                "nutrition": data["nutrition"]
            }
        }
    )

    if result.matched_count == 0:
        return jsonify({"message": "Recipe not found"}), 404

    return jsonify({"message": "Recipe updated successfully"}), 200

# Allow an administrator to delete a recipe and its embedded reviews.
@app.route("/admin/recipes/<int:recipe_id>", methods=["DELETE"])
@jwt_required
@admin_required
def delete_recipe(recipe_id):
    result = recipes.delete_one({"recipe_id": recipe_id})

    if result.deleted_count == 0:
        return jsonify({"message": "Recipe not found"}), 404

    return jsonify({"message": "Recipe deleted successfully"}), 200

# Let a logged-in user add a review to a recipe.
@app.route("/user/recipes/<int:recipe_id>/reviews", methods=["POST"])
@limiter.limit("20 per minute", methods=["POST"])
@jwt_required
def add_review(recipe_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "A JSON object is required"}), 400

    rating = data.get("rating")
    comment = data.get("comment")

    error = review_body_error(data)
    if error:
        return jsonify({"message": error}), 400

    # Take the author's identity from the verified login token.
    review = {
        "review_id": str(ObjectId()),
        "user_id": str(g.current_user["_id"]),
        "username": g.current_user["username"],
        "rating": rating,
        "comment": comment.strip(),
        "date": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "source": "application"
    }

    result = recipes.update_one(
        {"recipe_id": recipe_id},
        {"$push": {"reviews": review}}
    )

    if result.matched_count == 0:
        return jsonify({"message": "Recipe not found"}), 404

    return jsonify({
        "message": "Review added successfully",
        "recipe_id": recipe_id,
        "review": review
    }), 201

# Let a logged-in user view their own application reviews.
@app.route("/user/reviews", methods=["GET"])
@jwt_required
def get_my_reviews():
    user_id = str(g.current_user["_id"])
    my_reviews = []

    records = recipes.find(
        {"reviews.user_id": user_id},
        {"_id": 0, "recipe_id": 1, "name": 1, "reviews": 1}
    )

    for recipe in records:
        for review in recipe.get("reviews", []):
            if (
                review.get("user_id") == user_id
                and review.get("source") == "application"
            ):
                my_reviews.append({
                    "recipe_id": recipe["recipe_id"],
                    "recipe_name": recipe["name"],
                    "review": review
                })

    return jsonify({
        "total": len(my_reviews),
        "reviews": my_reviews
    }), 200

# Let a logged-in user update only their own application review.
@app.route(
    "/user/recipes/<int:recipe_id>/reviews/<string:review_id>",
    methods=["PUT"]
)
@limiter.limit("20 per minute", methods=["PUT"])
@jwt_required
def update_my_review(recipe_id, review_id):
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"message": "A JSON object is required"}), 400

    rating = data.get("rating")
    comment = data.get("comment")

    error = review_body_error(data)
    if error:
        return jsonify({"message": error}), 400

    recipe = recipes.find_one(
        {"recipe_id": recipe_id},
        {"_id": 0, "reviews": 1}
    )

    if recipe is None:
        return jsonify({"message": "Recipe not found"}), 404

    selected_review = None

    for review in recipe.get("reviews", []):
        if review.get("review_id") == review_id:
            selected_review = review
            break

    if selected_review is None:
        return jsonify({"message": "Review not found"}), 404

    user_id = str(g.current_user["_id"])

    if (
        selected_review.get("source") != "application"
        or selected_review.get("user_id") != user_id
    ):
        return jsonify({
            "message": "You can only update your own application reviews"
        }), 403

    result = recipes.update_one(
        {
            "recipe_id": recipe_id,
            "reviews": {
                "$elemMatch": {
                    "review_id": review_id,
                    "user_id": user_id,
                    "source": "application"
                }
            }
        },
        {
            "$set": {
                "reviews.$.rating": rating,
                "reviews.$.comment": comment.strip()
            }
        }
    )

    if result.matched_count == 0:
        return jsonify({"message": "Recipe or review no longer exists"}), 404

    return jsonify({"message": "Review updated successfully"}), 200


# Let a logged-in user delete only their own application review.
@app.route(
    "/user/recipes/<int:recipe_id>/reviews/<string:review_id>",
    methods=["DELETE"]
)
@jwt_required
def delete_my_review(recipe_id, review_id):
    recipe = recipes.find_one(
        {"recipe_id": recipe_id},
        {"_id": 0, "reviews": 1}
    )

    if recipe is None:
        return jsonify({"message": "Recipe not found"}), 404

    selected_review = None

    for review in recipe.get("reviews", []):
        if review.get("review_id") == review_id:
            selected_review = review
            break

    if selected_review is None:
        return jsonify({"message": "Review not found"}), 404

    user_id = str(g.current_user["_id"])

    if (
        selected_review.get("source") != "application"
        or selected_review.get("user_id") != user_id
    ):
        return jsonify({
            "message": "You can only delete your own application reviews"
        }), 403

    result = recipes.update_one(
        {
            "recipe_id": recipe_id,
            "reviews": {
                "$elemMatch": {
                    "review_id": review_id,
                    "user_id": user_id,
                    "source": "application"
                }
            }
        },
        {
            "$pull": {
                "reviews": {
                    "review_id": review_id,
                    "user_id": user_id,
                    "source": "application"
                }
            }
        }
    )

    if result.modified_count == 0:
        return jsonify({"message": "Recipe or review no longer exists"}), 404

    return jsonify({"message": "Review deleted successfully"}), 200


# Allow an administrator to remove a review from a recipe.
@app.route(
    "/admin/recipes/<int:recipe_id>/reviews/<string:review_id>",
    methods=["DELETE"]
)
@jwt_required
@admin_required
def admin_delete_review(recipe_id, review_id):
    recipe = recipes.find_one(
        {"recipe_id": recipe_id},
        {"_id": 0, "recipe_id": 1}
    )

    if recipe is None:
        return jsonify({"message": "Recipe not found"}), 404

    result = recipes.update_one(
        {"recipe_id": recipe_id},
        {"$pull": {"reviews": {"review_id": review_id}}}
    )

    if result.modified_count == 0:
        return jsonify({"message": "Review not found"}), 404

    return jsonify({"message": "Review removed by administrator"}), 200

# Give administrators recipe counts, average ratings and tag summaries.
@app.route("/admin/analytics", methods=["GET"])
@jwt_required
@admin_required
def get_analytics():
    total_recipes = 0
    total_reviews = 0
    total_rating = 0
    rated_reviews = 0
    recipe_ratings = []
    tag_counts = {}

    records = recipes.find(
        {},
        {"_id": 0, "recipe_id": 1, "name": 1, "reviews": 1, "tags": 1}
    )

    for recipe in records:
        total_recipes += 1
        recipe_rating_total = 0
        recipe_rating_count = 0

        for review in recipe.get("reviews", []):
            total_reviews += 1
            rating = review.get("rating")

            # Include only numeric ratings on the 1–5 scale.
            if type(rating) in (int, float) and 1 <= rating <= 5:
                total_rating += rating
                rated_reviews += 1
                recipe_rating_total += rating
                recipe_rating_count += 1

        recipe_average = None

        if recipe_rating_count > 0:
            recipe_average = round(
                recipe_rating_total / recipe_rating_count, 2
            )

        recipe_ratings.append({
            "recipe_id": recipe["recipe_id"],
            "name": recipe["name"],
            "rated_reviews": recipe_rating_count,
            "average_rating": recipe_average
        })

        # Count each tag once per recipe.
        for tag in set(recipe.get("tags", [])):
            tag_counts[tag] = tag_counts.get(tag, 0) + 1

    average_rating = None

    if rated_reviews > 0:
        average_rating = round(total_rating / rated_reviews, 2)

    tag_summary = []

    for tag, count in tag_counts.items():
        tag_summary.append({
            "tag": tag,
            "recipe_count": count
        })

    tag_summary.sort(key=lambda item: (-item["recipe_count"], item["tag"]))
    recipe_ratings.sort(key=lambda item: item["recipe_id"])

    return jsonify({
        "total_recipes": total_recipes,
        "total_reviews": total_reviews,
        "rated_reviews": rated_reviews,
        "average_rating": average_rating,
        "recipe_ratings": recipe_ratings,
        "tag_summary": tag_summary
    }), 200

# Start the Flask development server (port 5003 unless PORT is set).
# When deployed, gunicorn serves the app instead: gunicorn app:app
if __name__ == "__main__":
    app.run(debug=True, port=int(os.environ.get("PORT", 5003)))