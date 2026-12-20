"""Geographic helpers for pangkalan origins and delivery tracking estimates."""

from __future__ import annotations

import math

# Koordinat pangkalan hasil geocoding OpenStreetMap/Nominatim (Palembang).
PANGKALAN_GEO: dict[str, tuple[float, float]] = {
    # Jl. Rambutan Dalam, 30 Ilir / Ilir Barat II.
    "Pangkalan Berkah Gas": (-2.9953352, 104.7408234),
    # Jl. K.H. Wahid Hasyim, Seberang Ulu I.
    "Sinar Gas Seberang Ulu": (-3.0029838, 104.7644513),
    # Kawasan Jl. Gubernur H.A. Bastari, Jakabaring.
    "Melon Jaya Jakabaring": (-3.0231474, 104.7845939),
}

EARTH_RADIUS_KM = 6371.0088
# Kecepatan rata-rata motor kurir dalam kota untuk estimasi garis lurus.
ESTIMATED_SPEED_KMH = 18.0


def haversine_km(
    start_lat: float, start_lon: float, end_lat: float, end_lon: float
) -> float:
    """Great-circle distance in kilometres between two WGS84 points."""
    lat1, lon1, lat2, lon2 = map(
        math.radians, (start_lat, start_lon, end_lat, end_lon)
    )
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def eta_minutes_for(distance_km: float | None) -> int | None:
    """Honest straight-line ETA estimate rounded up to whole minutes."""
    if distance_km is None:
        return None
    if distance_km <= 0.05:
        return 0
    return max(1, math.ceil(distance_km / ESTIMATED_SPEED_KMH * 60))
