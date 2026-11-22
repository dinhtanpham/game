"""Convert the OSM API snapshot into small, attributed, offline-friendly GeoJSON.

Source: https://api.openstreetmap.org/api/0.6/map
BBox: 135.5885,34.7360,135.6032,34.7462. OSM data is licensed ODbL 1.0.
Usage: python3 scripts/import-osm.py public/data/osm.xml
"""
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

root = ET.parse(sys.argv[1]).getroot()
nodes = {n.attrib['id']: [round(float(n.attrib['lon']), 7), round(float(n.attrib['lat']), 7)] for n in root.findall('node')}
features = []
colors = ['#dedfd3', '#e8e4d6', '#d4dccb', '#d7dfd9', '#e4dacb', '#e6dfd7', '#cbd6ce']
for node in root.findall('node'):
    tags = {t.attrib['k']: t.attrib['v'] for t in node.findall('tag')}
    kind = 'signal' if tags.get('highway') == 'traffic_signals' else 'shop' if tags.get('name') and ('shop' in tags or 'amenity' in tags) else ''
    if kind:
        props = {'kind': kind}
        if kind == 'shop':
            props['name'] = tags['name']
        features.append({'type': 'Feature', 'properties': props, 'geometry': {'type': 'Point', 'coordinates': nodes[node.attrib['id']]}})
for way in root.findall('way'):
    tags = {t.attrib['k']: t.attrib['v'] for t in way.findall('tag')}
    coords = [nodes[n.attrib['ref']] for n in way.findall('nd') if n.attrib['ref'] in nodes]
    if len(coords) < 2:
        continue
    props = {}
    geometry = {'type': 'LineString', 'coordinates': coords}
    if 'highway' in tags and tags['highway'] not in ('construction', 'proposed', 'platform'):
        road_type = tags['highway']
        width = 9 if road_type in ('primary', 'secondary', 'tertiary') else 5 if road_type in ('residential', 'unclassified') else 2.8
        props = {'kind': 'road', 'width': width, 'name': tags.get('name', ''), 'highway': road_type}
        if tags.get('bridge', 'no') != 'no':
            props['bridge'] = True
    elif 'building' in tags and len(coords) >= 4 and coords[0] == coords[-1]:
        cx = sum(p[0] for p in coords)/len(coords)
        cy = sum(p[1] for p in coords)/len(coords)
        if abs(cx-135.5947702) < .00014 and abs(cy-34.7409415) < .00012:
            continue  # Replaced by the FamilyMart hero model.
        try:
            height = float(tags.get('height', '').replace('m', '').strip())
        except ValueError:
            try:
                height = float(tags.get('building:levels', '2'))*3
            except ValueError:
                height = 6
        props = {'kind': 'building', 'height': min(35, max(3, height)), 'color': colors[int(way.attrib['id']) % len(colors)]}
        geometry = {'type': 'Polygon', 'coordinates': [coords]}
    elif 'waterway' in tags:
        props = {'kind': 'water'}
    elif tags.get('railway') == 'rail':
        props = {'kind': 'rail'}
    elif tags.get('leisure') == 'park' and len(coords) >= 4 and coords[0] == coords[-1]:
        props = {'kind': 'park'}
        geometry = {'type': 'Polygon', 'coordinates': [coords]}
    if props:
        features.append({'type': 'Feature', 'properties': props, 'geometry': geometry})
Path('public/data/kadoma.geojson').write_text(json.dumps({'type':'FeatureCollection','features':features}, separators=(',', ':')))
print(f'Imported {len(features)} real OSM roads, buildings and parks')
