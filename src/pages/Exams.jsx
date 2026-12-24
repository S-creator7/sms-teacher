import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getTeacherExams, getExamResultsList } from "../Utility/examApi";
import { getTeacherClassrooms } from "../Utility/dashboardApi";

function parseExamDateParts(dt) {
  if (!dt) return null;
  const s = String(dt).trim();
  const dmy = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dmy) {
    return { year: Number(dmy[3]), month: Number(dmy[2]) - 1, day: Number(dmy[1]) };
  }
  const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) {
    return { year: Number(ymd[1]), month: Number(ymd[2]) - 1, day: Number(ymd[3]) };
  }
  const parsed = new Date(s);
  if (isNaN(parsed)) return null;
  return { year: parsed.getFullYear(), month: parsed.getMonth(), day: parsed.getDate() };
}

function parseTimeParts(timeStr, fallback = { h: 23, m: 59, s: 59 }) {
  if (!timeStr) return fallback;
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return fallback;
  return { h: Number(m[1]), m: Number(m[2]), s: Number(m[3] || 0) };
}

function buildExamDateTime(dateStr, timeStr, fallbackTime) {
  const dp = parseExamDateParts(dateStr);
  if (!dp) return null;
  const tp = parseTimeParts(timeStr, fallbackTime);
  const d = new Date(dp.year, dp.month, dp.day, tp.h, tp.m, tp.s, 0);
  return isNaN(d) ? null : d;
}

function getExamTimingStatus(exam, nowMs) {
  const startDt = buildExamDateTime(exam?.exam_date, exam?.start_time, { h: 0, m: 0, s: 0 });
  const endDt = buildExamDateTime(exam?.exam_date, exam?.end_time, { h: 23, m: 59, s: 59 });
  if (!endDt) {
    return { isPast: false, isOngoing: false, sortMs: startDt ? startDt.getTime() : 0 };
  }
  const endMs = endDt.getTime();
  const startMs = startDt ? startDt.getTime() : endMs;
  const isPast = nowMs >= endMs;
  const isOngoing = !isPast && nowMs >= startMs;
  return { isPast, isOngoing, sortMs: startMs };
}

function formatDate(dt) {
  if (!dt) return "-";
  const dp = parseExamDateParts(dt);
  if (!dp) return String(dt);
  const dd = String(dp.day).padStart(2, "0");
  const mm = String(dp.month + 1).padStart(2, "0");
  return `${dd}-${mm}-${dp.year}`;
}

function formatTime12h(timeStr) {
  if (!timeStr) return "";
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(timeStr);
  const h24 = Number(m[1]);
  const min = m[2];
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${min} ${period}`;
}

function formatTimeRange(startTime, endTime) {
  const start = formatTime12h(startTime);
  const end = formatTime12h(endTime);
  if (start && end) return `${start} – ${end}`;
  return start || end || "";
}

function mapExamRow(r) {
  return {
    scheduler_id: r.scheduler_id,
    exam_id: r.exam_id,
    exam_name: r.exam_name || "Exam",
    exam_type: r.exam_type || "-",
    subject_id: r.subject_id,
    subject_name: r.subject_name || "-",
    classroom_id: r.classroom_id,
    class_name: r.class_name || "-",
    section_name: r.section_name || "-",
    exam_date: r.exam_date,
    start_time: r.start_time,
    end_time: r.end_time,
    total_marks: r.total_marks,
    pass_marks: r.pass_marks,
    room_number: r.room_number,
    session_name: r.session_name,
  };
}

export default function Exams() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [items, setItems] = useState([]);
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [classOptions, setClassOptions] = useState([]);
  const [sectionOptions, setSectionOptions] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedClassroom, setSelectedClassroom] = useState("");
  const [range, setRange] = useState("upcoming");
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [schedWithResults, setSchedWithResults] = useState(new Set());

  const { paginatedItems, pagination } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const classClassroomIds =
      selectedClassId && !selectedClassroom && sectionOptions.length > 0
        ? new Set(sectionOptions.map((s) => String(s.value)))
        : null;

    const matched = [];
    for (const e of items) {
      const timing = getExamTimingStatus(e, nowMs);
      if (range === "upcoming" && timing.isPast) continue;
      if (range === "past" && !timing.isPast) continue;

      if (selectedClassroom && String(e.classroom_id) !== String(selectedClassroom)) continue;
      if (classClassroomIds && !classClassroomIds.has(String(e.classroom_id))) continue;

      if (q) {
        const hay = `${e.exam_name || ""} ${e.subject_name || ""} ${e.class_name || ""} ${e.section_name || ""}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      matched.push({ ...e, _timing: timing });
    }

    matched.sort((a, b) =>
      range === "past"
        ? b._timing.sortMs - a._timing.sortMs
        : a._timing.sortMs - b._timing.sortMs
    );

    const total = matched.length;
    const total_pages = Math.max(1, Math.ceil(total / limit));
    const currentPage = Math.min(Math.max(1, page), total_pages);
    const startIdx = (currentPage - 1) * limit;

    return {
      paginatedItems: matched.slice(startIdx, startIdx + limit),
      pagination: { page: currentPage, total_pages, total, limit },
    };
  }, [items, search, selectedClassId, selectedClassroom, sectionOptions, range, nowMs, page, limit]);

  async function fetchAllByFilter(filterValue, classroomId) {
    const collected = [];
    const batchLimit = 50;
    let p = 1;
    let totalPages = 1;
    do {
      const params = {
        page: p,
        limit: batchLimit,
        filter: filterValue,
        ...(classroomId ? { classroom_id: Number(classroomId) } : {}),
      };
      const res = await getTeacherExams(params);
      const list = Array.isArray(res?.resources?.data?.exams)
        ? res.resources.data.exams
        : [];
      collected.push(...list);
      const pg = res?.resources?.data?.pagination;
      totalPages = Math.max(1, Number(pg?.total_pages || 1));
      p += 1;
    } while (p <= totalPages && p <= 20);
    return collected;
  }

  async function load() {
    try {
      setLoading(true);
      setError("");
      setNowMs(Date.now());
      const [upcomingList, pastList] = await Promise.all([
        fetchAllByFilter("upcoming", selectedClassroom),
        fetchAllByFilter("past", selectedClassroom),
      ]);
      const deduped = new Map();
      for (const r of [...upcomingList, ...pastList]) {
        if (r?.scheduler_id != null && !deduped.has(r.scheduler_id)) {
          deduped.set(r.scheduler_id, mapExamRow(r));
        }
      }
      setItems(Array.from(deduped.values()));
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load exams");
    } finally {
      setLoading(false);
    }
  }

  // Load which scheduler_ids already have any results (for past exams banner/button)
  async function loadResultsPresence() {
    try {
      const limitR = 100; let p = 1; let totalPages = 1; const s = new Set();
      do {
        const r = await getExamResultsList({ page: p, limit: limitR });
        const list = Array.isArray(r?.resources?.data) ? r.resources.data : [];
        for (const row of list) if (row?.scheduler_id != null) s.add(Number(row.scheduler_id));
        const pg = r?.resources?.pagination; totalPages = Math.max(1, Number(pg?.total_pages || 1)); p += 1;
      } while (p <= totalPages && p <= 5);
      setSchedWithResults(s);
    } catch (_) {
      setSchedWithResults(new Set());
    }
  }

  useEffect(() => {
    setPage(1);
    load();
    loadResultsPresence();
  }, [selectedClassroom]);

  useEffect(() => {
    setPage(1);
    setNowMs(Date.now());
    if (range === "past") loadResultsPresence();
  }, [range]);

  useEffect(() => {
    setPage(1);
  }, [search, selectedClassId]);

  // Load class/section options for filters (from teacher/classrooms)
  useEffect(() => {
    (async () => {
      try {
        const res = await getTeacherClassrooms();
        const raw = Array.isArray(res?.resources?.data) ? res.resources.data : [];
        const classMap = new Map(); // key: class_id
        const sectionsByClassId = {}; // class_id -> [{ classroom_id, section_name }]
        raw.forEach((c) => {
          if (c.class_id != null) {
            classMap.set(String(c.class_id), { class_id: c.class_id, class_name: c.class_name });
            const secs = Array.isArray(c.sections) ? c.sections : [];
            if (!sectionsByClassId[c.class_id]) sectionsByClassId[c.class_id] = [];
            secs.forEach((s) => sectionsByClassId[c.class_id].push({ classroom_id: s.classroom_id, section_name: s.section_name }));
          }
        });
        setClassOptions(Array.from(classMap.values()).map(x => ({ value: x.class_id, label: x.class_name })));
        Exams._sectionsByClassId = sectionsByClassId;
      } catch (e) {
        // ignore filter options failure
      }
    })();
  }, []);

  // Update section options when class changes
  useEffect(() => {
    const map = Exams._sectionsByClassId || {};
    const arr = map[selectedClassId] || [];
    setSectionOptions(arr.map((s) => ({ value: s.classroom_id, label: `Sec ${s.section_name}` })));
    setSelectedClassroom("");
  }, [selectedClassId]);

  return (
    <div className="p-3 sm:p-4 md:p-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">Exams</h1>
            <p className="text-xs text-gray-600">All scheduled exams assigned to you</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-1 focus:ring-[#f86730] focus:border-[#f86730] outline-none"
            >
              <option value="">All Classes</option>
              {classOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select
              value={selectedClassroom}
              onChange={(e) => setSelectedClassroom(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
              disabled={!selectedClassId}
            >
              <option value="">All Sections</option>
              {sectionOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
            >
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
            </select>
            <input
              placeholder="Search exam, subject, class"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-64 focus:ring-1 focus:ring-[#f86730] focus:border-[#f86730] outline-none"
            />
            <button onClick={() => { setPage(1); load(); loadResultsPresence(); }} className="px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-sm font-medium transition-all duration-200 shadow-sm" disabled={loading}>
              Refresh
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {error && (
            <div className="mb-3 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-[#0F172A]/5 text-[#0F172A]">
                <tr>
                  <th className="text-left px-3 py-2">Exam</th>
                  <th className="text-left px-3 py-2">Subject</th>
                  <th className="text-left px-3 py-2">Class</th>
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-left px-3 py-2 hidden sm:table-cell">Max</th>
                  <th className="text-left px-3 py-2 hidden sm:table-cell">Pass</th>
                  <th className="text-left px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  [...Array(8)].map((_, i) => (
                    <tr key={i} className="animate-pulse odd:bg-white even:bg-gray-50">
                      <td className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                      <td className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                      <td className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                      <td className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                      <td className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                      <td className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                      <td className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                    </tr>
                  ))
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-gray-500 text-sm">No exams found</td>
                  </tr>
                ) : (
                  paginatedItems.map((e) => {
                    const timeRange = formatTimeRange(e.start_time, e.end_time);
                    const showMarkActions = range === "past" || e._timing?.isPast;
                    return (
                    <tr key={e.scheduler_id} className="hover:bg-[#f86730]/5 odd:bg-white even:bg-gray-50 transition-colors">
                      <td className="px-3 py-2 font-semibold text-[#0F172A]">{e.exam_name}</td>
                      <td className="px-3 py-2">{e.subject_name}</td>
                      <td className="px-3 py-2">{e.class_name} • {e.section_name}</td>
                      <td className="px-3 py-2">
                        <div>{formatDate(e.exam_date)}</div>
                        {timeRange && <div className="text-xs text-gray-500">{timeRange}</div>}
                      </td>
                      <td className="px-3 py-2 hidden sm:table-cell">{e.total_marks ?? '-'}</td>
                      <td className="px-3 py-2 hidden sm:table-cell">{e.pass_marks ?? '-'}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-2 items-center">
                          {showMarkActions ? (
                            <>
                              <Link to={`/results/${e.scheduler_id}`} className="px-3 py-2 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-xs font-medium transition-all">
                                View Results
                              </Link>
                              {(() => {
                                const hasResults = schedWithResults.has(Number(e.scheduler_id));
                                const baseCls = hasResults
                                  ? 'bg-green-600 hover:bg-green-700 border-green-600'
                                  : 'bg-[#f86730] hover:bg-[#e55a29] border-[#f86730]';
                                return (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigate(`/exams/${e.scheduler_id}/entry`, {
                                        state: {
                                          scheduler_id: e.scheduler_id,
                                          exam_id: e.exam_id,
                                          subject_id: e.subject_id,
                                          classroom_id: e.classroom_id,
                                          exam_name: e.exam_name,
                                          subject_name: e.subject_name,
                                          class_name: e.class_name,
                                          section_name: e.section_name,
                                          total_marks: e.total_marks,
                                          pass_marks: e.pass_marks,
                                          exam_date: e.exam_date,
                                        }
                                      });
                                    }}
                                   className={`w-40 h-9 rounded-lg text-white border text-sm font-medium transition-all duration-200 flex items-center justify-center whitespace-nowrap ${baseCls}`}
                                  >
                                    {hasResults ? 'Marks Assigned' : 'Assign Marks'}
                                  </button>
                                );
                              })()}
                            </>
                          ) : (
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                                e._timing?.isOngoing
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {e._timing?.isOngoing ? "In Progress" : "Scheduled"}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm">
            <div className="text-gray-600">Page {pagination.page} of {pagination.total_pages} • Total {pagination.total}</div>
            <div className="flex gap-2">
              <button
                className="px-4 py-2 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-sm font-medium transition-all disabled:opacity-50"
                disabled={loading || pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Prev
              </button>
              <button
                className="px-3 py-1.5 rounded-lg border text-sm disabled:opacity-50"
                disabled={loading || pagination.page >= pagination.total_pages}
                onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
