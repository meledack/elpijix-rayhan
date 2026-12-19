from __future__ import annotations


def test_ml_insights_four_pillars(client, auth):
    response = client.get("/api/ml/insights", headers=auth["headers"])
    assert response.status_code == 200, response.text
    body = response.json()

    assert isinstance(body["model_version"], int)
    assert body["transaction_count"] > 0
    assert body["training_range"]["start"] and body["training_range"]["end"]

    metrics = body["metrics"]
    assert 0 <= metrics["expense"]["r2"] <= 1
    assert metrics["expense"]["mae"] >= 0
    assert metrics["expense"]["rmse"] >= 0
    assert isinstance(metrics["ensemble_weights"], dict) and metrics["ensemble_weights"]
    assert isinstance(metrics["expense_components"], dict)
    assert isinstance(metrics["income_components"], dict)

    assert len(body["feature_importance"]) >= 3
    for feature in body["feature_importance"]:
        assert "feature" in feature and "importance" in feature

    assert len(body["forecast"]) >= 7
    for point in body["forecast"][:3]:
        assert point["upper_bound"] >= point["lower_bound"]
        assert "predicted" in point and "date" in point

    persona = body["persona"]
    assert isinstance(persona["persona"], str)
    assert isinstance(persona["description"], str)
    assert 0 <= persona["cluster_count"] <= 8
    assert len(persona["points"]) >= 4
    assert isinstance(persona["signals"], dict)

    assert isinstance(body["anomaly_count"], int)
    assert isinstance(body["explanation"], str) and len(body["explanation"]) > 10


def test_ml_category_prediction(client, auth):
    response = client.post(
        "/api/ml/predict-category",
        headers=auth["headers"],
        json={"title": "Beli kopi susu dan croissant di kafe", "type": "expense"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["category"]
    assert 0 <= body["confidence"] <= 100 or 0 <= body["confidence"] <= 1
    assert 1 <= len(body["top_3_candidates"]) <= 3
    for candidate in body["top_3_candidates"]:
        assert candidate["category"]
        assert candidate["confidence"] >= 0

    income = client.post(
        "/api/ml/predict-category",
        headers=auth["headers"],
        json={"title": "Gaji bulanan proyek website", "type": "income"},
    )
    assert income.status_code == 200
    assert income.json()["category"]


def test_ml_simulation(client, auth):
    response = client.post(
        "/api/ml/simulate",
        headers=auth["headers"],
        json={
            "expense_reduction_pct": 20,
            "additional_monthly_income": 750_000,
            "simulation_months": 12,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["summary"]
    assert len(body["simulated"]["trajectory"]) == 12
    assert isinstance(body["goals"], list)
    assert isinstance(body["assumptions"], dict)
    simulated_points = body["simulated"]["trajectory"]
    baseline_points = body["baseline"]["trajectory"]
    assert simulated_points[-1]["balance"] >= baseline_points[-1]["balance"]

    invalid = client.post(
        "/api/ml/simulate",
        headers=auth["headers"],
        json={"expense_reduction_pct": 90},
    )
    assert invalid.status_code == 422


def test_ml_anomalies_rescan_and_dismiss(client, auth):
    listing = client.get("/api/ml/anomalies", headers=auth["headers"])
    assert listing.status_code == 200
    body = listing.json()
    assert isinstance(body["items"], list)
    assert isinstance(body["total"], int)
    assert body["total"] >= len(body["items"])

    rescanned = client.post("/api/ml/anomalies/rescan", headers=auth["headers"])
    assert rescanned.status_code == 200
    assert isinstance(rescanned.json()["updated"], int)

    if body["items"]:
        anomaly = body["items"][0]
        dismissed = client.post(
            f"/api/ml/anomalies/{anomaly['id']}/dismiss", headers=auth["headers"]
        )
        assert dismissed.status_code == 200, dismissed.text
        reviewed = client.get(
            "/api/ml/anomalies",
            headers=auth["headers"],
            params={"reviewed": True},
        ).json()
        assert any(item["id"] == anomaly["id"] for item in reviewed["items"])


def test_ml_retrain(client, auth):
    response = client.post("/api/ml/retrain", headers=auth["headers"])
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] in {"ok", "success", "retrained"}
    assert body["transactions_used"] > 0
    assert isinstance(body["metrics"], dict) and body["metrics"]
    assert isinstance(body["anomalies_rescanned"], int)
    assert body["duration_ms"] >= 0


def test_chat_sync_analytics(client, auth):
    response = client.post(
        "/api/ai/chat",
        headers=auth["headers"],
        json={"message": "Berapa total pengeluaran bulan ini?", "session_id": "pytest-sync"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert len(body["reply"]) > 10
    assert body["intent_type"]
    assert body["emotion_state"] in {"neutral", "happy", "thinking", "alert", "sarcastic"}
    assert isinstance(body["executed_actions"], list)
    assert isinstance(body["suggested_followups"], list)
    assert isinstance(body["message_id"], int)

    english = client.post(
        "/api/ai/chat",
        headers=auth["headers"],
        json={"message": "How much did I spend on food this month?", "session_id": "pytest-sync"},
    )
    assert english.status_code == 200
    assert len(english.json()["reply"]) > 10


def test_chat_crud_creates_transaction(client, auth):
    message = "Catat makan siang nasi padang 35rb"
    response = client.post(
        "/api/ai/chat",
        headers=auth["headers"],
        json={"message": message, "session_id": "pytest-crud"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["intent_type"] == "crud_create"
    assert body["executed_actions"], "expected a create_transaction action"
    action = body["executed_actions"][0]
    assert action["tool"] in {"create_transaction", "create_transactions_batch"}
    assert action["status"] in {"ok", "success"}

    transactions = client.get(
        "/api/transactions",
        headers=auth["headers"],
        params={"search": "nasi padang", "page_size": 10},
    ).json()
    assert transactions["total_count"] >= 1
    created = transactions["items"][0]
    assert created["source"] == "ai_chat"
    client.delete(f"/api/transactions/{created['id']}", headers=auth["headers"])


def test_chat_sse_event_order(client, auth):
    from conftest import parse_sse

    with client.stream(
        "POST",
        "/api/ai/chat/stream",
        headers=auth["headers"],
        json={"message": "Analisis pengeluaran terbesarku bulan ini", "session_id": "pytest-stream"},
    ) as response:
        assert response.status_code == 200
        raw = "".join(response.iter_text())

    events = parse_sse(raw)
    names = [event["event"] for event in events]
    assert names, "no SSE events received"
    assert names[0] == "status"
    assert "tool_result" in names
    assert "token" in names
    assert names[-1] == "done"
    assert names.count("done") == 1

    tokens = [event["data"]["text"] for event in events if event["event"] == "token"]
    assert "".join(tokens).strip()
    done = events[-1]["data"]
    assert len(done["reply"]) > 10
    assert done["emotion_state"]


def test_chat_history_suggestions_reset(client, auth):
    history = client.get(
        "/api/ai/chat/history",
        headers=auth["headers"],
        params={"session_id": "pytest-sync", "page": 1, "page_size": 50},
    )
    assert history.status_code == 200
    body = history.json()
    assert body["total"] >= 4
    roles = {message["role"] for message in body["messages"]}
    assert "user" in roles and "assistant" in roles

    suggestions = client.get("/api/ai/chat/suggestions", headers=auth["headers"])
    assert suggestions.status_code == 200
    assert len(suggestions.json()["suggestions"]) > 0

    reset = client.delete(
        "/api/ai/chat/history",
        headers=auth["headers"],
        params={"session_id": "pytest-sync"},
    )
    assert reset.status_code == 200
    assert reset.json()["deleted"] >= 4

    cleared = client.get(
        "/api/ai/chat/history",
        headers=auth["headers"],
        params={"session_id": "pytest-sync"},
    ).json()
    assert cleared["total"] == 0
