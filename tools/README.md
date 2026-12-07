# Flight Maps tools

Used by Claude after each Emirates flight briefing. Nothing here is secret; flight data is only ever committed encrypted.

1. `make_map.py spec.json map.html` fills `map_template.html` with one flight (see the docstring for the spec format).
2. `build_app.py add map.html <fid> <title> <YYYY-MM-DD> <route> <times> --brief brief.html --chart chart.svg --pdf Briefing.pdf`
   encrypts the map, the briefing page and the PDF for every device in `devices.json`, and updates `flights.json`.
   Plaintext stays outside the repo (`$FM_PLAIN`, default `/home/claude/flightmaps_plain`).
3. `build_app.py device FMKEY1.<id>.<n>` adds a device code sent from the app (public key) and re-encrypts what is held in plaintext.
4. Commit and push; the `Publish site with live weather` workflow deploys and refreshes `wx/latest.json` (METAR, TAF, US D-ATIS, international SIGMETs) every 15 minutes.

`live_wx.js` is injected into every map page (live weather, new-TAF flags, SIGMET layer, NOTAM-area taps).
`world_path.txt` is the world coastline/border path (Natural Earth 1:110m via world-atlas, public domain), rebuilt by `world_land.py countries-110m.json`.

## Rebuilding after app changes
`build_app.py add` keeps a copy of each flight's source map (`<fid>.src.html` in the plaintext folder).
`build_app.py rebuild` re-wraps every flight from that source, so changes to `live_wx.js` or the page wrapper reach existing flights.
Flights added before this change have no source copy: re-run `add` for them with a map built by `make_map.py` (brief and PDF are kept).

## FIR boundaries
`tools/fir_path.txt` and `tools/fir_labels.json` come from the VATSpy data project (github.com/vatsimnetwork/vatspy-data-project, CC BY-SA 4.0), simplified with `tools/fir_lines.py Boundaries.geojson`. They are community (VATSIM) outlines: approximate, not official. `build_app.py` injects them into every map. FIR entry times come from the OFP's ATC flight plan (spec `firs`).
