import React, { useEffect, useState, useCallback, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Search,
  Bus,
  RefreshCw,
  Crosshair,
  Square,
  Gauge,
  Compass,
  Power,
  MapPin,
  Route as RouteIcon,
  Radio,
  AlertTriangle,
} from "lucide-react";
import { getLiveLocation } from "../../Utility/transportApi";
import toast from "react-hot-toast";

/* ── Fix Leaflet default marker assets under Vite ────────────────── */
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

/* ── Crisp SVG Bus Marker ────────────────────────────────────────── */
const createBusIcon = (label = "", active = true) =>
  L.divIcon({
    className: "",
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;gap:3px;">
        <div style="
          background:${active ? "#f86730" : "#64748b"};
          border:3px solid #ffffff;
          border-radius:12px;
          width:42px;height:42px;
          display:flex;align-items:center;justify-content:center;
          box-shadow:0 6px 18px ${active ? "rgba(248,103,48,0.45)" : "rgba(15,23,42,0.25)"};
        ">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/>
            <path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/>
            <circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>
          </svg>
        </div>
        <div style="
          background:#0f172a;
          color:#ffffff;
          font-size:10px;font-weight:700;
          padding:2px 7px;border-radius:6px;
          white-space:nowrap;max-width:110px;
          overflow:hidden;text-overflow:ellipsis;
          box-shadow:0 2px 6px rgba(15,23,42,0.25);
        ">${label || "Bus"}</div>
      </div>`,
    iconSize: [42, 66],
    iconAnchor: [21, 21],
    popupAnchor: [0, -28],
  });

function MapFlyTo({ position, recenterKey }) {
  const map = useMap();
  const prev = useRef({ pos: null, key: 0 });
  useEffect(() => {
    if (!position) return;
    const [lat, lng] = position;
    const samePos = prev.current.pos && prev.current.pos[0] === lat && prev.current.pos[1] === lng;
    const sameKey = prev.current.key === recenterKey;
    if (samePos && sameKey) return;
    prev.current = { pos: position, key: recenterKey };
    map.flyTo(position, 16, { animate: true, duration: 1.0 });
  }, [position, recenterKey, map]);
  return null;
}

function MapResizeHandler() {
  const map = useMap();
  useEffect(() => {
    const refresh = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore if unmounted
      }
    };

    const t1 = setTimeout(refresh, 50);
    const t2 = setTimeout(refresh, 350);

    const container = map.getContainer();
    let observer;
    if (typeof ResizeObserver !== "undefined" && container) {
      observer = new ResizeObserver(() => refresh());
      observer.observe(container);
    }
    window.addEventListener("resize", refresh);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (observer) observer.disconnect();
      window.removeEventListener("resize", refresh);
    };
  }, [map]);
  return null;
}

const speedColor = (s) => {
  if (!s || s === 0) return "text-slate-500";
  if (s > 60) return "text-red-600";
  if (s > 40) return "text-amber-600";
  return "text-emerald-600";
};

const DEFAULT_CENTER = [20.5937, 78.9629];
const DEFAULT_ZOOM = 5;
const POLL_INTERVAL = 15000;

const TransportLiveTracking = ({
  students = [],
  studentsLoading = false,
  preSelected = null,
}) => {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [liveData, setLiveData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [tileError, setTileError] = useState(false);
  const [recenterKey, setRecenterKey] = useState(0);
  const intervalRef = useRef(null);

  const fetchLocation = useCallback(async (imei) => {
    if (!imei) return;
    try {
      setLoading(true);
      const res = await getLiveLocation(imei);
      if (res?.status) {
        setLiveData(res.resources?.data || null);
        setLastUpdated(new Date());
      } else {
        setLiveData(null);
      }
    } catch {
      setLiveData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const startTracking = useCallback(
    (student) => {
      if (!student?.imei) {
        toast.error("No GPS device assigned to this student's bus");
        return;
      }
      clearInterval(intervalRef.current);
      setSelected(student);
      setLiveData(null);
      fetchLocation(student.imei);
      intervalRef.current = setInterval(() => fetchLocation(student.imei), POLL_INTERVAL);
    },
    [fetchLocation]
  );

  const stopTracking = () => {
    clearInterval(intervalRef.current);
    setSelected(null);
    setLiveData(null);
    setLastUpdated(null);
  };

  useEffect(() => {
    if (preSelected && students.length > 0) {
      const match = students.find((s) => s.student_id === preSelected.student_id);
      if (match?.imei) {
        startTracking(match);
      }
    }
    return () => clearInterval(intervalRef.current);
  }, [preSelected, students, startTracking]);

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase().includes(q) ||
      s.vehicle_number?.toLowerCase().includes(q) ||
      s.route_name?.toLowerCase().includes(q) ||
      s.imei?.toLowerCase().includes(q)
    );
  });

  const markerPos =
    liveData?.latitude != null &&
    liveData?.longitude != null &&
    Number(liveData.latitude) !== 0 &&
    Number(liveData.longitude) !== 0
      ? [Number(liveData.latitude), Number(liveData.longitude)]
      : null;

  return (
    <div className="flex flex-col lg:flex-row flex-1 min-h-0 w-full h-full p-3 sm:p-4 gap-4 overflow-hidden bg-[#F8FAFC]">
      <style>{`
        .leaflet-container { font-family: inherit; z-index: 1; width: 100%; height: 100%; background: #e2e8f0; }
      `}</style>

      {/* Left Sidebar: Student Bus Picker */}
      <aside className="w-full lg:w-80 lg:min-w-[320px] max-h-[250px] lg:max-h-none flex-shrink-0 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Select Student ({filtered.length})
            </span>
            {selected && (
              <button
                type="button"
                onClick={stopTracking}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-600 border border-red-200 text-xs font-semibold hover:bg-red-100 transition"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, bus, or route..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#f86730]/25 focus:border-[#f86730] transition"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {studentsLoading ? (
            <div className="p-2 space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-16 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center px-4">
              <Bus className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-medium text-slate-500">
                No matching students found
              </p>
            </div>
          ) : (
            filtered.map((s) => {
              const isSelected = selected?.student_id === s.student_id;
              const hasGPS = Boolean(s.imei);
              return (
                <button
                  key={s.student_id}
                  type="button"
                  onClick={() => (isSelected ? stopTracking() : startTracking(s))}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-3 ${
                    isSelected
                      ? "bg-orange-50/90 border-[#f86730] shadow-sm"
                      : "bg-white border-transparent hover:bg-slate-50 hover:border-slate-200"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                      isSelected
                        ? "bg-[#f86730] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {`${s.first_name?.[0] || ""}${s.last_name?.[0] || ""}`.toUpperCase()}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">
                        {s.first_name} {s.last_name}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold flex-shrink-0 ${
                          hasGPS
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            hasGPS ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                        />
                        {hasGPS ? "GPS" : "No GPS"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 truncate">
                      <span className="font-medium text-slate-700">
                        {s.vehicle_number || "No Vehicle"}
                      </span>
                      {s.route_name && (
                        <>
                          <span>•</span>
                          <span className="truncate">{s.route_name}</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Map Canvas */}
      <div className="flex-1 min-w-0 min-h-[380px] h-full relative bg-slate-200 rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <MapContainer
          center={DEFAULT_CENTER}
          zoom={DEFAULT_ZOOM}
          style={{ width: "100%", height: "100%", minHeight: "380px" }}
          zoomControl
        >
          <MapResizeHandler />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
            eventHandlers={{
              tileerror: () => setTileError(true),
              load: () => setTileError(false),
            }}
          />

          {markerPos && (
            <>
              <MapFlyTo position={markerPos} recenterKey={recenterKey} />
              <Marker
                position={markerPos}
                icon={createBusIcon(selected?.vehicle_number, true)}
              >
                <Popup maxWidth={250}>
                  <div className="p-1 min-w-[190px] space-y-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Student Bus
                      </p>
                      <p className="text-sm font-bold text-[#0F172A]">
                        {selected?.first_name} {selected?.last_name}
                      </p>
                    </div>
                    <div className="text-xs space-y-1 border-t border-slate-100 pt-1.5">
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Vehicle</span>
                        <span className="font-semibold text-[#0F172A]">{selected?.vehicle_number}</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Speed</span>
                        <span className="font-semibold text-[#0F172A]">{liveData?.speed ?? 0} km/h</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Ignition</span>
                        <span className={`font-semibold ${liveData?.ignition ? "text-emerald-600" : "text-red-600"}`}>
                          {liveData?.ignition ? "ON" : "OFF"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Updated</span>
                        <span className="font-medium text-slate-700">
                          {lastUpdated?.toLocaleTimeString() || "—"}
                        </span>
                      </div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            </>
          )}
        </MapContainer>

        {/* Top-Left Live Status Pill */}
        {selected && (
          <div className="absolute top-4 left-14 z-[1000] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3.5 py-2 shadow-md flex items-center gap-2.5 max-w-[calc(100%-150px)]">
            <span
              className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                liveData ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
              }`}
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0F172A] truncate">
                {selected.first_name} {selected.last_name} • {selected.vehicle_number}
              </p>
              <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                <RouteIcon className="w-3 h-3 text-[#f86730]" />
                {selected.route_name || "Assigned Route"} · Auto-refresh 15s
              </p>
            </div>
          </div>
        )}

        {/* Top-Right Action Controls */}
        <div className="absolute top-4 right-4 z-[1000] flex items-center gap-2">
          {markerPos && (
            <button
              type="button"
              onClick={() => setRecenterKey((k) => k + 1)}
              title="Center map on bus"
              className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-[#0F172A] shadow-md hover:border-[#f86730] hover:text-[#f86730] transition flex items-center gap-1.5"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Center</span>
            </button>
          )}
          <button
            type="button"
            disabled={!selected || loading}
            onClick={() => selected && fetchLocation(selected.imei)}
            title="Refresh live location"
            className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl p-2 text-[#0F172A] shadow-md hover:border-[#f86730] hover:text-[#f86730] disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#f86730]" : ""}`} />
          </button>
        </div>

        {/* Tile Error Notice */}
        {tileError && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-[1000] bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3.5 py-2 text-xs font-medium shadow-md flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            Map tiles failed to load. Check internet connection or tile server access.
          </div>
        )}

        {/* Floating Live Telemetry HUD (bottom-left) */}
        {selected && liveData && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 z-[1000] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl p-3.5 shadow-lg space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Live Telemetry
              </span>
              {lastUpdated && (
                <span className="text-[11px] text-slate-500">
                  Updated {lastUpdated.toLocaleTimeString()}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-2">
                <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold uppercase">
                  <Gauge className="w-3 h-3" />
                  Speed
                </div>
                <p className={`text-sm font-bold mt-0.5 ${speedColor(liveData.speed)}`}>
                  {liveData.speed ?? 0} <span className="text-[10px] font-medium text-slate-400">km/h</span>
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-100 rounded-xl p-2">
                <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold uppercase">
                  <Power className="w-3 h-3" />
                  Ignition
                </div>
                <p className={`text-sm font-bold mt-0.5 ${liveData.ignition ? "text-emerald-600" : "text-red-500"}`}>
                  {liveData.ignition ? "ON" : "OFF"}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-100 rounded-xl p-2">
                <div className="flex items-center gap-1 text-[10px] text-slate-400 font-semibold uppercase">
                  <Compass className="w-3 h-3" />
                  Course
                </div>
                <p className="text-sm font-bold mt-0.5 text-[#0F172A]">
                  {liveData.course ?? 0}°
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 font-mono">
              <span>Lat: {liveData.latitude != null ? Number(liveData.latitude).toFixed(5) : "—"}</span>
              <span>Lng: {liveData.longitude != null ? Number(liveData.longitude).toFixed(5) : "—"}</span>
            </div>
          </div>
        )}

        {/* Non-Blocking Bottom Status Pills */}
        {!selected && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[500] pointer-events-none max-w-[92%]">
            <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#f86730] flex items-center justify-center flex-shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Select a Student to Track</p>
                <p className="text-xs text-slate-500">
                  Choose any GPS-enabled student from the list to follow their bus live
                </p>
              </div>
            </div>
          </div>
        )}

        {selected && loading && !liveData && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[500] pointer-events-none">
            <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-4 py-2.5 shadow-lg flex items-center gap-2.5">
              <RefreshCw className="w-4 h-4 animate-spin text-[#f86730]" />
              <span className="text-xs font-semibold text-[#0F172A]">
                Locating {selected.vehicle_number}...
              </span>
            </div>
          </div>
        )}

        {selected && !loading && !liveData && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[500] pointer-events-none max-w-[92%]">
            <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
                <Radio className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">No GPS Signal Available</p>
                <p className="text-xs text-slate-500">
                  Waiting for incoming location packets from {selected.vehicle_number}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TransportLiveTracking;
