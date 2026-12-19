from __future__ import annotations

import math

from fastapi import APIRouter, Depends

from ..models import User, utcnow
from ..deps import get_current_user
from ..schemas import DepotOut, PangkalanOverview, ResellerOut, RouteOut

router = APIRouter(prefix="/api/pangkalan", tags=["pangkalan"])

DEPOT = DepotOut(
    name="Pangkalan Gas E-LPG Rayhan",
    address=(
        "Jl. Rambutan Dalam No.1453, 30 Ilir, Kec. Ilir Bar. II, "
        "Kota Palembang, Sumatera Selatan 30144"
    ),
    phone="0813-6902-7814",
    latitude=-2.9967129,
    longitude=104.7389599,
    operational_hours="Setiap hari, 07.00 - 21.00 WIB",
    capacity_3kg=600,
    capacity_12kg=180,
)

RESELLERS: list[ResellerOut] = [
    ResellerOut(
        id="RS-ILIRBARAT",
        name="Warung Bu Yanti",
        area="Ilir Barat I",
        address="Jl. Demang Lebar Daun No. 88",
        latitude=-2.9905,
        longitude=104.7418,
        stock_3kg=64,
        stock_12kg=18,
        monthly_orders=412,
        status="active",
        distance_km=0.0,
    ),
    ResellerOut(
        id="RS-SEBERANG",
        name="Toko Sinar Gas",
        area="Seberang Ulu I",
        address="Jl. Kapten A. Rivai No. 21",
        latitude=-3.0035,
        longitude=104.7565,
        stock_3kg=38,
        stock_12kg=9,
        monthly_orders=356,
        status="active",
        distance_km=0.0,
    ),
    ResellerOut(
        id="RS-KERTAPATI",
        name="Agen Kertapati Jaya",
        area="Kertapati",
        address="Jl. Ki Merogan No. 145",
        latitude=-3.0187,
        longitude=104.7423,
        stock_3kg=12,
        stock_12kg=4,
        monthly_orders=287,
        status="low_stock",
        distance_km=0.0,
    ),
    ResellerOut(
        id="RS-JAKABARING",
        name="Gas Mart Jakabaring",
        area="Jakabaring",
        address="Jl. Gubernur H. A. Bastari No. 9",
        latitude=-3.0118,
        longitude=104.7745,
        stock_3kg=52,
        stock_12kg=14,
        monthly_orders=398,
        status="active",
        distance_km=0.0,
    ),
    ResellerOut(
        id="RS-BUKITBESAR",
        name="Pangkalan Bukit Besar",
        area="Bukit Besar",
        address="Jl. Merdeka No. 310",
        latitude=-2.9798,
        longitude=104.7339,
        stock_3kg=41,
        stock_12kg=11,
        monthly_orders=321,
        status="active",
        distance_km=0.0,
    ),
    ResellerOut(
        id="RS-PLAJU",
        name="Toko Plaju Sejahtera",
        area="Plaju",
        address="Jl. Kapten Abdullah No. 77",
        latitude=-3.0086,
        longitude=104.8042,
        stock_3kg=8,
        stock_12kg=2,
        monthly_orders=264,
        status="low_stock",
        distance_km=0.0,
    ),
    ResellerOut(
        id="RS-SUKARAMI",
        name="Warung Sukarami Indah",
        area="Sukarami",
        address="Jl. Kol. H. Burlian No. 402",
        latitude=-2.9264,
        longitude=104.7223,
        stock_3kg=0,
        stock_12kg=0,
        monthly_orders=0,
        status="maintenance",
        distance_km=0.0,
    ),
]

ROUTES: list[RouteOut] = [
    RouteOut(
        id="RUTE-SENIN",
        day="Senin",
        reseller_ids=["RS-ILIRBARAT", "RS-BUKITBESAR", "RS-SUKARAMI"],
        vehicle="L300 · BG 8123 XY",
        departure="07.30",
        estimated_return="11.15",
    ),
    RouteOut(
        id="RUTE-RABU",
        day="Rabu",
        reseller_ids=["RS-SEBERANG", "RS-KERTAPATI", "RS-PLAJU"],
        vehicle="Gran Max · BG 7741 KZ",
        departure="08.00",
        estimated_return="12.40",
    ),
    RouteOut(
        id="RUTE-JUMAT",
        day="Jumat",
        reseller_ids=["RS-JAKABARING", "RS-SEBERANG"],
        vehicle="L300 · BG 8123 XY",
        departure="07.45",
        estimated_return="10.30",
    ),
    RouteOut(
        id="RUTE-SABTU",
        day="Sabtu",
        reseller_ids=["RS-ILIRBARAT", "RS-JAKABARING", "RS-PLAJU", "RS-BUKITBESAR"],
        vehicle="Gran Max · BG 7741 KZ",
        departure="06.45",
        estimated_return="13.20",
    ),
]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return round(2 * radius * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


@router.get("/overview", response_model=PangkalanOverview)
def pangkalan_overview(_user: User = Depends(get_current_user)) -> PangkalanOverview:
    enriched: list[ResellerOut] = []
    for reseller in RESELLERS:
        item = reseller.model_copy(
            update={
                "distance_km": _haversine_km(
                    DEPOT.latitude,
                    DEPOT.longitude,
                    reseller.latitude,
                    reseller.longitude,
                )
            }
        )
        enriched.append(item)

    stock_3kg = sum(item.stock_3kg for item in enriched)
    stock_12kg = sum(item.stock_12kg for item in enriched)
    active = sum(1 for item in enriched if item.status == "active")
    low = sum(1 for item in enriched if item.status == "low_stock")
    orders = sum(item.monthly_orders for item in enriched)
    coverage = max(item.distance_km for item in enriched)

    return PangkalanOverview(
        depot=DEPOT,
        resellers=enriched,
        routes=ROUTES,
        stock={
            "3kg": stock_3kg,
            "12kg": stock_12kg,
            "50kg": 24,
            "depot_3kg": DEPOT.capacity_3kg,
            "depot_12kg": DEPOT.capacity_12kg,
        },
        totals={
            "resellers": len(enriched),
            "active": active,
            "low_stock": low,
            "monthly_orders": orders,
            "coverage_km": coverage,
            "stock_value_estimate": stock_3kg * 22_000 + stock_12kg * 165_000,
        },
        generated_at=utcnow(),
    )
