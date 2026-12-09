export const activityMapHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline' https://cdn.jsdelivr.net; worker-src blob:; connect-src https://tiles.openfreemap.org; img-src data: blob: https://tiles.openfreemap.org">
  <link rel="stylesheet" crossorigin="anonymous"
    href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.css"
    integrity="sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK">
  <style>
    html, body, #map { margin: 0; width: 100%; height: 100%; background: #E9EEDD; }
  </style>
</head>
<body>
  <div id="map" aria-label="Activity route map"></div>
  <script crossorigin="anonymous"
    src="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js"
    integrity="sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL"></script>
  <script>
    const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
    const toLngLat = (point) => [point.lng, point.lat];
    let map;
    let loaded = false;
    let state;
    let markers = [];

    function drawRoute() {
      const coordinates = state.coordinates || [];
      map.getSource('activity-route').setData({
        type: 'FeatureCollection',
        features: coordinates.length > 1 ? [{
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates }
        }] : []
      });
      markers.forEach((marker) => marker.remove());
      markers = [state.origin, state.destination, state.selected].flatMap((point, index) => {
        if (!point) return [];
        const marker = new maplibregl.Marker({ color: ['#3D8F74', '#B63939', '#176B50'][index] });
        marker.getElement().setAttribute('aria-label', ['Starting point', 'Destination', 'Selected location'][index]);
        return [marker.setLngLat(toLngLat(point)).addTo(map)];
      });
    }

    function frameRoute() {
      const bounds = new maplibregl.LngLatBounds();
      for (const point of state.coordinates || []) bounds.extend(point);
      for (const point of [state.origin, state.destination]) {
        if (point) bounds.extend(toLngLat(point));
      }
      if (!bounds.isEmpty() && (bounds.getWest() !== bounds.getEast() || bounds.getSouth() !== bounds.getNorth())) {
        map.fitBounds(bounds, { padding: 30, maxZoom: 15, duration: 0 });
      }
    }

    window.updateActivityMap = (next) => {
      const previous = state;
      state = next;
      if (map) {
        if (loaded) {
          drawRoute();
          if (JSON.stringify([previous.origin, previous.destination, previous.coordinates]) !==
              JSON.stringify([next.origin, next.destination, next.coordinates])) frameRoute();
        }
        return;
      }

      try {
        const center = state.selected || state.origin || state.destination || state.center;
        map = new maplibregl.Map({
          container: 'map',
          style: 'https://tiles.openfreemap.org/styles/liberty',
          center: center ? toLngLat(center) : [106.8272, -6.1754],
          zoom: 13,
          interactive: !state.preview,
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: { compact: true }
        });
        map.touchZoomRotate?.disableRotation();
        map.on('load', () => {
          map.addSource('activity-route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addLayer({
            id: 'activity-route',
            type: 'line',
            source: 'activity-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#176B50', 'line-width': 5 }
          });
          loaded = true;
          drawRoute();
          frameRoute();
          send({ type: 'loaded' });
        });
        map.on('click', (event) => {
          if (!state.canSelect) return;
          const { lat, lng } = event.lngLat.wrap();
          send({ type: 'pick', lat, lng });
        });
        map.on('webglcontextlost', () => send({ type: 'error' }));
      } catch {
        send({ type: 'error' });
      }
    };

    send({ type: typeof maplibregl === 'undefined' ? 'error' : 'ready' });
  </script>
</body>
</html>`;
