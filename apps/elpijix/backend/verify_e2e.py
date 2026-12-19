"""ELPIJI-X end-to-end verification across the live FastAPI server.

Run from the backend directory while the API is listening:

    python verify_e2e.py
    python verify_e2e.py --base-url http://127.0.0.1:8010

Checks all three demo roles, dashboard telemetry, transaction CRUD + bulk
delete, UTF-8 CSV export, stock restock, citizen order completion, ML
forecast/auto-category/anomaly/what-if endpoints, and LISA streaming chat.
The script only uses temporary records and restores stock deltas.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import httpx

DEMO_ACCOUNTS = {
    "warga": ("warga@elpijix.id", "demo1234"),
    "petugas": ("petugas@elpijix.id", "demo1234"),
    "admin": ("admin@elpijix.id", "demo1234"),
}

PASS = 0
FAIL = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global PASS, FAIL
    if condition:
        PASS += 1
        print(f"  [OK]   {label}")
    else:
        FAIL += 1
        print(f"  [FAIL] {label}{(' -> ' + detail) if detail else ''}")


def section(title: str) -> None:
    print(f"\n== {title} ==")


def api_detail(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except ValueError:
        return response.text[:300]
    if isinstance(payload, dict) and "detail" in payload:
        detail = payload["detail"]
        return detail if isinstance(detail, str) else json.dumps(detail, ensure_ascii=False)[:300]
    return json.dumps(payload, ensure_ascii=False)[:300]


def request(client: httpx.Client, method: str, path: str, *, token: str, expected: int = 200, **kwargs: Any) -> httpx.Response:
    headers = kwargs.pop("headers", {})
    headers["Authorization"] = f"Bearer {token}"
    response = client.request(method, path, headers=headers, **kwargs)
    if response.status_code != expected:
        raise RuntimeError(f"{method} {path} -> {response.status_code}: {api_detail(response)}")
    return response


def login(client: httpx.Client, role: str) -> tuple[str, dict[str, Any]]:
    email, password = DEMO_ACCOUNTS[role]
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    if response.status_code != 200:
        raise RuntimeError(f"Login {role} gagal ({response.status_code}): {api_detail(response)}")
    payload = response.json()
    return payload["access_token"], payload["user"]


def parse_sse(raw: str) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for block in raw.replace("\r\n", "\n").strip().split("\n\n"):
        if not block.strip():
            continue
        name = "message"
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith("event:"):
                name = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        payload: Any = {}
        if data_lines:
            try:
                payload = json.loads("\n".join(data_lines))
            except ValueError:
                payload = {"text": "\n".join(data_lines)}
        events.append({"event": name, "data": payload})
    return events


def verify_dashboards(client: httpx.Client, tokens: dict[str, str]) -> None:
    section("Dashboard role-aware telemetry")
    for role in ("warga", "petugas", "admin"):
        response = request(client, "GET", "/api/dashboard", token=tokens[role])
        data = response.json()
        check(f"{role}: role payload cocok", data.get("role") == role, str(data.get("role")))
        check(f"{role}: 4 kartu KPI", len(data.get("kpis", [])) == 4, str(len(data.get("kpis", []))))
        check(f"{role}: 7 hari track rail", len(data.get("weekly", [])) == 7, str(len(data.get("weekly", []))))
        check(f"{role}: 3 varian stok", len(data.get("stock_summary", [])) == 3, str(len(data.get("stock_summary", []))))
        check(f"{role}: EKG 24 titik", len((data.get("vitals") or {}).get("waveform", [])) >= 24, str(len((data.get("vitals") or {}).get("waveform", []))))
    admin = request(client, "GET", "/api/dashboard", token=tokens["admin"]).json()
    labels = [item.get("label", "") for item in admin.get("kpis", [])]
    check("admin: label KPI final", labels[:4] == [
        "Total Pemasukan Penjualan",
        "Total Pengeluaran Operasional",
        "Stok Tabung Tersedia",
        "Peringatan Kritis & Anomali",
    ], str(labels))
    warga = request(client, "GET", "/api/dashboard", token=tokens["warga"]).json()
    check("warga: kuota subsidi terisi", (warga.get("quota") or {}).get("total", 0) > 0, str(warga.get("quota")))


def verify_transactions(client: httpx.Client, admin: str) -> None:
    section("Transaction CRUD, filters, bulk delete, CSV")
    stamp = datetime.now().strftime("%H%M%S")
    created: list[int] = []
    try:
        first = request(
            client, "POST", "/api/transactions", token=admin, expected=201,
            json={
                "title": f"Verifikasi E2E penjualan {stamp}",
                "amount": 20_000,
                "type": "income",
                "category": "Penjualan LPG 3 kg (Melon)",
                "cylinder_variant": "LPG 3 kg (Melon)",
                "cylinder_qty": 1,
                "payment_method": "QRIS",
                "counterparty_name": "Pangkalan Verifikasi",
                "notes": "Dibuat oleh verify_e2e.py",
            },
        ).json()
        created.append(first["id"])
        check("create transaksi pemasukan", first.get("amount") == 20_000 and first.get("type") == "income")

        updated = request(
            client, "PATCH", f"/api/transactions/{first['id']}", token=admin,
            json={"title": f"Verifikasi E2E diubah {stamp}", "amount": 21_000},
        ).json()
        check("update judul & nominal", updated.get("amount") == 21_000 and "diubah" in updated.get("title", ""))

        filtered = request(
            client, "GET", "/api/transactions", token=admin,
            params={"search": f"Verifikasi E2E diubah {stamp}", "page_size": 10},
        ).json()
        check("filter pencarian menemukan hasil", filtered.get("total", 0) >= 1, str(filtered.get("total")))

        csv_response = request(client, "GET", "/api/transactions/export.csv", token=admin)
        check("CSV UTF-8 dengan BOM", csv_response.content.startswith(b"\xef\xbb\xbf"))
        check("CSV header Indonesia", "Tanggal" in csv_response.text[:200] and "Nominal IDR" in csv_response.text[:400], csv_response.text[:120])
        check("CSV attachment", "attachment" in csv_response.headers.get("content-disposition", ""))

        second = request(
            client, "POST", "/api/transactions", token=admin, expected=201,
            json={
                "title": f"Verifikasi E2E hapus {stamp}",
                "amount": 5_000,
                "type": "expense",
                "category": "Retribusi & Keamanan Pangkalan",
                "cylinder_variant": "Non-Tabung / Operasional",
                "cylinder_qty": 0,
                "payment_method": "Tunai / Cash",
            },
        ).json()
        created.append(second["id"])
        bulk = request(client, "POST", "/api/transactions/bulk-delete", token=admin, json={"ids": [second["id"]]}).json()
        check("bulk delete terpilih", bulk.get("deleted") == 1, str(bulk))
        created.remove(second["id"])

        deleted = request(client, "DELETE", f"/api/transactions/{first['id']}", token=admin, expected=204)
        check("hapus transaksi tunggal", deleted.status_code == 204)
        created.remove(first["id"])
    finally:
        for transaction_id in created:
            try:
                request(client, "DELETE", f"/api/transactions/{transaction_id}", token=admin, expected=204)
            except RuntimeError:
                pass


def verify_stock_and_orders(client: httpx.Client, tokens: dict[str, str]) -> None:
    section("Stock restock & citizen order completion")
    stocks = request(client, "GET", "/api/stocks", token=tokens["admin"]).json()
    check("daftar stok beberapa pangkalan", isinstance(stocks, list) and len(stocks) >= 3, str(len(stocks)))
    if not stocks:
        return
    target = stocks[0]
    before_full = int(target["full_cylinders"])
    before_empty = int(target["empty_cylinders"])
    restocked = request(
        client, "POST", "/api/stocks/restock", token=tokens["admin"],
        json={"stock_id": target["id"], "full_delta": 10, "empty_delta": 0},
    ).json()
    check("restock LO +10", int(restocked["full_cylinders"]) == before_full + 10, str(restocked["full_cylinders"]))
    restored = request(
        client, "POST", "/api/stocks/restock", token=tokens["admin"],
        json={"stock_id": target["id"], "full_delta": -10, "empty_delta": 0},
    ).json()
    check("stok dipulihkan setelah uji", int(restored["full_cylinders"]) == before_full and int(restored["empty_cylinders"]) == before_empty)

    order = request(
        client, "POST", "/api/orders", token=tokens["warga"], expected=201,
        json={
            "cylinder_variant": "Bright Gas 5.5 kg",
            "quantity": 1,
            "delivery_address": "Jl. Verifikasi E2E No. 10, Palembang",
            "payment_method": "QRIS",
            "notes": "Pesanan uji verify_e2e.py",
        },
    ).json()
    check("warga membuat pesanan", order.get("status") == "Menunggu", str(order.get("status")))
    final_status = order.get("status")
    for _ in range(3):
        advanced = request(client, "POST", f"/api/orders/{order['id']}/advance", token=tokens["admin"]).json()
        final_status = advanced.get("status")
    check("pesanan selesai 4 tahap", final_status == "Selesai", str(final_status))
    order_detail = request(client, "GET", f"/api/orders/{order['id']}", token=tokens["warga"]).json()
    check("warga melihat pesanan selesai", order_detail.get("status") == "Selesai", str(order_detail.get("status")))


def verify_ml(client: httpx.Client, tokens: dict[str, str]) -> None:
    section("ML forecast, category, anomaly, what-if")
    insights = request(client, "GET", "/api/ml/insights", token=tokens["petugas"]).json()
    expense_metrics = insights.get("expense_metrics") or {}
    accuracy = float(expense_metrics.get("r2") or 0) * 100
    mae = float(expense_metrics.get("mae") or 0)
    check("akurasi model non-nol", accuracy > 0, f"{accuracy:.2f}%")
    check("MAE non-nol", mae > 0, f"{mae:.2f}")
    forecast = request(client, "GET", "/api/ml/forecast", token=tokens["petugas"], params={"horizon": 14}).json()
    expense_points = (forecast.get("expense") or {}).get("points") or []
    check("forecast 14 titik proyeksi", len(expense_points) == 14, str(len(expense_points)))
    check("proyeksi bernilai non-nol", all(float(point.get("predicted") or 0) > 0 for point in expense_points[:5]))
    anchor = (insights.get("forecast_7") or {}).get("points") or []
    check("forecast_7 memiliki titik transisi", len(anchor) == 7, str(len(anchor)))

    prediction = request(
        client, "POST", "/api/ml/predict-category", token=tokens["petugas"],
        json={"title": "Penjualan 2 tabung gas melon ke warung bu Siti", "type": "income"},
    ).json()
    check("auto-category memberi kategori resmi", bool(prediction.get("category")), str(prediction))
    check("auto-category menghormati tipe", prediction.get("type") == "income", str(prediction.get("type")))

    anomalies = request(client, "GET", "/api/ml/anomalies", token=tokens["petugas"]).json()
    check("audit anomali tersedia", "items" in anomalies and "active_count" in anomalies, str(list(anomalies.keys())))

    simulation = request(
        client, "POST", "/api/ml/simulate", token=tokens["petugas"],
        json={"savings_percent": 20, "extra_volume_percent": 15, "months": 12},
    ).json()
    check("simulator what-if menghasilkan trajektori", len(simulation.get("baseline_trajectory", [])) == 13 and len(simulation.get("scenario_trajectory", [])) == 13)
    check("skenario memperbaiki arus kas", float(simulation.get("scenario_monthly_net") or 0) >= float(simulation.get("baseline_monthly_net") or 0), str(simulation.get("scenario_monthly_net")))

    try:
        denied = client.get("/api/ml/insights", headers={"Authorization": f"Bearer {tokens['warga']}"})
        check("warga ditolak dari insights operator", denied.status_code in (401, 403), str(denied.status_code))
        preview = request(client, "GET", "/api/ml/preview", token=tokens["warga"]).json()
        check("warga mendapat pratinjau read-only", float((preview.get("expense_metrics") or {}).get("r2") or 0) > 0)
    except RuntimeError as error:
        check("warga preview", False, str(error))


def verify_lisa(client: httpx.Client, tokens: dict[str, str]) -> None:
    section("LISA two-way chat & role prompts")
    for role in ("warga", "petugas", "admin"):
        prompts = request(client, "GET", "/api/chat/prompts", token=tokens[role]).json()
        check(f"{role}: prompt LISA tersedia", isinstance(prompts, list) and len(prompts) >= 2, str(len(prompts) if isinstance(prompts, list) else prompts))

    session_id = f"e2e-{int(time.time())}"
    response = request(
        client, "POST", "/api/chat/stream", token=tokens["admin"],
        json={"message": "Ringkasan pemasukan dan pengeluaran bulan ini", "session_id": session_id},
        timeout=90.0,
    )
    events = parse_sse(response.text)
    done = [event for event in events if event["event"] == "done"]
    tokens_seen = [event for event in events if event["event"] == "token"]
    text = "".join(str(event["data"].get("text", "")) for event in tokens_seen)
    check("SSE LISA mengirim token", bool(tokens_seen), str(len(tokens_seen)))
    check("SSE LISA selesai dengan done", bool(done), str([event["event"] for event in events][:10]))
    check("LISA mengembalikan jawaban", len(text.strip()) > 0, text[:120])
    history = request(client, "GET", "/api/chat/history", token=tokens["admin"], params={"session_id": session_id}).json()
    check("riwayat LISA tersimpan", any(item.get("role") == "assistant" for item in history), str(len(history)))
    request(client, "DELETE", "/api/chat/history", token=tokens["admin"], expected=204, params={"session_id": session_id})


def run_build_check() -> None:
    section("Frontend production build")
    frontend = Path(__file__).resolve().parents[1] / "frontend"
    npm = "npm.cmd" if os.name == "nt" else "npm"
    try:
        result = subprocess.run(
            [npm, "run", "build"],
            cwd=str(frontend),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=600,
        )
    except (OSError, subprocess.TimeoutExpired) as error:
        check("npm run build", False, str(error))
        return
    output = (result.stderr or result.stdout or "").strip()
    check("npm run build bersih", result.returncode == 0, output[-400:])


def main() -> int:
    parser = argparse.ArgumentParser(description="ELPIJI-X live end-to-end verification")
    parser.add_argument("--base-url", default=os.getenv("ELPIJI_API_URL", "http://127.0.0.1:8000"))
    parser.add_argument("--skip-chat", action="store_true", help="Lewati pengujian streaming LISA")
    parser.add_argument("--skip-build", action="store_true", help="Lewati pemeriksaan npm run build")
    args = parser.parse_args()

    print("ELPIJI-X E2E verification")
    print(f"Server: {args.base_url}")
    with httpx.Client(base_url=args.base_url.rstrip("/"), timeout=45.0) as client:
        try:
            health = client.get("/api/health")
        except httpx.HTTPError as error:
            print(f"Server tidak terjangkau: {error}")
            print("Jalankan backend lebih dulu: uvicorn app.main:app --host 0.0.0.0 --port 8000")
            return 2
        check("health endpoint", health.status_code == 200, str(health.status_code))
        if health.status_code == 200:
            payload = health.json()
            check("database siap", payload.get("database") == "ok", str(payload.get("database")))
            check("SQLite WAL", payload.get("journal_mode") == "wal", str(payload.get("journal_mode")))

        tokens: dict[str, str] = {}
        section("Authentication 3 peran demo")
        try:
            for role in ("warga", "petugas", "admin"):
                token, user = login(client, role)
                tokens[role] = token
                check(f"login {role}", user.get("role") == role, str(user.get("role")))
        except RuntimeError as error:
            print(f"  [FAIL] login demo -> {error}")
            return 1

        try:
            verify_dashboards(client, tokens)
            verify_transactions(client, tokens["admin"])
            verify_stock_and_orders(client, tokens)
            verify_ml(client, tokens)
            if not args.skip_chat:
                verify_lisa(client, tokens)
        except RuntimeError as error:
            global FAIL
            FAIL += 1
            print(f"  [FAIL] alur terhenti -> {error}")
        if not args.skip_build:
            run_build_check()

    print("\n" + "=" * 52)
    print(f"Hasil: {PASS} lulus, {FAIL} gagal")
    print("=" * 52)
    return 0 if FAIL == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
