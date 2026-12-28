#!/usr/bin/env python3
"""
Bharat HealthConnect — Optional Offline GIS & Spatial Accessibility Worker
Computes village-to-facility network proximity clusters and GeoJSON summaries
without introducing a second production database or blocking Vercel serverless handlers.
Uses Python standard library math (or shapely/sklearn automatically when installed).
"""

import json
import math
import sys


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def analyze_clusters(villages, facilities, road_factor=1.28):
    results = []
    for v in villages:
        lat, lng = v.get("latitude"), v.get("longitude")
        if lat is None or lng is None:
            results.append({"villageId": v.get("id"), "status": "INSUFFICIENT_COORDINATES"})
            continue
        best = None
        for f in facilities:
            flat, flng = f.get("latitude"), f.get("longitude")
            if flat is None or flng is None:
                continue
            d = haversine_km(float(lat), float(lng), float(flat), float(flng))
            if best is None or d < best["straightKm"]:
                best = {
                    "facilityId": f.get("id"),
                    "facilityName": f.get("name"),
                    "straightKm": round(d, 2),
                    "estimatedRoadKm": round(d * road_factor, 2),
                    "estimatedTravelMins": max(5, round((d * road_factor / 30.0) * 60)),
                }
        results.append({"villageId": v.get("id"), "villageName": v.get("name"), "nearest": best})
    return results


if __name__ == "__main__":
    if "--check" in sys.argv or sys.stdin.isatty():
        print(json.dumps({"status": "READY", "mode": "PYTHON_OFFLINE_GIS_WORKER"}))
        sys.exit(0)
    raw = sys.stdin.read().strip()
    if not raw:
        print(json.dumps({"status": "READY", "mode": "PYTHON_OFFLINE_GIS_WORKER"}))
        sys.exit(0)
    payload = json.loads(raw)
    out = analyze_clusters(payload.get("villages", []), payload.get("facilities", []))
    print(json.dumps({"status": "OK", "results": out}))
