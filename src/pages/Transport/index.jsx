import React, { useState, useEffect, useCallback } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { Bus, Users, MapPin, Clock, RefreshCw } from "lucide-react";
import { getStudentsTracking } from "../../Utility/transportApi";
import TransportStudents from "./TransportStudents";
import TransportLiveTracking from "./TransportLiveTracking";
import TransportHistory from "./TransportHistory";

const TABS = [
  { id: "students", label: "Students Tracking", mobileLabel: "Students", Icon: Users, path: "/transport/students" },
  { id: "live", label: "Live Tracking", mobileLabel: "Live", Icon: MapPin, path: "/transport/live" },
  { id: "history", label: "History", mobileLabel: "History", Icon: Clock, path: "/transport/history" },
];

const Transport = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [preSelected, setPreSelected] = useState(null);
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState(null);

  const loadStudents = useCallback(async () => {
    setStudentsLoading(true);
    setStudentsError(null);
    try {
      const res = await getStudentsTracking();
      const data = res?.resources?.data || res?.data || [];
      setStudents(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch students tracking:", err);
      setStudentsError(err?.response?.data?.message || "Failed to load students tracking info.");
    } finally {
      setStudentsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const activeTab =
    TABS.find((t) => location.pathname.startsWith(t.path))?.id || "students";

  const handleTrackLive = (student) => {
    setPreSelected(student);
    navigate("/transport/live");
  };

  const handleViewHistory = (student) => {
    setPreSelected(student);
    navigate("/transport/history");
  };

  const gpsReadyCount = students.filter((s) => Boolean(s.imei)).length;

  return (
    <div className="flex flex-col h-[calc(100vh-56px)] min-h-[580px] bg-[#F8FAFC]">
      {/* Unified Transport Header & Tabs */}
      <div className="bg-white border-b border-slate-200 px-4 md:px-6 pt-4 pb-0 flex-shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#f86730] rounded-xl flex items-center justify-center shadow-sm flex-shrink-0">
              <Bus className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] leading-tight">
                Transport Management
              </h1>
              <p className="text-xs text-[#64748B] mt-0.5">
                Monitor student buses, live GPS tracking, and route history
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
              <Users className="w-3.5 h-3.5 text-[#f86730]" />
              {students.length} Student{students.length === 1 ? "" : "s"}
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {gpsReadyCount} GPS Active
            </span>
            <button
              type="button"
              onClick={loadStudents}
              disabled={studentsLoading}
              title="Refresh transport data"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-60 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${studentsLoading ? "animate-spin text-[#f86730]" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map((tab) => {
            const TabIcon = tab.Icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.path)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-xl border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? "border-[#f86730] text-[#f86730] bg-orange-50/60"
                    : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                }`}
              >
                <TabIcon className="w-4 h-4" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content Area */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">
        <Routes>
          <Route
            index
            element={
              <TransportStudents
                students={students}
                loading={studentsLoading}
                error={studentsError}
                onRetry={loadStudents}
                onSelectStudent={handleTrackLive}
                onViewHistory={handleViewHistory}
              />
            }
          />
          <Route
            path="students"
            element={
              <TransportStudents
                students={students}
                loading={studentsLoading}
                error={studentsError}
                onRetry={loadStudents}
                onSelectStudent={handleTrackLive}
                onViewHistory={handleViewHistory}
              />
            }
          />
          <Route
            path="live"
            element={
              <TransportLiveTracking
                students={students}
                studentsLoading={studentsLoading}
                preSelected={preSelected}
                key={preSelected?.student_id || "live-default"}
              />
            }
          />
          <Route
            path="history"
            element={
              <TransportHistory
                students={students}
                studentsLoading={studentsLoading}
                preSelected={preSelected}
                key={preSelected?.student_id || "history-default"}
              />
            }
          />
        </Routes>
      </div>
    </div>
  );
};

export default Transport;
