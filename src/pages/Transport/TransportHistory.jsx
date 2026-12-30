import React, { useState, useEffect, useCallback, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import {
  History,
  MapPin,
  Clock,
  Gauge,
  AlertCircle,
  Search,
  X,
  Bus,
  Users,
  RefreshCw,
  Navigation,
  ChevronDown,
  ChevronUp,
  Maximize2,
} from "lucide-react";
import { getHistory } from "../../Utility/transportApi";

L.Marker.prototype.options.icon = L.icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const startIcon = L.divIcon({
  className: "",
  html: `<div style="background:#22c55e;width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(34,197,94,0.6);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const endIcon = L.divIcon({
  className: "",
  html: `<div style="background:#ef4444;width:18px;height:18px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(239,68,68,0.6);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const focusIcon = L.divIcon({
  className: "",
  html: `<div style="background:#f86730;width:16px;height:16px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 4px rgba(248,103,48,0.3);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

function MapResizeHandler() {
  const map = useMap();
  useEffect(() => {
    const refresh = () => {
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // ignore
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

function MapFitBounds({ positions, focusedPoint, fitTrigger }) {
  const map = useMap();
  useEffect(() => {
    if (focusedPoint) {
      map.flyTo(focusedPoint, 16, { animate: true, duration: 0.7 });
      return;
    }
    if (positions.length > 0) {
      const bounds = L.latLngBounds(positions);
      map.fitBounds(bounds, { padding: [45, 45], animate: true, duration: 0.8 });
    }
  }, [positions, focusedPoint, fitTrigger, map]);
  return null;
}

const fmtTime = (ts) =>
  ts
    ? new Date(ts).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : "—";

const offsetDate = (daysAgo = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split("T")[0];
};

const TransportHistory = ({
  students = [],
  studentsLoading = false,
  preSelected = null,
}) => {
  const [selected, setSelected] = useState(null);
  const [date, setDate] = useState(offsetDate(0));
  const [historyPoints, setHistoryPoints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [hasLoaded, setHasLoaded] = useState(false);
  const [selectedPointIndex, setSelectedPointIndex] = useState(null);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [fitTrigger, setFitTrigger] = useState(0);

  const fetchHistoryFor = useCallback(async (targetStudent, targetDate) => {
    if (!targetStudent?.imei || !targetDate) return;
    setLoading(true);
    setError(null);
    setHasLoaded(false);
    setSelectedPointIndex(null);
    try {
      const res = await getHistory(targetStudent.imei, targetDate);
      const data = res?.resources?.data || res?.data || [];
      setHistoryPoints(Array.isArray(data) ? data : []);
      setHasLoaded(true);
      setFitTrigger((t) => t + 1);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to fetch GPS history.");
      setHistoryPoints([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (preSelected && students.length > 0) {
      const match = students.find((s) => s.student_id === preSelected.student_id);
      if (match?.imei) {
        setSelected(match);
        fetchHistoryFor(match, date);
      }
    }
  }, [preSelected, students]); // eslint-disable-line react-hooks/exhaustive-deps

  const gpsStudents = useMemo(() => students.filter((s) => Boolean(s.imei)), [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return gpsStudents;
    return gpsStudents.filter(
      (s) =>
        `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase().includes(q) ||
        s.vehicle_number?.toLowerCase().includes(q) ||
        s.route_name?.toLowerCase().includes(q)
    );
  }, [gpsStudents, search]);

  const validPoints = useMemo(
    () =>
      historyPoints.filter(
        (p) =>
          p.latitude != null &&
          p.longitude != null &&
          Number(p.latitude) !== 0 &&
          Number(p.longitude) !== 0
      ),
    [historyPoints]
  );

  const positions = useMemo(
    () => validPoints.map((p) => [Number(p.latitude), Number(p.longitude)]),
    [validPoints]
  );

  const focusedPoint =
    selectedPointIndex !== null && positions[selectedPointIndex]
      ? positions[selectedPointIndex]
      : null;

  const totalDist = useMemo(
    () =>
      validPoints.reduce((acc, pt, i) => {
        if (i === 0) return 0;
        const prev = validPoints[i - 1];
        const R = 6371;
        const dLat = ((Number(pt.latitude) - Number(prev.latitude)) * Math.PI) / 180;
        const dLon = ((Number(pt.longitude) - Number(prev.longitude)) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((Number(prev.latitude) * Math.PI) / 180) *
            Math.cos((Number(pt.latitude) * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        return acc + R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      }, 0),
    [validPoints]
  );

  const avgSpeed = useMemo(() => {
    if (!validPoints.length) return "0";
    const sum = validPoints.reduce((a, p) => a + Number(p.speed || 0), 0);
    return (sum / validPoints.length).toFixed(1);
  }, [validPoints]);

  const todayStr = offsetDate(0);
  const yesterdayStr = offsetDate(1);

  return (
    <div className="flex flex-col lg:flex-row flex-1 min-h-0 w-full h-full p-3 sm:p-4 gap-4 overflow-hidden bg-[#F8FAFC]">
      <style>{`
        .leaflet-container { font-family: inherit; z-index: 1; width: 100%; height: 100%; background: #e2e8f0; }
      `}</style>

      {/* Left Sidebar Card: Date + Student Selector */}
      <aside className="w-full lg:w-80 lg:min-w-[320px] max-h-[300px] lg:max-h-none flex-shrink-0 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
        {/* Date & Search Controls */}
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Journey Date
            </label>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              {[
                { label: "Today", val: todayStr },
                { label: "Yesterday", val: yesterdayStr },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setDate(preset.val);
                    if (selected) fetchHistoryFor(selected, preset.val);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    date === preset.val
                      ? "bg-white text-[#f86730] shadow-sm"
                      : "text-slate-600 hover:text-[#0F172A]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <input
            type="date"
            value={date}
            max={todayStr}
            onChange={(e) => {
              const nextDate = e.target.value;
              setDate(nextDate);
              if (selected && nextDate) {
                fetchHistoryFor(selected, nextDate);
              }
            }}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 text-[#0F172A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#f86730]/25 focus:border-[#f86730] transition"
          />

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search student, bus, or route..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#f86730]/25 focus:border-[#f86730] transition"
            />
          </div>
        </div>

        {/* Student List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {studentsLoading ? (
            <div className="p-1.5 space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="text-center py-10 px-4">
              <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-medium text-slate-500">
                No GPS-enabled students found
              </p>
            </div>
          ) : (
            filteredStudents.map((s) => {
              const isAct = selected?.student_id === s.student_id;
              return (
                <button
                  key={s.student_id}
                  type="button"
                  onClick={() => {
                    setSelected(s);
                    fetchHistoryFor(s, date);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-3 ${
                    isAct
                      ? "bg-orange-50/90 border-[#f86730] shadow-sm"
                      : "bg-white border-transparent hover:bg-slate-50 hover:border-slate-200"
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                      isAct
                        ? "bg-[#f86730] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {`${s.first_name?.[0] || ""}${s.last_name?.[0] || ""}`.toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {s.first_name} {s.last_name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      <span className="font-medium text-slate-700">{s.vehicle_number}</span>
                      {s.route_name ? ` · ${s.route_name}` : ""}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Reload CTA */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/60">
          <button
            type="button"
            onClick={() => fetchHistoryFor(selected, date)}
            disabled={!selected || !date || loading}
            className="w-full py-2.5 px-4 bg-[#f86730] hover:bg-[#e0521c] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold rounded-xl transition flex items-center justify-center gap-2 shadow-sm"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <History className="w-4 h-4" />
            )}
            {loading ? "Loading History..." : "Load Journey History"}
          </button>
        </div>
      </aside>

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col gap-3 overflow-hidden">
        {error && (
          <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex-shrink-0 shadow-sm">
            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
            <p className="text-xs sm:text-sm text-red-700 flex-1 font-medium">{error}</p>
            <button
              type="button"
              onClick={() => setError(null)}
              className="p-1 hover:bg-red-100 rounded-lg"
            >
              <X className="w-4 h-4 text-red-500" />
            </button>
          </div>
        )}

        {/* KPI Cards Strip */}
        {hasLoaded && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-shrink-0">
            {[
              { Icon: Navigation, label: "GPS Points", val: validPoints.length },
              { Icon: Gauge, label: "Avg Speed", val: `${avgSpeed} km/h` },
              { Icon: MapPin, label: "Distance", val: `${totalDist.toFixed(2)} km` },
              { Icon: Bus, label: "Vehicle", val: selected?.vehicle_number || "—" },
            ].map((stat) => {
              const StatIcon = stat.Icon;
              return (
                <div
                  key={stat.label}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-3 flex items-center gap-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#f86730] flex items-center justify-center flex-shrink-0">
                    <StatIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {stat.label}
                    </p>
                    <p className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
                      {stat.val}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Map Card */}
        <div className="flex-1 min-h-[280px] bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden relative">
          <MapContainer
            center={[20.5937, 78.9629]}
            zoom={5}
            style={{ height: "100%", width: "100%", minHeight: "280px" }}
          >
            <MapResizeHandler />
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              maxZoom={19}
            />
            {(positions.length > 0 || focusedPoint) && (
              <MapFitBounds
                positions={positions}
                focusedPoint={focusedPoint}
                fitTrigger={fitTrigger}
              />
            )}
            {positions.length > 1 && (
              <Polyline positions={positions} color="#f86730" weight={4} opacity={0.85} />
            )}
            {positions.length > 0 && (
              <>
                <Marker position={positions[0]} icon={startIcon}>
                  <Popup>
                    <p className="font-semibold text-emerald-700 text-sm">Journey Start</p>
                    <p className="text-xs text-slate-500">{fmtTime(validPoints[0]?.created_at)}</p>
                  </Popup>
                </Marker>
                <Marker position={positions[positions.length - 1]} icon={endIcon}>
                  <Popup>
                    <p className="font-semibold text-red-600 text-sm">Journey End</p>
                    <p className="text-xs text-slate-500">
                      {fmtTime(validPoints[validPoints.length - 1]?.created_at)}
                    </p>
                  </Popup>
                </Marker>
              </>
            )}
            {focusedPoint && (
              <Marker position={focusedPoint} icon={focusIcon}>
                <Popup>
                  <p className="font-semibold text-[#f86730] text-sm">
                    Point #{selectedPointIndex + 1} · {fmtTime(validPoints[selectedPointIndex]?.created_at)}
                  </p>
                  <p className="text-xs text-slate-600">
                    Speed: {validPoints[selectedPointIndex]?.speed ?? 0} km/h
                  </p>
                </Popup>
              </Marker>
            )}
          </MapContainer>

          {/* Top-right Fit Route button */}
          {positions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelectedPointIndex(null);
                setFitTrigger((t) => t + 1);
              }}
              title="Fit entire route"
              className="absolute top-3 right-3 z-[1000] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#0F172A] shadow-md hover:border-[#f86730] hover:text-[#f86730] transition flex items-center gap-1.5"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Fit Route
            </button>
          )}

          {/* Non-blocking status pills */}
          {!selected && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[500] pointer-events-none max-w-[92%]">
              <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#f86730] flex items-center justify-center flex-shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">Select a Student & Date</p>
                  <p className="text-xs text-slate-500">
                    Pick a student from the left list to replay their route history
                  </p>
                </div>
              </div>
            </div>
          )}

          {selected && loading && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[500] pointer-events-none">
              <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-4 py-2.5 shadow-lg flex items-center gap-2.5">
                <RefreshCw className="w-4 h-4 animate-spin text-[#f86730]" />
                <span className="text-xs font-semibold text-[#0F172A]">
                  Loading {selected.vehicle_number} journey...
                </span>
              </div>
            </div>
          )}

          {selected && hasLoaded && !loading && validPoints.length === 0 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[500] pointer-events-none max-w-[92%]">
              <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">No Journey Data Found</p>
                  <p className="text-xs text-slate-500">
                    No GPS logs recorded for {selected.vehicle_number} on {date}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Interactive Journey Timeline Card */}
        {hasLoaded && validPoints.length > 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex-shrink-0">
            <button
              type="button"
              onClick={() => setTimelineOpen((o) => !o)}
              className="w-full px-4 py-2.5 border-b border-slate-100 flex items-center gap-2 hover:bg-slate-50 transition"
            >
              <Clock className="w-4 h-4 text-[#f86730]" />
              <span className="text-xs sm:text-sm font-semibold text-[#0F172A]">
                Journey Timeline
              </span>
              <span className="hidden sm:inline text-xs text-slate-400">
                · Click any row to focus point on map
              </span>
              <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {validPoints.length} points
                </span>
                {timelineOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronUp className="w-4 h-4" />
                )}
              </span>
            </button>

            {timelineOpen && (
              <div className="max-h-36 overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 sticky top-0 border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-2 text-left font-semibold w-14">#</th>
                      <th className="px-3 py-2 text-left font-semibold w-28">Time</th>
                      <th className="px-3 py-2 text-left font-semibold">Coordinates</th>
                      <th className="px-3 py-2 text-center font-semibold w-24">State</th>
                      <th className="px-4 py-2 text-right font-semibold w-24">Speed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {validPoints.map((pt, i) => {
                      const isFocused = selectedPointIndex === i;
                      const spd = Number(pt.speed || 0);
                      const isStart = i === 0;
                      const isEnd = i === validPoints.length - 1;
                      const badge = isStart
                        ? { text: "Start", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
                        : isEnd
                        ? { text: "End", cls: "bg-red-50 text-red-700 border-red-200" }
                        : spd > 0
                        ? { text: "Moving", cls: "bg-blue-50 text-blue-700 border-blue-200" }
                        : { text: "Idle", cls: "bg-slate-100 text-slate-600 border-slate-200" };

                      return (
                        <tr
                          key={i}
                          onClick={() => setSelectedPointIndex(i)}
                          className={`cursor-pointer transition ${
                            isFocused ? "bg-orange-50/90" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-4 py-2 font-mono text-slate-400">
                            {String(i + 1).padStart(2, "0")}
                          </td>
                          <td className="px-3 py-2 font-mono font-medium text-[#0F172A] whitespace-nowrap">
                            {fmtTime(pt.created_at)}
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600">
                            {Number(pt.latitude).toFixed(5)}, {Number(pt.longitude).toFixed(5)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.cls}`}
                            >
                              {badge.text}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right font-semibold text-[#0F172A] whitespace-nowrap">
                            {spd} km/h
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TransportHistory;
