from __future__ import annotations

from sqlalchemy import select

from app.models import AuditLog, Payment, SavingsGoal, Transaction

# ---------------------------------------------------------------------------
# Payments (Midtrans / Xendit simulation)
# ---------------------------------------------------------------------------


def test_payment_methods_and_summary(client, auth):
    methods = client.get("/api/payments/methods", headers=auth["headers"])
    assert methods.status_code == 200, methods.text
    body = methods.json()
    gateways = {item["gateway"] for item in body["items"]}
    assert gateways == {"midtrans", "xendit"}
    for item in body["items"]:
        assert item["mode"] in {"sandbox", "production", "simulation"}
        assert isinstance(item["configured"], bool)
    # Test environment has no gateway keys, so simulation mode must be on.
    assert body["demo_mode"] is True

    summary = client.get("/api/payments/summary", headers=auth["headers"])
    assert summary.status_code == 200, summary.text
    summary_body = summary.json()
    assert isinstance(summary_body["total_paid"], (int, float))
    assert isinstance(summary_body["total_pending"], (int, float))
    assert isinstance(summary_body["count"], int)
    assert isinstance(summary_body["monthly"], list)


def test_payment_simulation_credits_goal_and_ledger(client, auth, db_session):
    goal = client.post(
        "/api/goals",
        headers=auth["headers"],
        json={
            "title": "Pytest Target Pembayaran",
            "target_amount": 5_000_000,
            "current_amount": 250_000,
        },
    )
    assert goal.status_code == 201, goal.text
    goal_body = goal.json()
    goal_id = goal_body["id"]

    checkout = client.post(
        "/api/payments/checkout",
        headers=auth["headers"],
        json={
            "gateway": "midtrans",
            "amount": 750_000,
            "goal_id": goal_id,
            "description": "Pytest top up Midtrans",
        },
    )
    assert checkout.status_code == 201, checkout.text
    checkout_body = checkout.json()
    payment = checkout_body["payment"]
    payment_id = payment["id"]
    assert payment["status"] == "pending"
    assert payment["is_simulated"] is True
    assert checkout_body["simulated"] is True
    assert payment["reference"].startswith("ELPG-MIDTRANS-")
    assert "Simulasikan" in checkout_body["instructions"]

    pending_summary = client.get("/api/payments/summary", headers=auth["headers"]).json()
    assert pending_summary["total_pending"] >= 750_000

    listed = client.get("/api/payments", headers=auth["headers"])
    assert listed.status_code == 200
    assert any(row["id"] == payment_id for row in listed.json())

    paid = client.post(f"/api/payments/{payment_id}/simulate", headers=auth["headers"])
    assert paid.status_code == 200, paid.text
    paid_body = paid.json()
    assert paid_body["status"] == "paid"
    assert paid_body["paid_at"] is not None

    refreshed_goal = client.get("/api/goals", headers=auth["headers"]).json()
    target_goal = next(item for item in refreshed_goal if item["id"] == goal_id)
    assert target_goal["current_amount"] == 1_000_000

    ledger = client.get(
        "/api/transactions",
        headers=auth["headers"],
        params={"source": "payment", "search": "Pytest Target Pembayaran", "page_size": 50},
    )
    assert ledger.status_code == 200, ledger.text
    matches = [row for row in ledger.json()["items"] if row["amount"] == 750_000]
    assert matches, "simulated payment must create an income transaction"
    assert matches[0]["type"] == "income"
    assert matches[0]["source"] == "payment"
    assert matches[0]["payment_method"] == "Midtrans"

    # Simulating a paid payment again must not double-credit.
    replay = client.post(f"/api/payments/{payment_id}/simulate", headers=auth["headers"])
    assert replay.status_code == 200
    assert replay.json()["status"] == "paid"
    refreshed_goal = client.get("/api/goals", headers=auth["headers"]).json()
    target_goal = next(item for item in refreshed_goal if item["id"] == goal_id)
    assert target_goal["current_amount"] == 1_000_000

    db_session.expire_all()
    audit_actions = {
        row.action
        for row in db_session.scalars(
            select(AuditLog).where(AuditLog.entity_id == payment_id)
        ).all()
    }
    assert "PAYMENT_CREATED" in audit_actions
    assert "PAYMENT_PAID" in audit_actions
    stored = db_session.scalar(select(Payment).where(Payment.id == payment_id))
    assert stored is not None and stored.status == "paid"

    credited_tx = db_session.scalars(
        select(Transaction).where(Transaction.source == "payment")
    ).all()
    assert any(tx.amount == 750_000 and tx.user_id == auth["user"]["id"] for tx in credited_tx)


def test_payment_validation_cancel_and_xendit(client, auth, db_session):
    too_small = client.post(
        "/api/payments/checkout",
        headers=auth["headers"],
        json={"gateway": "midtrans", "amount": 5_000},
    )
    assert too_small.status_code == 422

    unknown_goal = client.post(
        "/api/payments/checkout",
        headers=auth["headers"],
        json={"gateway": "xendit", "amount": 50_000, "goal_id": 9_999_999},
    )
    assert unknown_goal.status_code == 404

    checkout = client.post(
        "/api/payments/checkout",
        headers=auth["headers"],
        json={"gateway": "xendit", "amount": 125_000, "description": "Pytest Xendit"},
    )
    assert checkout.status_code == 201, checkout.text
    payment = checkout.json()["payment"]
    assert payment["reference"].startswith("ELPG-XENDIT-")
    assert payment["is_simulated"] is True

    cancelled = client.post(f"/api/payments/{payment['id']}/cancel", headers=auth["headers"])
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "expired"

    simulated_after_cancel = client.post(
        f"/api/payments/{payment['id']}/simulate", headers=auth["headers"]
    )
    assert simulated_after_cancel.status_code == 409

    # A live-gateway payment can never be simulated even if the id is valid.
    db_session.expire_all()
    live = Payment(
        user_id=auth["user"]["id"],
        gateway="midtrans",
        reference="ELPG-MIDTRANS-PYTESTLIVE",
        amount=200_000,
        fee=0,
        status="pending",
        description="Pytest live gateway",
        is_simulated=False,
    )
    db_session.add(live)
    db_session.commit()
    live_id = live.id
    blocked = client.post(f"/api/payments/{live_id}/simulate", headers=auth["headers"])
    assert blocked.status_code == 400
    db_session.delete(live)
    db_session.commit()


def test_payment_summary_tracks_paid_goal(client, auth):
    summary = client.get("/api/payments/summary", headers=auth["headers"])
    assert summary.status_code == 200
    body = summary.json()
    assert body["total_paid"] >= 750_000
    assert body["count"] >= 2
    assert all({"month", "label", "amount"} <= set(row.keys()) for row in body["monthly"])


# ---------------------------------------------------------------------------
# Notes (Tiptap rich text)
# ---------------------------------------------------------------------------


def test_note_lifecycle_and_pinning(client, auth):
    created = client.post(
        "/api/notes",
        headers=auth["headers"],
        json={
            "title": "Pytest Catatan Pangkalan",
            "content_html": "<h2>Restock</h2><p>Kirim <strong>40</strong> tabung 3 kg.</p>",
            "content_json": {
                "type": "doc",
                "content": [{"type": "paragraph", "content": [{"type": "text", "text": "Isi"}]}],
            },
            "tags": "pytest, pangkalan",
            "is_pinned": False,
        },
    )
    assert created.status_code == 201, created.text
    note = created.json()
    note_id = note["id"]
    assert note["title"] == "Pytest Catatan Pangkalan"
    assert note["is_pinned"] is False
    assert note["content_json"]["type"] == "doc"
    assert "<strong>40</strong>" in note["content_html"]

    updated = client.patch(
        f"/api/notes/{note_id}",
        headers=auth["headers"],
        json={
            "title": "Pytest Catatan Pangkalan v2",
            "is_pinned": True,
            "tags": "pytest, restock",
        },
    )
    assert updated.status_code == 200, updated.text
    updated_body = updated.json()
    assert updated_body["title"] == "Pytest Catatan Pangkalan v2"
    assert updated_body["is_pinned"] is True
    assert updated_body["tags"] == "pytest, restock"

    listed = client.get("/api/notes", headers=auth["headers"])
    assert listed.status_code == 200
    notes = listed.json()
    match = next(item for item in notes if item["id"] == note_id)
    assert match["is_pinned"] is True
    # Pinned notes are sorted before every regular note.
    pinned_flags = [item["is_pinned"] for item in notes]
    assert pinned_flags == sorted(pinned_flags, reverse=True)

    deleted = client.delete(f"/api/notes/{note_id}", headers=auth["headers"])
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] == 1

    missing = client.patch(
        f"/api/notes/{note_id}",
        headers=auth["headers"],
        json={"title": "Tidak ada"},
    )
    assert missing.status_code == 404


def test_note_validation(client, auth):
    empty_title = client.post(
        "/api/notes",
        headers=auth["headers"],
        json={"title": "", "content_html": "<p>x</p>"},
    )
    assert empty_title.status_code == 422

    created = client.post(
        "/api/notes",
        headers=auth["headers"],
        json={"title": "Pytest Hapus", "content_html": "<p>hapus saya</p>"},
    )
    assert created.status_code == 201
    note_id = created.json()["id"]
    assert created.json()["content_json"] is None
    client.delete(f"/api/notes/{note_id}", headers=auth["headers"])
    assert client.delete(f"/api/notes/{note_id}", headers=auth["headers"]).status_code == 404


# ---------------------------------------------------------------------------
# Pangkalan network map
# ---------------------------------------------------------------------------


def test_pangkalan_overview_matches_depot_config(client, auth):
    response = client.get("/api/pangkalan/overview", headers=auth["headers"])
    assert response.status_code == 200, response.text
    body = response.json()

    depot = body["depot"]
    assert "E-LPG Rayhan" in depot["name"]
    assert depot["latitude"] == -2.9967129
    assert depot["longitude"] == 104.7389599
    assert "Rambutan" in depot["address"]
    assert "07.00 - 21.00" in depot["operational_hours"]

    resellers = body["resellers"]
    assert len(resellers) >= 7
    ids = {item["id"] for item in resellers}
    for item in resellers:
        assert item["status"] in {"active", "low_stock", "maintenance"}
        assert item["latitude"] < 0
        assert item["longitude"] > 100

    totals = body["totals"]
    assert totals["resellers"] == len(resellers)
    assert totals["active"] == sum(1 for item in resellers if item["status"] == "active")
    assert totals["low_stock"] == sum(1 for item in resellers if item["status"] == "low_stock")
    assert totals["monthly_orders"] == sum(item["monthly_orders"] for item in resellers)
    assert totals["coverage_km"] == max(item["distance_km"] for item in resellers)
    assert totals["stock_value_estimate"] > 0

    stock = body["stock"]
    assert stock["3kg"] == sum(item["stock_3kg"] for item in resellers)
    assert stock["12kg"] == sum(item["stock_12kg"] for item in resellers)
    assert stock["depot_3kg"] == depot["capacity_3kg"]
    assert stock["depot_12kg"] == depot["capacity_12kg"]

    routes = body["routes"]
    assert len(routes) >= 4
    for route in routes:
        assert route["reseller_ids"]
        assert set(route["reseller_ids"]) <= ids
        assert route["departure"] < route["estimated_return"]


def test_pangkalan_requires_auth(client):
    assert client.get("/api/pangkalan/overview").status_code == 401
