"""Rate-limit keys: each visitor IP gets its own count.

Uses POST /auth/register with an invalid username: the request is rejected
(400) before MongoDB is touched, but still counts towards the 3-per-minute
limit, so these tests need no database.
"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import app, client_ip, limiter  # noqa: E402

BAD_REGISTER = {"username": "ab", "password": "x"}


@pytest.fixture
def client():
    limiter.reset()
    yield app.test_client()
    limiter.reset()


def register(client, **headers):
    return client.post("/auth/register", json=BAD_REGISTER, headers=headers).status_code


def test_fourth_attempt_from_one_ip_is_limited(client):
    codes = [register(client, **{"True-Client-IP": "203.0.113.1"}) for _ in range(4)]
    assert codes == [400, 400, 400, 429]


def test_different_true_client_ips_have_separate_counts(client):
    for _ in range(3):
        register(client, **{"True-Client-IP": "203.0.113.1"})
    assert register(client, **{"True-Client-IP": "203.0.113.1"}) == 429
    assert register(client, **{"True-Client-IP": "203.0.113.2"}) == 400


def test_429_body_is_json_message(client):
    for _ in range(3):
        register(client, **{"True-Client-IP": "203.0.113.9"})
    response = client.post(
        "/auth/register", json=BAD_REGISTER, headers={"True-Client-IP": "203.0.113.9"}
    )
    assert response.status_code == 429
    assert response.get_json() == {"message": "Too many attempts. Try again in a minute."}


def test_client_ip_header_order():
    with app.test_request_context(
        headers={"True-Client-IP": " 1.1.1.1 ", "CF-Connecting-IP": "2.2.2.2"}
    ):
        assert client_ip() == "1.1.1.1"
    with app.test_request_context(headers={"CF-Connecting-IP": "2.2.2.2"}):
        assert client_ip() == "2.2.2.2"
    # X-Forwarded-For is ignored: a client can set it to anything.
    with app.test_request_context(
        headers={"X-Forwarded-For": "6.6.6.6"}, environ_base={"REMOTE_ADDR": "10.0.0.5"}
    ):
        assert client_ip() == "10.0.0.5"
