import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const BG = '#F3F2EE';
const SUB = '#66665F';
const ROAD = '#CFCCC1';
const ROAD_MAJOR = '#C4C1B5';
const HI = '#E7E5DC';
const WATER = '#D3DCE0';
const WATER_LINE = '#C5D1D7';
const GREEN = '#DCE1D3';
const MUTE_FILL = '#ECEAE3';

const DROP = new Set([
  'pois', 'address_label', 'roads_oneway', 'roads_shields', 'earth_label_islands',
  'boundaries_country', 'boundaries',
  'places_subplace', 'places_region', 'places_locality', 'places_country'
]);

const FILL = {
  earth: BG,
  landuse_urban_green: GREEN,
  landuse_hospital: MUTE_FILL,
  landuse_industrial: MUTE_FILL,
  landuse_school: MUTE_FILL,
  landuse_beach: '#EFECDF',
  landuse_zoo: GREEN,
  landuse_aerodrome: MUTE_FILL,
  landuse_runway: ROAD,
  landuse_pedestrian: MUTE_FILL,
  landuse_pier: MUTE_FILL,
  water: WATER,
  buildings: HI
};

function setColor(layer, key, value) {
  layer.paint = layer.paint || {};
  layer.paint[key] = value;
}

export function recolor(layers) {
  const out = [];
  for (const src of layers) {
    if (DROP.has(src.id)) continue;
    const l = JSON.parse(JSON.stringify(src));
    const id = l.id;
    if (id === 'background') setColor(l, 'background-color', BG);
    else if (id === 'landcover') setColor(l, 'fill-color', GREEN);
    else if (id === 'landuse_park') setColor(l, 'fill-color', ['case', ['in', ['get', 'kind'], ['literal', ['sand']]], '#EFECDF', ['in', ['get', 'kind'], ['literal', ['military', 'naval_base', 'airfield']]], MUTE_FILL, GREEN]);
    else if (id === 'buildings') { setColor(l, 'fill-color', HI); setColor(l, 'fill-opacity', 1); }
    else if (FILL[id]) setColor(l, 'fill-color', FILL[id]);
    else if (id === 'water_stream' || id === 'water_river') setColor(l, 'line-color', WATER_LINE);
    else if (id === 'roads_rail') { setColor(l, 'line-color', ROAD); setColor(l, 'line-opacity', 1); }
    else if (id.indexOf('roads_') === 0 && l.type === 'line') {
      const casing = /casing/.test(id);
      const major = /major|highway/.test(id);
      setColor(l, 'line-color', casing ? BG : major ? ROAD_MAJOR : ROAD);
      if (casing) setColor(l, 'line-opacity', 0.9);
    } else if (l.type === 'symbol') {
      const water = /^water/.test(id);
      setColor(l, 'text-color', SUB);
      setColor(l, 'text-halo-color', water ? WATER : BG);
    }
    out.push(l);
  }
  return out;
}

const args = process.argv.slice(2);

if (args[0] === '--recolor') {
  const file = args[1];
  const style = JSON.parse(readFileSync(file, 'utf8'));
  style.layers = recolor(style.layers);
  writeFileSync(file, JSON.stringify(style));
} else {
  const [pkg, out] = args;
  const entry = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));
  const main = entry.module || entry.main || 'dist/index.js';
  const lib = await import(pathToFileURL(join(pkg, main)).href);
  const flavor = lib.namedFlavor('light');
  const layers = recolor(lib.layers('protomaps', flavor, { lang: 'es' }));

  const style = {
    version: 8,
    name: 'honeymoon',
    glyphs: 'glyphs/{fontstack}/{range}.pbf',
    sprite: 'sprites/light',
    sources: {
      protomaps: {
        type: 'vector',
        url: 'pmtiles://barcelona.pmtiles',
        attribution: '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="https://protomaps.com">Protomaps</a>'
      }
    },
    layers
  };
  writeFileSync(out, JSON.stringify(style));
}
