from __future__ import annotations

import uuid
from datetime import datetime, timezone


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["app"] == "E-LPG Rayhan AI"


def test_register_login_and_preferences(client, db_session):
    from app.models import User

    email = f"pytest-{uuid.uuid4().hex[:10]}@elpgrayhan.test"
    register = client.post(
        "/api/auth/register",
        json={"name": "Pytest User", "email": email, "password": "secret123"},
    )
    assert register.status_code == 201, register.text
    payload = register.json()
    assert payload["user"]["email"] == email
    assert payload["user"]["is_demo"] is False
    assert len(payload["access_token"]) > 20

    duplicate = client.post(
        "/api/auth/register",
        json={"name": "Pytest User", "email": email, "password": "secret123"},
    )
    assert duplicate.status_code == 409

    wrong = client.post("/api/auth/login", json={"email": email, "password": "nope"})
    assert wrong.status_code == 401

    login = client.post("/api/auth/login", json={"email": email, "password": "secret123"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["name"] == "Pytest User"

    updated = client.patch(
        "/api/auth/preferences",
        headers=headers,
        json={
            "name": "Pytest Renamed",
            "monthly_income_target": 12_500_000,
            "monthly_expense_limit": 7_500_000,
            "preferred_nav_style": "neon_wave",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["name"] == "Pytest Renamed"
    assert body["monthly_income_target"] == 12_500_000
    assert body["monthly_expense_limit"] == 7_500_000
    assert body["preferred_nav_style"] == "neon_wave"

    invalid = client.patch(
        "/api/auth/preferences",
        headers=headers,
        json={"preferred_nav_style": "does_not_exist"},
    )
    assert invalid.status_code == 422

    db_session.query(User).filter(User.email == email).delete()
    db_session.commit()


def test_unauthorized_rejected(client):
    assert client.get("/api/dashboard").status_code == 401
    assert client.get("/api/transactions").status_code == 401
    assert client.post("/api/ai/chat", json={"message": "hi"}).status_code == 401


def test_transaction_crud_filters_and_csv(client, auth):
    now = datetime.now(timezone.utc).isoformat()
    created = client.post(
        "/api/transactions",
        headers=auth["headers"],
        json={
            "title": "Pytest kopi susu",
            "amount": 27_500,
            "type": "expense",
            "category": "Makanan & Minuman",
            "payment_method": "QRIS",
            "notes": "pytest fixture",
            "transaction_date": now,
        },
    )
    assert created.status_code == 201, created.text
    transaction = created.json()
    transaction_id = transaction["id"]
    assert transaction["title"] == "Pytest kopi susu"
    assert transaction["amount"] == 27_500
    assert transaction["source"] == "manual"

    fetched = client.get(f"/api/transactions/{transaction_id}", headers=auth["headers"])
    assert fetched.status_code == 200
    assert fetched.json()["id"] == transaction_id

    updated = client.patch(
        f"/api/transactions/{transaction_id}",
        headers=auth["headers"],
        json={"amount": 31_000, "notes": "updated by pytest"},
    )
    assert updated.status_code == 200
    assert updated.json()["amount"] == 31_000
    assert updated.json()["notes"] == "updated by pytest"

    listed = client.get(
        "/api/transactions",
        headers=auth["headers"],
        params={"search": "Pytest kopi", "type": "expense", "page": 1, "page_size": 10},
    )
    assert listed.status_code == 200
    body = listed.json()
    assert body["total_count"] >= 1
    assert any(item["id"] == transaction_id for item in body["items"])
    assert body["page"] == 1

    invalid_filter = client.get(
        "/api/transactions", headers=auth["headers"], params={"type": "transfer"}
    )
    assert invalid_filter.status_code == 422

    csv_response = client.get(
        "/api/transactions/export", headers=auth["headers"], params={"type": "expense"}
    )
    assert csv_response.status_code == 200
    assert "text/csv" in csv_response.headers["content-type"]
    assert len(csv_response.text.splitlines()) > 1

    deleted = client.delete(
        f"/api/transactions/{transaction_id}", headers=auth["headers"]
    )
    assert deleted.status_code == 200
    assert client.get(
        f"/api/transactions/{transaction_id}", headers=auth["headers"]
    ).status_code == 404


def test_transaction_bulk_delete(client, auth):
    ids = []
    for index in range(3):
        response = client.post(
            "/api/transactions",
            headers=auth["headers"],
            json={
                "title": f"Pytest bulk {index}",
                "amount": 5_000 + index,
                "type": "expense",
                "category": "Lainnya",
            },
        )
        assert response.status_code == 201
        ids.append(response.json()["id"])

    bulk = client.post(
        "/api/transactions/bulk-delete",
        headers=auth["headers"],
        json={"ids": ids},
    )
    assert bulk.status_code == 200, bulk.text
    assert bulk.json()["deleted"] == 3

    for transaction_id in ids:
        assert client.get(
            f"/api/transactions/{transaction_id}", headers=auth["headers"]
        ).status_code == 404

    empty = client.post(
        "/api/transactions/bulk-delete", headers=auth["headers"], json={"ids": []}
    )
    assert empty.status_code == 422


def test_create_transaction_validation(client, auth):
    response = client.post(
        "/api/transactions",
        headers=auth["headers"],
        json={"title": "", "amount": -1, "type": "expense"},
    )
    assert response.status_code == 422
