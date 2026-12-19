from __future__ import annotations

from datetime import datetime, timedelta, timezone


def test_dashboard_payload(client, auth):
    response = client.get("/api/dashboard", headers=auth["headers"], params={"days": 30})
    assert response.status_code == 200, response.text
    body = response.json()
    assert isinstance(body["kpis"]["total_balance"], (int, float))
    assert isinstance(body["kpis"]["income"], (int, float))
    assert isinstance(body["kpis"]["expense"], (int, float))
    assert len(body["monthly_cashflow"]) >= 1
    assert isinstance(body["categories"], list) and body["categories"]
    assert isinstance(body["week"]["days"], list) and len(body["week"]["days"]) == 7
    assert isinstance(body["budgets"], list)
    assert isinstance(body["savings_goals"], list)
    assert isinstance(body["recurring"], dict)
    assert "processed" in body["recurring"]
    assert isinstance(body["anomalies"], list)
    assert isinstance(body["persona"]["persona"], str)
    assert isinstance(body["persona"]["recommendations"], list)


def test_budget_lifecycle(client, auth):
    budgets = client.get("/api/budgets", headers=auth["headers"])
    assert budgets.status_code == 200
    existing = budgets.json()
    assert isinstance(existing, list) and existing
    sample = existing[0]
    for field in (
        "id",
        "category",
        "monthly_limit",
        "spent_amount",
        "remaining_amount",
        "usage_percentage",
        "status_level",
    ):
        assert field in sample
    assert sample["status_level"] in {"safe", "warning", "exceeded"}

    category = "Pytest Anggaran"
    created = client.post(
        "/api/budgets",
        headers=auth["headers"],
        json={"category": category, "monthly_limit": 1_000_000, "alert_threshold_pct": 70},
    )
    assert created.status_code == 201, created.text
    budget = created.json()
    budget_id = budget["id"]
    assert budget["monthly_limit"] == 1_000_000

    duplicate = client.post(
        "/api/budgets",
        headers=auth["headers"],
        json={"category": category, "monthly_limit": 2_000_000},
    )
    assert duplicate.status_code == 409

    updated = client.patch(
        f"/api/budgets/{budget_id}",
        headers=auth["headers"],
        json={"monthly_limit": 1_250_000, "alert_threshold_pct": 85},
    )
    assert updated.status_code == 200
    assert updated.json()["monthly_limit"] == 1_250_000
    assert updated.json()["alert_threshold_pct"] == 85

    deleted = client.delete(f"/api/budgets/{budget_id}", headers=auth["headers"])
    assert deleted.status_code == 200
    assert client.delete(f"/api/budgets/{budget_id}", headers=auth["headers"]).status_code == 404


def test_goal_lifecycle_accepts_iso_datetime_deadline(client, auth):
    created = client.post(
        "/api/goals",
        headers=auth["headers"],
        json={
            "title": "Pytest Target Liburan",
            "target_amount": 8_000_000,
            "current_amount": 1_000_000,
            "deadline": "2030-01-31T15:30:00Z",
            "accent_color": "#00F5D4",
            "icon": "target",
        },
    )
    assert created.status_code == 201, created.text
    goal = created.json()
    goal_id = goal["id"]
    assert goal["deadline"] == "2030-01-31"
    assert goal["progress_percentage"] > 0

    deposited = client.post(
        f"/api/goals/{goal_id}/mutate",
        headers=auth["headers"],
        json={"action": "deposit", "amount": 500_000, "note": "pytest deposit"},
    )
    assert deposited.status_code == 200, deposited.text
    assert deposited.json()["current_amount"] == 1_500_000

    withdrawn = client.post(
        f"/api/goals/{goal_id}/mutate",
        headers=auth["headers"],
        json={"action": "withdraw", "amount": 250_000, "note": "pytest withdraw"},
    )
    assert withdrawn.status_code == 200
    assert withdrawn.json()["current_amount"] == 1_250_000

    patched = client.patch(
        f"/api/goals/{goal_id}",
        headers=auth["headers"],
        json={"target_amount": 9_000_000, "deadline": "2030-06-30"},
    )
    assert patched.status_code == 200
    assert patched.json()["target_amount"] == 9_000_000
    assert patched.json()["deadline"] == "2030-06-30"

    assert client.delete(f"/api/goals/{goal_id}", headers=auth["headers"]).status_code == 200


def test_recurring_lifecycle_and_processing(client, auth):
    created = client.post(
        "/api/recurring",
        headers=auth["headers"],
        json={
            "title": "Pytest Langganan",
            "amount": 55_000,
            "type": "expense",
            "category": "Hiburan",
            "payment_method": "GoPay",
            "frequency": "monthly",
            "next_run_date": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
            "is_active": True,
        },
    )
    assert created.status_code == 201, created.text
    rule = created.json()
    rule_id = rule["id"]

    toggled = client.patch(
        f"/api/recurring/{rule_id}", headers=auth["headers"], json={"is_active": False}
    )
    assert toggled.status_code == 200
    assert toggled.json()["is_active"] is False

    due = client.post(
        "/api/recurring",
        headers=auth["headers"],
        json={
            "title": "Pytest Tagihan Jatuh Tempo",
            "amount": 99_000,
            "type": "expense",
            "category": "Tagihan & Utilitas",
            "frequency": "monthly",
            "next_run_date": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
            "is_active": True,
        },
    )
    assert due.status_code == 201
    due_id = due.json()["id"]
    previous_next = due.json()["next_run_date"]

    processed = client.post("/api/recurring/process", headers=auth["headers"])
    assert processed.status_code == 200, processed.text
    result = processed.json()
    assert result["processed"] >= 1
    assert isinstance(result["created_transaction_ids"], list)

    refreshed = client.get("/api/recurring", headers=auth["headers"]).json()
    refreshed_rule = next((item for item in refreshed if item["id"] == due_id), None)
    assert refreshed_rule is not None
    assert refreshed_rule["next_run_date"] > previous_next

    transactions = client.get(
        "/api/transactions",
        headers=auth["headers"],
        params={"search": "Pytest Tagihan Jatuh Tempo", "page_size": 10},
    ).json()
    assert transactions["total_count"] >= 1

    assert client.delete(f"/api/recurring/{rule_id}", headers=auth["headers"]).status_code == 200
    assert client.delete(f"/api/recurring/{due_id}", headers=auth["headers"]).status_code == 200


def test_reports_monthly_trends_heatmap_statement_audit(client, auth):
    now = datetime.now(timezone.utc)
    monthly = client.get(
        "/api/reports/monthly",
        headers=auth["headers"],
        params={"year": now.year, "month": now.month},
    )
    assert monthly.status_code == 200, monthly.text
    report = monthly.json()
    assert report["period"]["year"] == now.year
    assert report["period"]["month"] == now.month
    assert isinstance(report["period"]["label"], str)
    assert report["period"]["days_in_month"] >= 28
    for field in ("income", "expense", "net", "transaction_count", "savings_rate_pct"):
        assert field in report["summary"]
    assert len(report["daily"]) == report["period"]["days_in_month"]
    assert isinstance(report["categories"], list)
    assert isinstance(report["budgets"], list)
    assert isinstance(report["top_expenses"], list)

    trends = client.get(
        "/api/reports/trends", headers=auth["headers"], params={"months": 6}
    )
    assert trends.status_code == 200
    trend_body = trends.json()
    assert len(trend_body["labels"]) == 6
    assert len(trend_body["totals"]) == 6
    assert all("income" in total and "expense" in total for total in trend_body["totals"])
    assert isinstance(trend_body["categories"], list)
    if trend_body["categories"]:
        series = trend_body["categories"][0]["series"]
        assert len(series) == 6

    heatmap = client.get(
        "/api/reports/heatmap", headers=auth["headers"], params={"days": 120}
    )
    assert heatmap.status_code == 200
    heat = heatmap.json()
    assert heat["days"] == 120
    assert len(heat["cells"]) == 120
    assert all(0 <= cell["level"] <= 4 for cell in heat["cells"][:10])
    assert isinstance(heat["peak"], (int, float))

    statement = client.get("/api/reports/statement", headers=auth["headers"])
    assert statement.status_code == 200
    assert statement.json()["app"] == "E-LPG Rayhan AI"
    assert isinstance(statement.json()["transactions"], list)

    audit = client.get(
        "/api/reports/audit",
        headers=auth["headers"],
        params={"page": 1, "page_size": 12},
    )
    assert audit.status_code == 200
    audit_body = audit.json()
    assert audit_body["total"] > 0
    assert len(audit_body["items"]) <= 12
    assert isinstance(audit_body["action_counts"], list)

    filtered = client.get(
        "/api/reports/audit",
        headers=auth["headers"],
        params={"action": "CREATE_TRANSACTION", "page_size": 50},
    )
    assert filtered.status_code == 200
    for item in filtered.json()["items"]:
        assert item["action"] == "CREATE_TRANSACTION"

    bad_month = client.get(
        "/api/reports/monthly",
        headers=auth["headers"],
        params={"year": now.year, "month": 13},
    )
    assert bad_month.status_code == 422
