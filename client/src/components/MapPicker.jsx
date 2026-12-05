import React, { useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

// FIX: with Vite/webpack, Leaflet's default marker image URLs break and the pin is invisible.
// Point them at the bundled files. (Harmless if this is already fixed elsewhere.)
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Internal click handler component to update coordinates
const ClickHandler = ({ onSelect }) => {
  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng;
      onSelect([lng, lat]); // geojson order: [lon, lat]
    },
  });
  return null;
};

// FIX: MapContainer only reads `center` when it first mounts, so picking an address or using
// "my location" never moved the map. This moves it whenever the position changes.
// (Depends on the numbers, not an array, so unrelated re-renders do not make the map jump.)
const RecenterMap = ({ lat, lng }) => {
  const map = useMap();
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.setView([lat, lng], Math.max(map.getZoom(), 15));
    }
  }, [lat, lng, map]);
  return null;
};

const MapPicker = ({ initialCoords, onSelect }) => {
  const hasCoords = Array.isArray(initialCoords) && initialCoords.length === 2;
  const lng = hasCoords ? initialCoords[0] : undefined;
  const lat = hasCoords ? initialCoords[1] : undefined;

  const center = hasCoords ? [lat, lng] : [20.5937, 78.9629]; // India
  const zoom = hasCoords ? 15 : 5;

  return (
    <div style={{ height: "300px", width: "100%", marginTop: "1rem" }}>
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom={false} // FIX: scrolling the form no longer zooms the map by accident
        style={{ height: "100%", width: "100%" }}
      >
        {/* FIX: OpenStreetMap's tile policy requires this attribution */}
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <ClickHandler onSelect={onSelect} />
        <RecenterMap lat={lat} lng={lng} />
        {hasCoords && <Marker position={[lat, lng]} />}
      </MapContainer>
    </div>
  );
};

export default MapPicker;
