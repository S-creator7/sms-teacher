import React, { useMemo, useState } from "react";
import {
  Search,
  Bus,
  MapPin,
  Clock,
  Signal,
  Route,
  BookOpen,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "gps", label: "GPS Active" },
  { key: "no_gps", label: "No GPS" },
];

const TransportStudents = ({
  students = [],
  loading = false,
  error = null,
  onRetry,
  onSelectStudent,
  onViewHistory,
}) => {
  const [search, setSearch] = useState("");
  const [gpsFilter, setGpsFilter] = useState("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const hasGps = Boolean(s.imei);
      if (gpsFilter === "gps" && !hasGps) return false;
      if (gpsFilter === "no_gps" && hasGps) return false;
      if (!q) return true;
      const fullName = `${s.first_name || ""} ${s.middle_name || ""} ${s.last_name || ""}`.toLowerCase();
      return (
        fullName.includes(q) ||
        s.admission_number?.toLowerCase().includes(q) ||
        s.vehicle_number?.toLowerCase().includes(q) ||
        s.route_name?.toLowerCase().includes(q) ||
        s.class_name?.toLowerCase().includes(q) ||
        s.imei?.toLowerCase().includes(q)
      );
    });
  }, [students, search, gpsFilter]);

  const getInitials = (s) =>
    `${s.first_name?.[0] || ""}${s.last_name?.[0] || ""}`.toUpperCase() || "?";

  const gpsCount = students.filter((s) => Boolean(s.imei)).length;
  const noGpsCount = students.length - gpsCount;

  return (
    <div className="p-4 md:p-6 bg-[#F8FAFC] flex-1">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Search & Filter Toolbar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search student, admission no., class, bus plate, or route..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#f86730]/25 focus:border-[#f86730] transition"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {FILTERS.map((f) => {
              const count =
                f.key === "all" ? students.length : f.key === "gps" ? gpsCount : noGpsCount;
              const active = gpsFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setGpsFilter(f.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                    active
                      ? "bg-[#f86730] text-white border-[#f86730] shadow-sm"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {f.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
              <p className="text-sm text-red-700 font-medium">{error}</p>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-red-700 border border-red-200 rounded-xl text-xs font-medium hover:bg-red-100 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm animate-pulse space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-slate-200 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-slate-200 rounded w-3/4" />
                    <div className="h-3 bg-slate-100 rounded w-1/2" />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-3 bg-slate-100 rounded" />
                  <div className="h-3 bg-slate-100 rounded w-5/6" />
                </div>
                <div className="h-9 bg-slate-100 rounded-xl" />
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && filtered.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center shadow-sm">
            <div className="w-16 h-16 bg-orange-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Bus className="w-8 h-8 text-[#f86730]" />
            </div>
            <h3 className="text-base font-semibold text-[#0F172A] mb-1">
              {search || gpsFilter !== "all"
                ? "No matching students found"
                : "No students with transport"}
            </h3>
            <p className="text-sm text-[#64748B] max-w-sm mx-auto">
              {search || gpsFilter !== "all"
                ? "Try clearing your search or changing the GPS status filter."
                : "Students in your classrooms with assigned transport routes will appear here."}
            </p>
          </div>
        )}

        {/* Student Transport Cards */}
        {!loading && filtered.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((student) => {
              const hasGps = Boolean(student.imei);
              return (
                <div
                  key={student.student_id}
                  className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-[#f86730]/40 transition-all flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    {/* Card Header */}
                    <div className="p-4 border-b border-slate-100 flex items-center gap-3">
                      <div className="w-11 h-11 bg-gradient-to-br from-[#f86730] to-[#e0521c] rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-sm">
                        {getInitials(student)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-[#0F172A] truncate">
                          {[student.first_name, student.middle_name, student.last_name]
                            .filter(Boolean)
                            .join(" ")}
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5 truncate">
                          {student.admission_number ? `ADM: ${student.admission_number}` : `ID #${student.student_id}`}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border flex-shrink-0 ${
                          hasGps
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            hasGps ? "bg-emerald-500" : "bg-amber-500"
                          }`}
                        />
                        {hasGps ? "GPS Active" : "No GPS"}
                      </span>
                    </div>

                    {/* Card Details */}
                    <div className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2 text-slate-600">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <BookOpen className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" />
                          <span className="font-medium text-[#0F172A] truncate">
                            {student.class_name || "Class"}
                            {student.section_name ? ` - ${student.section_name}` : ""}
                          </span>
                        </span>
                        {student.roll_number && (
                          <span className="text-slate-400 font-medium flex-shrink-0">
                            Roll #{student.roll_number}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-slate-600">
                        <Bus className="w-3.5 h-3.5 text-[#f86730] flex-shrink-0" />
                        <span className="font-semibold text-[#0F172A]">
                          {student.vehicle_number || "Unassigned Vehicle"}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-slate-600">
                        <Route className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        <span className="truncate">{student.route_name || "—"}</span>
                      </div>

                      <div className="flex items-center gap-2 text-slate-500">
                        <Signal className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="font-mono truncate">
                          {student.imei || "GPS device not attached"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 bg-slate-50/50 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!hasGps}
                      onClick={() => onSelectStudent?.(student)}
                      className="py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-[#f86730] text-white hover:bg-[#e0521c] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition shadow-sm"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Track Live
                    </button>
                    <button
                      type="button"
                      disabled={!hasGps}
                      onClick={() => onViewHistory?.(student)}
                      className="py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 bg-white text-[#0F172A] border border-slate-200 hover:bg-slate-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed transition"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      History
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TransportStudents;
