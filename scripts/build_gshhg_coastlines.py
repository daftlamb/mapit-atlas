import json
import math
import struct
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
ZIP_PATH = ROOT / "data" / "vendor" / "gshhg-shp-2.3.7.zip"
OUT_PATH = ROOT / "data" / "gshhg-coastlines.js"
SHP_NAME = "GSHHS_shp/h/GSHHS_h_L1.shp"

REGIONS = {
    "Italy": [6.2, 36.2, 18.8, 47.3],
    "Iceland": [-25, 63, -13, 67.8],
    "Japan": [128, 30, 146, 46],
    "China": [73, 18, 135, 54],
    "Taiwan": [119.4, 21.5, 122.4, 25.6],
    "HongKong": [113.75, 22.05, 114.55, 22.6],
    "Macau": [113.45, 22.05, 113.65, 22.25],
    "Mediterranean": [-6, 30, 37, 46.5],
}

TARGET_BOXES = {
    "Italy": [
        [6.4, 36.0, 18.8, 47.5],
    ],
    "Iceland": [
        [-25.2, 63.0, -13.0, 67.9],
    ],
    "Taiwan": [
        [119.5, 21.6, 122.2, 25.5],
    ],
    "HongKong": [
        [113.75, 22.05, 114.55, 22.6],
    ],
    "Macau": [
        [113.45, 22.05, 113.65, 22.25],
    ],
}

TARGET_POLYGONS = {
    "Italy": [
        [[6.4, 43.7], [7.2, 45.8], [9.0, 46.6], [11.5, 46.9], [13.6, 46.6], [13.9, 45.4], [13.3, 44.4], [14.1, 43.4], [15.1, 42.2], [16.2, 41.2], [18.5, 40.2], [17.7, 38.8], [16.2, 37.6], [15.4, 38.2], [15.0, 39.4], [14.0, 40.6], [13.0, 41.7], [12.3, 43.0], [11.0, 44.0], [9.5, 44.5], [8.0, 44.2], [6.4, 43.7]],
        [[8.0, 38.6], [9.8, 38.9], [9.9, 41.4], [8.2, 41.5], [7.8, 40.1], [8.0, 38.6]],
        [[11.8, 36.5], [15.6, 36.8], [15.8, 38.6], [12.0, 38.8], [11.8, 36.5]],
    ],
    "Japan": [
        [[130.2, 31.0], [131.6, 31.4], [132.3, 32.1], [131.4, 33.0], [130.2, 33.5], [129.5, 32.7], [130.2, 31.0]],
        [[132.1, 33.1], [134.0, 33.4], [134.8, 34.0], [134.1, 34.5], [132.6, 34.3], [132.1, 33.1]],
        [[134.8, 34.2], [136.6, 34.5], [138.4, 35.2], [140.7, 36.2], [141.8, 38.0], [141.3, 40.2], [140.0, 41.2], [139.1, 39.5], [137.9, 37.0], [136.4, 35.6], [134.8, 34.2]],
        [[140.5, 41.4], [142.2, 42.0], [144.5, 43.2], [145.6, 44.3], [144.2, 45.3], [142.0, 45.1], [140.5, 43.7], [140.5, 41.4]],
        [[127.7, 26.0], [128.5, 26.6], [128.1, 27.3], [127.3, 26.7], [127.7, 26.0]],
    ],
    "China": [
        [[108.0, 18.0], [111.5, 18.0], [112.4, 20.8], [110.2, 21.4], [108.0, 20.4], [108.0, 18.0]],
        [[73.0, 18.0], [94.0, 18.0], [102.0, 20.0], [109.0, 20.0], [114.5, 21.5], [119.5, 23.0], [122.7, 25.5], [121.6, 28.5], [122.8, 32.0], [124.5, 35.0], [120.5, 38.8], [121.7, 40.7], [124.8, 39.6], [128.0, 41.5], [132.0, 44.0], [135.0, 48.0], [135.0, 54.0], [73.0, 54.0], [73.0, 18.0]],
        [[119.4, 21.5], [122.4, 21.5], [122.4, 25.6], [119.4, 25.6], [119.4, 21.5]],
    ],
}

COASTLINE_SEGMENT_REGIONS = {"Italy", "China"}


def point_segment_distance(point, start, end):
    px, py = point
    sx, sy = start
    ex, ey = end
    dx = ex - sx
    dy = ey - sy
    if dx == 0 and dy == 0:
        return math.hypot(px - sx, py - sy)
    t = max(0, min(1, ((px - sx) * dx + (py - sy) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (sx + t * dx), py - (sy + t * dy))


def simplify(points, tolerance):
    if len(points) <= 2:
        return points
    max_distance = 0
    index = 0
    start = points[0]
    end = points[-1]
    for i in range(1, len(points) - 1):
        distance = point_segment_distance(points[i], start, end)
        if distance > max_distance:
            max_distance = distance
            index = i
    if max_distance > tolerance:
        left = simplify(points[: index + 1], tolerance)
        right = simplify(points[index:], tolerance)
        return left[:-1] + right
    return [start, end]


def read_parts_from_shp(blob):
    offset = 100
    size = len(blob)
    while offset + 8 <= size:
        _, content_words = struct.unpack(">2i", blob[offset : offset + 8])
        offset += 8
        content_bytes = content_words * 2
        record = blob[offset : offset + content_bytes]
        offset += content_bytes
        if len(record) < 44:
            continue
        shape_type = struct.unpack("<i", record[:4])[0]
        if shape_type not in (3, 5):
            continue
        num_parts, num_points = struct.unpack("<2i", record[36:44])
        part_offset = 44
        point_offset = part_offset + num_parts * 4
        parts = list(struct.unpack(f"<{num_parts}i", record[part_offset:point_offset]))
        points = [
            struct.unpack("<2d", record[point_offset + i * 16 : point_offset + i * 16 + 16])
            for i in range(num_points)
        ]
        for i, start in enumerate(parts):
            end = parts[i + 1] if i + 1 < len(parts) else num_points
            part = [(round(x, 6), round(y, 6)) for x, y in points[start:end]]
            if len(part) >= 2:
                yield part


def split_inside_segments(points, bounds, pad):
    min_lon, min_lat, max_lon, max_lat = bounds
    min_lon -= pad
    min_lat -= pad
    max_lon += pad
    max_lat += pad
    current = []
    for lon, lat in points:
        inside = min_lon <= lon <= max_lon and min_lat <= lat <= max_lat
        if inside:
            current.append([lon, lat])
        elif current:
            if len(current) >= 2:
                yield current
            current = []
    if len(current) >= 2:
        yield current


def close_ring(points):
    if not points:
        return points
    if points[0] != points[-1]:
        return points + [points[0]]
    return points


def clip_edge(points, inside_fn, intersect_fn):
    if not points:
        return []
    output = []
    prev = points[-1]
    prev_inside = inside_fn(prev)
    for curr in points:
        curr_inside = inside_fn(curr)
        if curr_inside:
            if not prev_inside:
                output.append(intersect_fn(prev, curr))
            output.append(curr)
        elif prev_inside:
            output.append(intersect_fn(prev, curr))
        prev = curr
        prev_inside = curr_inside
    return output


def interpolate_to_x(a, b, x):
    ax, ay = a
    bx, by = b
    if bx == ax:
        return [x, ay]
    t = (x - ax) / (bx - ax)
    return [x, ay + (by - ay) * t]


def interpolate_to_y(a, b, y):
    ax, ay = a
    bx, by = b
    if by == ay:
        return [ax, y]
    t = (y - ay) / (by - ay)
    return [ax + (bx - ax) * t, y]


def clip_polygon(points, bounds, pad):
    min_lon, min_lat, max_lon, max_lat = bounds
    min_lon -= pad
    min_lat -= pad
    max_lon += pad
    max_lat += pad
    ring = close_ring([[lon, lat] for lon, lat in points])
    ring = clip_edge(ring, lambda p: p[0] >= min_lon, lambda a, b: interpolate_to_x(a, b, min_lon))
    ring = clip_edge(ring, lambda p: p[0] <= max_lon, lambda a, b: interpolate_to_x(a, b, max_lon))
    ring = clip_edge(ring, lambda p: p[1] >= min_lat, lambda a, b: interpolate_to_y(a, b, min_lat))
    ring = clip_edge(ring, lambda p: p[1] <= max_lat, lambda a, b: interpolate_to_y(a, b, max_lat))
    if len(ring) < 3:
        return []
    ring = [[round(x, 5), round(y, 5)] for x, y in ring]
    ring = close_ring(ring)
    return ring


def centroid(points):
    if not points:
        return [0, 0]
    ring = points[:-1] if len(points) > 1 and points[0] == points[-1] else points
    return [sum(point[0] for point in ring) / len(ring), sum(point[1] for point in ring) / len(ring)]


def point_in_box(point, box):
    lon, lat = point
    min_lon, min_lat, max_lon, max_lat = box
    return min_lon <= lon <= max_lon and min_lat <= lat <= max_lat


def point_in_polygon(point, polygon):
    x, y = point
    inside = False
    j = len(polygon) - 1
    for i, current in enumerate(polygon):
        xi, yi = current
        xj, yj = polygon[j]
        if (yi > y) != (yj > y):
            cross_x = (xj - xi) * (y - yi) / (yj - yi) + xi
            if x < cross_x:
                inside = not inside
        j = i
    return inside


def point_in_any_polygon(point, polygons):
    return any(point_in_polygon(point, polygon) for polygon in polygons)


def split_inside_polygon_segments(points, polygons):
    current = []
    for lon, lat in points:
        inside = point_in_any_polygon([lon, lat], polygons)
        if inside:
            current.append([lon, lat])
        elif current:
            if len(current) >= 2:
                yield current
            current = []
    if len(current) >= 2:
        yield current


def polygon_matches_region(name, polygon):
    masks = TARGET_POLYGONS.get(name)
    samples = [centroid(polygon)] + polygon[:: max(1, len(polygon) // 16)]
    if masks:
        centroid_match = any(point_in_polygon(samples[0], mask) for mask in masks)
        sample_matches = sum(1 for point in samples[1:] if any(point_in_polygon(point, mask) for mask in masks))
        return centroid_match or sample_matches >= max(2, len(samples[1:]) // 3)
    boxes = TARGET_BOXES.get(name)
    if not boxes:
        return True
    return any(point_in_box(point, box) for point in samples for box in boxes)


def build():
    with zipfile.ZipFile(ZIP_PATH) as archive:
        shp_blob = archive.read(SHP_NAME)

    coastlines = {name: [] for name in REGIONS}
    land_polygons = {name: [] for name in REGIONS}
    for part in read_parts_from_shp(shp_blob):
        part_bounds = [
            min(point[0] for point in part),
            min(point[1] for point in part),
            max(point[0] for point in part),
            max(point[1] for point in part),
        ]
        for name, bounds in REGIONS.items():
            min_lon, min_lat, max_lon, max_lat = bounds
            if part_bounds[2] < min_lon or part_bounds[0] > max_lon or part_bounds[3] < min_lat or part_bounds[1] > max_lat:
                continue
            span = max(max_lon - min_lon, max_lat - min_lat)
            tolerance = max(0.0007, span / 9000)
            if name in COASTLINE_SEGMENT_REGIONS:
                for segment in split_inside_polygon_segments(part, TARGET_POLYGONS[name]):
                    if len(segment) < 2:
                        continue
                    simplified_segment = simplify(segment, tolerance)
                    if len(simplified_segment) >= 2:
                        coastlines[name].append([[round(x, 5), round(y, 5)] for x, y in simplified_segment])
            polygon = clip_polygon(part, bounds, span * 0.015)
            if len(polygon) >= 4:
                simplified_polygon = simplify(polygon[:-1], tolerance)
                simplified_polygon = close_ring([[round(x, 5), round(y, 5)] for x, y in simplified_polygon])
                if len(simplified_polygon) >= 4 and polygon_matches_region(name, simplified_polygon):
                    land_polygons[name].append(simplified_polygon)
                    if name not in COASTLINE_SEGMENT_REGIONS:
                        coastlines[name].append(simplified_polygon)

    for name in coastlines:
        coastlines[name].sort(key=len, reverse=True)
        land_polygons[name].sort(key=len, reverse=True)

    js = (
        "window.GSHHG_COASTLINES = "
        + json.dumps(coastlines, separators=(",", ":"))
        + ";\nwindow.GSHHG_LAND_POLYGONS = "
        + json.dumps(land_polygons, separators=(",", ":"))
        + ";\n"
    )
    OUT_PATH.write_text(js, encoding="utf-8")
    for name, lines in coastlines.items():
        points = sum(len(line) for line in lines)
        polygons = land_polygons[name]
        polygon_points = sum(len(poly) for poly in polygons)
        print(f"{name}: {len(lines)} lines / {points} points / {len(polygons)} polygons / {polygon_points} polygon points")
    print(f"Wrote {OUT_PATH}")


if __name__ == "__main__":
    build()
