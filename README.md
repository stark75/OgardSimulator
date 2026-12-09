# Ogard — History Simulator

A standalone simulator of the history of **Ogard**, an original fantasy world by **Stark**. It plays out five thousand years of the continent's history, from the arrival of humans after the Great Tempest (1 AGT) to the dawn of the Age of Renewal (5001 AGT): kingdoms rise and fall, peoples migrate and mix, faiths spread, wars are planned for decades and betrayals are remembered.

Every run is different, but every run ends the way the world's canon says it does.

**Play online:** https://stark75.github.io/OgardSimulator/

**Play offline:** open `index.html` (or `Ogard Simulator.html`) in a recent browser — Chrome, Edge, Firefox or Safari 16.4+. It is a single file, works offline and needs no installation. The interface is in Portuguese.

---

## What you can do

- **Watch history unfold** at 1 month/s up to 50 years/s, pause at any moment, or jump straight to a year.
- **Explore the map** in many modes: political, governments, vassals, diplomacy (relations of the selected realm), cultures, races, diversity, faiths, population, development, terrain, altitude, regions of the continent and wars.
- **Inspect everything:** territories (with their race × culture make-up), characters (honour, patience, family, succession), realms (government, diplomacy, infamy, peoples, cultures, faiths, vassals), titles and wars.
- **Read the chronicle**, filter it (world, wars, betrayals, elections, raids, colonisation…) and export it to Markdown.
- **Tune the world** in the *World* tab: aggression, revolts, conversion, growth, plagues, canon events; save and load games; export the map.
- **Browse the races** in the *Races* tab, with their full profile; values the canon does not define are marked as *logical* and can be edited.

> The results are alternate history, not canon.

## How the world works

### Territories and regions
The map is divided into **territories**, cut to fit the borders of the world exactly. There are no fixed kingdoms or empires waiting to be formed: the large divisions of the map are the **regions of the continent** (Fhuartyr, Eshkabar, Thallorien…), and the only fixed crowns are those of the nations of the canon.

### Peoples: race and culture are different things
Each territory holds a **mixed population** of race × culture groups — humans, half-elves and high elves of the same culture, for example. Groups grow, migrate to emptier neighbouring lands, mix and slowly assimilate to the culture of their rulers without changing race. Elves and humans living together give rise to half-elves; giants to half-giants. A group only adopts a culture that can be its own: humans living among minotaurs stay humans of a human culture.

### Races
Every race has its own lifespan, coming of age, fertility, growth, favoured and avoided terrain, military and naval strength, and sense of honour. Elves live for centuries; Atlanteans, sea elves and merfolk breathe underwater; the Wingedfolk fly; dwarves prefer the deep interior of the mountains; vampires have no children but turn their heirs.

### Faiths
The **Artists of Creation** are the main faith of the continent and the only one open to every people. Other faiths belong to one people and only spread among them and the cultures born from them: the Myndorian Creed, the Forgefather of the dwarves and fhuarves, the Eshkabar Desert Pantheon, the human religions brought by the Great Tempest, Lunar Worship, Dragon Reverence and the ancestral traditions of the orcs. A people's own faith is resilient.

### Governments
Feudal monarchies, bureaucratic empires and autocracies — but also republics with elected consuls, leagues of cities, councils of elders, holy orders, sultanates and emirates, khanates, jarldoms, independent clans, confederations, nomadic tribes, vampire bloodlines, warlords and sanctuaries. Each has its own succession, aggression and cohesion. Clans, tribes and nomads do not build empires: when they grow too large, they break apart.

### A world after the Tempest
At 1 AGT the humans have only just arrived: there are small lords and chiefdoms, unclaimed land to settle and native peoples organising on their own. Some lands appear later in history.

### Under the sea
The seas along the coasts are divided into underwater territories — reefs, kelp forests and deep trenches. Only amphibious peoples (merfolk, sea elves and Atlanteans) can live, settle and rule there, and only amphibious armies fight for them.

### Patient rulers, costly betrayals
Not every nation wants to expand: most care only about their own region. Wars are prepared for years — decades for the long-lived. Truces, non-aggression pacts and alliances are honoured; whoever breaks their word becomes an **oathbreaker**, loses allies, angers their vassals and faces coalitions. Revolts need years of accumulated discontent, and failed rebels pay for it.

### Canon events
The events of the canon always happen: the long Elven Wars with their canonical dates, the Blood and Shadow Rites of Myndor, the Eclipse Revolt, the Atlantean Tempest and the War Under the Sea, Morphicca, the War of the Lava Mountain and the Fireseed Union, the Rendalian Empire, and more. Events without a fixed date happen at a date drawn from the seed.

### The end of the age
History runs free until 4500 AGT. From then on it converges, faster and faster, towards the map of the canon at the start of the Age of Renewal: the nations of today rise or are proclaimed, lands pass to the nation they belong to, realms the canon does not know fade away, and each nation's lands become home to its own people and faith — minorities remain. In 5001 AGT the treaties at the end of the age settle whatever is still out of place, and the simulation stops.

## Building from source

The simulator is a single HTML file assembled from the engine, the interface and the world data. Only Python 3 is needed:

```
python tools/build_html.py
```

This writes the same page to `Ogard Simulator.html` and `index.html`.

The world data in `data/` is the source of truth. It was originally imported from the author's Crusader Kings III mod *Ogard – Age of Reckoning*; `tools/import_ck3_mod.py` can import it again from a copy of the mod (it replaces `data/`, asks for confirmation first, and needs `numpy` and `pillow`):

```
python tools/import_ck3_mod.py "<path to the mod>"
python tools/build_html.py
```

The engine (`src/engine.js`) has no DOM dependency and also runs in Node.js.

## Project structure

```
index.html / Ogard Simulator.html   the simulator (single file, offline)
data/                    world data (source of truth)
src/engine.js            simulation engine
src/ui.js                interface (canvas map, panels)
src/style.css            styles
src/template.html        HTML skeleton
tools/build_html.py      assembles src/ + data/ into the HTML
tools/import_ck3_mod.py  optional import from the CK3 mod
tools/territories.py     cuts the territories to fit the borders of the world
tools/world_borders.*    the borders of the nations of the canon
tools/lore_map.py        map of the nations at 5001 AGT
tools/sea_zones.py       underwater territories
tools/names.py           naming of peoples and places
```

## Copyright

**Ogard © 2026 Stark.** The world of Ogard — the continent and its maps, regions, nations, peoples, races, names, lore and history — is the work of Stark and is licensed under [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/): you may use and share it with credit to Stark, for non-commercial purposes, without publishing modified versions. The simulator's code is not licensed: all rights reserved. See `LICENSE` and `NOTICE`.

Crusader Kings III is a trademark of Paradox Interactive AB. This project is independent and is not affiliated with Paradox Interactive or Inkarnate.
