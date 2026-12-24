import { useEffect, useMemo, useRef, useState } from "react";
import { LuDownload, LuExternalLink, LuRefreshCw } from "react-icons/lu";
import { reportPreview, reportGenerate, reportList } from "../Utility/reportApi";
import { getTeacherClassrooms, getClassroomStudents } from "../Utility/assignmentApi";
import { getTeacherExams } from "../Utility/examApi";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

function resolvePdfUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const clean = String(path).replace(/^\/+/, "");
  return API_BASE ? `${API_BASE}/${clean}` : `/${clean}`;
}

function formatDate(dt) {
  if (!dt) return "";
  const d = new Date(dt);
  return Number.isNaN(d.getTime()) ? String(dt) : d.toLocaleDateString();
}

function formatDateTimeParts(dt) {
  if (!dt) return null;
  const normalized =
    typeof dt === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(dt)
      ? dt.replace(" ", "T")
      : dt;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return { date: String(dt), time: "" };
  return {
    date: d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
  };
}

export default function Reports() {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generatingAction, setGeneratingAction] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [downloadingId, setDownloadingId] = useState(null);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [classrooms, setClassrooms] = useState([]);
  const [schedulers, setSchedulers] = useState([]);
  const [students, setStudents] = useState([]);

  const [classroomId, setClassroomId] = useState("");
  const [selectedSchedulerIds, setSelectedSchedulerIds] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [schedSearch, setSchedSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [termLabel, setTermLabel] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [reportDate, setReportDate] = useState("");
  const [publish, setPublish] = useState(false);
  const [promote, setPromote] = useState(false);

  const [listClassroomId, setListClassroomId] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [builderOpen, setBuilderOpen] = useState(true);
  const listRequestRef = useRef(0);

  const [previewRows, setPreviewRows] = useState([]);
  const [listRows, setListRows] = useState([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [pagination, setPagination] = useState({ current_page: 1, total_pages: 1, total_records: 0, limit: 10 });

  // Load teacher classrooms on mount
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await getTeacherClassrooms();
        const data = Array.isArray(res?.resources?.data)
          ? res.resources.data
          : Array.isArray(res?.data)
            ? res.data
            : [];
        const flat = [];
        data.forEach((cls) => {
          if (Array.isArray(cls?.sections) && cls.sections.length > 0) {
            cls.sections.forEach((sec) => {
              flat.push({
                classroom_id: sec.classroom_id,
                class_name: cls.class_name || "",
                section_name: sec.section_name || "",
              });
            });
          } else if (cls?.classroom_id != null) {
            flat.push({
              classroom_id: cls.classroom_id,
              class_name: cls.class_name || "",
              section_name: cls.section_name || "",
            });
          }
        });
        if (mounted) setClassrooms(flat);
      } catch (e) {
        if (mounted) {
          setError(e?.response?.data?.message || e.message || "Failed to load classrooms");
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Load exam schedulers & students when classroom changes
  useEffect(() => {
    setSelectedSchedulerIds([]);
    setSelectedStudentIds([]);
    setSchedSearch("");
    setStudentSearch("");
    setPreviewRows([]);

    if (!classroomId) {
      setSchedulers([]);
      setStudents([]);
      return;
    }

    let mounted = true;
    (async () => {
      try {
        setOptionsLoading(true);
        const cid = Number(classroomId);
        const [pastRes, upcomingRes, studentsRes] = await Promise.allSettled([
          getTeacherExams({ classroom_id: cid, filter: "past", page: 1, limit: 100 }),
          getTeacherExams({ classroom_id: cid, filter: "upcoming", page: 1, limit: 100 }),
          getClassroomStudents(cid),
        ]);

        const examMap = new Map();
        const collectExams = (settled, tag) => {
          if (settled.status !== "fulfilled") return;
          const list = Array.isArray(settled.value?.resources?.data?.exams)
            ? settled.value.resources.data.exams
            : [];
          list.forEach((ex) => {
            if (ex?.scheduler_id == null) return;
            if (ex.classroom_id != null && Number(ex.classroom_id) !== cid) return;
            if (!examMap.has(ex.scheduler_id)) {
              examMap.set(ex.scheduler_id, { ...ex, _tag: tag });
            }
          });
        };
        collectExams(pastRes, "Past");
        collectExams(upcomingRes, "Upcoming");

        let studentArr = [];
        if (studentsRes.status === "fulfilled") {
          const val = studentsRes.value;
          studentArr = Array.isArray(val?.resources?.data)
            ? val.resources.data
            : Array.isArray(val?.data)
              ? val.data
              : [];
        }

        if (!mounted) return;
        setSchedulers(Array.from(examMap.values()));
        setStudents(studentArr);
      } finally {
        if (mounted) setOptionsLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [classroomId]);

  const filteredSchedulers = useMemo(() => {
    const q = schedSearch.trim().toLowerCase();
    if (!q) return schedulers;
    return schedulers.filter((s) =>
      `${s.exam_name || ""} ${s.subject_name || ""} ${s.exam_type || ""} ${formatDate(s.exam_date)}`
        .toLowerCase()
        .includes(q)
    );
  }, [schedulers, schedSearch]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((st) => {
      const fullName = st.student_name || [st.first_name, st.middle_name, st.last_name].filter(Boolean).join(" ");
      return `${fullName} ${st.roll_number || st.roll_no || ""}`.toLowerCase().includes(q);
    });
  }, [students, studentSearch]);

  function toggleScheduler(id) {
    const numId = Number(id);
    setSelectedSchedulerIds((prev) =>
      prev.includes(numId) ? prev.filter((x) => x !== numId) : [...prev, numId]
    );
  }

  function toggleStudent(id) {
    const numId = Number(id);
    setSelectedStudentIds((prev) =>
      prev.includes(numId) ? prev.filter((x) => x !== numId) : [...prev, numId]
    );
  }

  function validateForm() {
    if (!classroomId) {
      setError("Please select a classroom.");
      return false;
    }
    if (selectedSchedulerIds.length === 0) {
      setError("Please select at least one exam schedule.");
      return false;
    }
    return true;
  }

  async function doPreview() {
    setError("");
    setSuccess("");
    if (!validateForm()) return;
    try {
      setSubmitting(true);
      setGeneratingAction("preview");
      const body = {
        classroom_id: Number(classroomId),
        scheduler_ids: selectedSchedulerIds,
        ...(selectedStudentIds.length > 0 ? { student_ids: selectedStudentIds } : {}),
        ...(termLabel.trim() ? { term_label: termLabel.trim() } : {}),
      };
      const res = await reportPreview(body);
      const list = Array.isArray(res?.resources?.data) ? res.resources.data : [];
      setPreviewRows(list);
      if (list.length === 0) {
        setSuccess("Preview completed — no matching report rows found.");
      }
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Preview failed");
    } finally {
      setSubmitting(false);
      setGeneratingAction("");
    }
  }

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  async function doGenerate() {
    setError("");
    setSuccess("");
    if (cooldownSeconds > 0) {
      setError(`Please wait ${cooldownSeconds}s before generating reports again.`);
      return;
    }
    if (!validateForm()) return;

    const uniqueSchedulerIds = [...new Set(selectedSchedulerIds.map(Number).filter(Boolean))];
    const uniqueStudentIds = [...new Set(selectedStudentIds.map(Number).filter(Boolean))];
    if (uniqueSchedulerIds.length > 20) {
      setError("Maximum 20 exam schedules allowed per request.");
      return;
    }
    if (uniqueStudentIds.length > 50) {
      setError("Maximum 50 students allowed per report generation request.");
      return;
    }

    try {
      setSubmitting(true);
      setGeneratingAction("generate");
      const body = {
        classroom_id: Number(classroomId),
        scheduler_ids: uniqueSchedulerIds,
        ...(uniqueStudentIds.length > 0 ? { student_ids: uniqueStudentIds } : {}),
        ...(termLabel.trim() ? { term_label: termLabel.trim() } : {}),
        ...(templateId.trim() ? { template_id: templateId.trim() } : {}),
        ...(reportDate ? { report_date: reportDate } : {}),
        publish: Boolean(publish),
        promote: Boolean(promote),
      };
      const genRes = await reportGenerate(body);
      if (genRes?.status === false) {
        setError(genRes?.message || "Generate failed");
        return;
      }
      const genList = Array.isArray(genRes?.resources?.data) ? genRes.resources.data : [];
      const countText = genList.length > 0 ? `${genList.length} report(s)` : "Reports";
      const targetText =
        selectedStudentIds.length > 0
          ? `for ${selectedStudentIds.length} selected student(s)`
          : "for all students in the classroom (no specific students selected)";
      setSuccess(`${countText} generated successfully ${targetText}.`);
      await loadList(1, listClassroomId, listSearch);
      setPage(1);
    } catch (e) {
      const status = e?.response?.status;
      const msg = e?.response?.data?.message || e.message || "Generate failed";
      if (status === 429) {
        const retryAfter = parseInt(e?.response?.headers?.["retry-after"], 10) || 60;
        setCooldownSeconds(retryAfter);
        setError(msg);
      } else if (status === 409) {
        setError(msg || "Report generation is already in progress for this classroom and term.");
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
      setGeneratingAction("");
    }
  }

  async function handleDownloadPdf(report) {
    const url = resolvePdfUrl(report?.pdf_path);
    if (!url) return;
    setDownloadingId(report.report_id);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch PDF");
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      const safeName = (report.student_name || `report_${report.report_id}`)
        .replace(/[^a-z0-9_-]+/gi, "_")
        .replace(/^_+|_+$/g, "");
      a.download = `${safeName}_report_${report.report_id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noreferrer";
      a.download = `report_${report.report_id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setDownloadingId(null);
    }
  }

  async function loadList(p = page, clsOverride = listClassroomId, searchOverride = listSearch) {
    const reqId = ++listRequestRef.current;
    try {
      setLoading(true);
      setError("");
      const cleanSearch = String(searchOverride ?? "").trim();
      const baseParams = {
        ...(clsOverride ? { classroom_id: Number(clsOverride) } : {}),
      };

      if (!cleanSearch) {
        const res = await reportList({
          page: p,
          limit,
          ...baseParams,
        });
        if (reqId !== listRequestRef.current) return;

        const resData = res?.resources || {};
        let list = Array.isArray(resData.data) ? resData.data : [];
        const pg = resData.pagination || resData;
        let nextPagination = {
          current_page: Number(pg.current_page ?? p ?? 1),
          total_pages: Number(pg.total_pages ?? 1),
          total_records: Number(pg.total_records ?? pg.total ?? list.length ?? 0),
          limit: Number(pg.limit ?? limit),
        };

        const needsClassFallback = Boolean(
          clsOverride && list.some((r) => r.classroom_id != null && Number(r.classroom_id) !== Number(clsOverride))
        );

        if (needsClassFallback) {
          const allRows = [];
          let fetchPage = 1;
          let totalFetchPages = 1;
          do {
            const allRes = await reportList({ page: fetchPage, limit: 100 });
            if (reqId !== listRequestRef.current) return;
            const allData = allRes?.resources || {};
            const chunk = Array.isArray(allData.data) ? allData.data : [];
            allRows.push(...chunk);
            const allPg = allData.pagination || allData;
            totalFetchPages = Math.max(1, Number(allPg.total_pages ?? 1));
            fetchPage += 1;
          } while (fetchPage <= totalFetchPages && fetchPage <= 10);

          const matched = allRows.filter(
            (r) => !clsOverride || r.classroom_id == null || Number(r.classroom_id) === Number(clsOverride)
          );
          const totalRecords = matched.length;
          const totalPages = Math.max(1, Math.ceil(totalRecords / limit));
          const safePage = Math.min(Math.max(1, p), totalPages);
          const start = (safePage - 1) * limit;
          list = matched.slice(start, start + limit);
          nextPagination = {
            current_page: safePage,
            total_pages: totalPages,
            total_records: totalRecords,
            limit,
          };
        }

        setListRows(list);
        setPagination(nextPagination);
        return;
      }

      // Search by student name, term label, or class/section across all records
      const q = cleanSearch.toLowerCase();
      const allRows = [];
      let fetchPage = 1;
      let totalFetchPages = 1;
      do {
        const allRes = await reportList({
          page: fetchPage,
          limit: 100,
          ...baseParams,
        });
        if (reqId !== listRequestRef.current) return;
        const allData = allRes?.resources || {};
        const chunk = Array.isArray(allData.data) ? allData.data : [];
        allRows.push(...chunk);
        const allPg = allData.pagination || allData;
        totalFetchPages = Math.max(1, Number(allPg.total_pages ?? 1));
        fetchPage += 1;
      } while (fetchPage <= totalFetchPages && fetchPage <= 10);

      const matched = allRows.filter((r) => {
        if (clsOverride && r.classroom_id != null && Number(r.classroom_id) !== Number(clsOverride)) {
          return false;
        }
        const hay = `${r.student_name || ""} ${r.term_label || ""} ${r.class_name || ""} ${r.section_name || ""}`.toLowerCase();
        return hay.includes(q);
      });

      const totalRecords = matched.length;
      const totalPages = Math.max(1, Math.ceil(totalRecords / limit));
      const safePage = Math.min(Math.max(1, p), totalPages);
      const start = (safePage - 1) * limit;

      setListRows(matched.slice(start, start + limit));
      setPagination({
        current_page: safePage,
        total_pages: totalPages,
        total_records: totalRecords,
        limit,
      });
    } catch (e) {
      if (reqId !== listRequestRef.current) return;
      setError(e?.response?.data?.message || e.message || "Load reports failed");
    } finally {
      if (reqId === listRequestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      loadList(1, listClassroomId, listSearch);
    }, listSearch ? 300 : 0);
    return () => clearTimeout(timer);
  }, [listClassroomId, listSearch]);

  const previewCount = useMemo(() => previewRows.length, [previewRows]);

  const studentById = useMemo(() => {
    const map = new Map();
    students.forEach((st) => {
      if (st?.student_id == null) return;
      const fullName =
        st.student_name ||
        [st.first_name, st.middle_name, st.last_name].filter(Boolean).join(" ") ||
        "Student";
      map.set(Number(st.student_id), {
        name: fullName,
        roll: st.roll_number || st.roll_no || "",
      });
    });
    return map;
  }, [students]);

  const previewSummary = useMemo(() => {
    if (!previewRows.length) return null;
    const total = previewRows.length;
    const passed = previewRows.filter((r) => r.is_passed === true || r.is_passed === 1).length;
    const failed = total - passed;
    const passRate = total ? Math.round((passed / total) * 1000) / 10 : 0;
    return { total, passed, failed, passRate };
  }, [previewRows]);

  return (
    <div className="p-3 sm:p-4 md:p-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">Reports</h1>
            <p className="text-xs text-gray-600">Preview and generate student exam reports</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadList(page)}
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-sm font-medium transition-all duration-200 shadow-sm disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}
          {generatingAction === "generate" && (
            <div className="mb-4 p-3 rounded-lg bg-orange-50 border border-orange-200 text-sm text-orange-800 flex items-center gap-2.5">
              <LuRefreshCw className="w-4 h-4 animate-spin text-[#f86730] shrink-0" />
              <span>Generating report PDF(s), please wait...</span>
            </div>
          )}
          {success && (
            <div className="mb-4 p-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
              {success}
            </div>
          )}

          <div className="space-y-5">
            <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="px-4 py-3 bg-[#0F172A]/5 border-b border-gray-200 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">Build Report</h2>
                  <p className="text-[11px] text-gray-500">Select classroom, exam schedules, and optional students</p>
                </div>
                <button
                  type="button"
                  onClick={() => setBuilderOpen((v) => !v)}
                  className="px-3 py-1 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-medium text-[#0F172A] transition"
                >
                  {builderOpen ? "Hide" : "Show"}
                </button>
              </div>

              {builderOpen && (
                <div className="p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                        Classroom <span className="text-red-500">*</span>
                      </label>
                      <select
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none transition"
                        value={classroomId}
                        onChange={(e) => {
                          setClassroomId(e.target.value);
                          setListClassroomId(e.target.value);
                        }}
                      >
                        <option value="">Select Classroom</option>
                        {classrooms.map((c) => (
                          <option key={c.classroom_id} value={c.classroom_id}>
                            {c.class_name}{c.section_name ? ` • ${c.section_name}` : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">Term Label (optional)</label>
                      <input
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none transition"
                        placeholder="e.g., Term 1"
                        value={termLabel}
                        onChange={(e) => setTermLabel(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">Template ID (optional)</label>
                      <input
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none transition"
                        placeholder="e.g., default"
                        value={templateId}
                        onChange={(e) => setTemplateId(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">Report Date (optional)</label>
                      <input
                        type="date"
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none transition"
                        value={reportDate}
                        onChange={(e) => setReportDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-gray-700">
                          Exam Schedules <span className="text-red-500">*</span> ({selectedSchedulerIds.length} selected)
                        </label>
                        {schedulers.length > 0 && (
                          <div className="flex gap-2.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setSelectedSchedulerIds(schedulers.map((s) => Number(s.scheduler_id)))}
                              className="text-[#f86730] font-medium hover:underline"
                            >
                              Select all
                            </button>
                            {selectedSchedulerIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedSchedulerIds([])}
                                className="text-gray-500 hover:underline"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {!classroomId ? (
                        <div className="border border-dashed border-gray-300 rounded-lg p-3 text-xs text-gray-500 bg-gray-50">
                          Select a classroom first to load available exam schedules.
                        </div>
                      ) : optionsLoading ? (
                        <div className="border border-gray-200 rounded-lg p-3 text-xs text-gray-500 bg-gray-50">
                          Loading exam schedules...
                        </div>
                      ) : schedulers.length === 0 ? (
                        <div className="border border-dashed border-gray-300 rounded-lg p-3 text-xs text-gray-500 bg-gray-50">
                          No exam schedules found for this classroom.
                        </div>
                      ) : (
                        <div className="border border-gray-200 rounded-lg overflow-hidden">
                          <div className="p-2 border-b border-gray-200 bg-gray-50">
                            <input
                              type="text"
                              className="border border-gray-300 rounded-md px-2.5 py-1.5 text-xs w-full bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                              placeholder="Search exam or subject..."
                              value={schedSearch}
                              onChange={(e) => setSchedSearch(e.target.value)}
                            />
                          </div>
                          <div className="max-h-40 overflow-y-auto divide-y divide-gray-100">
                            {filteredSchedulers.length === 0 ? (
                              <div className="p-3 text-xs text-gray-500 text-center">No matching exams</div>
                            ) : (
                              filteredSchedulers.map((s) => {
                                const checked = selectedSchedulerIds.includes(Number(s.scheduler_id));
                                return (
                                  <label
                                    key={s.scheduler_id}
                                    className={`flex items-start gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors ${
                                      checked ? "bg-[#f86730]/5" : "hover:bg-gray-50"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      className="mt-0.5 accent-[#f86730]"
                                      checked={checked}
                                      onChange={() => toggleScheduler(s.scheduler_id)}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="font-medium text-[#0F172A] truncate">
                                        {s.exam_name || "Exam"} {s.subject_name ? `• ${s.subject_name}` : ""}
                                      </div>
                                      <div className="text-gray-500">
                                        {s.exam_date ? formatDate(s.exam_date) : "No date"}
                                        {s._tag ? ` • ${s._tag}` : ""}
                                      </div>
                                    </div>
                                  </label>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-gray-700">
                          Students (optional — {selectedStudentIds.length === 0 ? "All students in class" : `${selectedStudentIds.length} selected`})
                        </label>
                        {students.length > 0 && (
                          <div className="flex gap-2.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setSelectedStudentIds(students.map((st) => Number(st.student_id)))}
                              className="text-[#f86730] font-medium hover:underline"
                            >
                              Select all
                            </button>
                            {selectedStudentIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedStudentIds([])}
                                className="text-gray-500 hover:underline"
                              >
                                All (Reset)
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {!classroomId ? (
                        <div className="border border-dashed border-gray-300 rounded-lg p-3 text-xs text-gray-500 bg-gray-50">
                          Select a classroom first to pick specific students (leave unchecked for all students).
                        </div>
                      ) : optionsLoading ? (
                        <div className="border border-gray-200 rounded-lg p-3 text-xs text-gray-500 bg-gray-50">
                          Loading students...
                        </div>
                      ) : students.length === 0 ? (
                        <div className="border border-dashed border-gray-300 rounded-lg p-3 text-xs text-gray-500 bg-gray-50">
                          No students found in this classroom.
                        </div>
                      ) : (
                        <div className="border border-gray-200 rounded-lg overflow-hidden">
                          <div className="p-2 border-b border-gray-200 bg-gray-50 space-y-1.5">
                            <input
                              type="text"
                              className="border border-gray-300 rounded-md px-2.5 py-1.5 text-xs w-full bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                              placeholder="Search student by name or roll no..."
                              value={studentSearch}
                              onChange={(e) => setStudentSearch(e.target.value)}
                            />
                            {selectedStudentIds.length === 0 && (
                              <p className="text-[11px] text-gray-500">
                                Leave unchecked to generate for all {students.length} students in this class.
                              </p>
                            )}
                          </div>
                          <div className="max-h-40 overflow-y-auto divide-y divide-gray-100">
                            {filteredStudents.length === 0 ? (
                              <div className="p-3 text-xs text-gray-500 text-center">No matching students</div>
                            ) : (
                              filteredStudents.map((st) => {
                                const checked = selectedStudentIds.includes(Number(st.student_id));
                                const fullName =
                                  st.student_name ||
                                  [st.first_name, st.middle_name, st.last_name].filter(Boolean).join(" ") ||
                                  "Student";
                                const roll = st.roll_number || st.roll_no;
                                return (
                                  <label
                                    key={st.student_id}
                                    className={`flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors ${
                                      checked ? "bg-[#f86730]/5" : "hover:bg-gray-50"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      className="accent-[#f86730]"
                                      checked={checked}
                                      onChange={() => toggleStudent(st.student_id)}
                                    />
                                    <span className="font-medium text-[#0F172A] truncate flex-1">{fullName}</span>
                                    {roll && <span className="text-gray-500 shrink-0">Roll: {roll}</span>}
                                  </label>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-gray-100">
                    <div className="flex flex-wrap items-center gap-5 pt-2">
                      <label className="flex items-center gap-2 text-xs sm:text-sm text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-[#f86730]"
                          checked={publish}
                          onChange={(e) => setPublish(e.target.checked)}
                        />
                        Publish after generate
                      </label>
                      <label className="flex items-center gap-2 text-xs sm:text-sm text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-[#f86730]"
                          checked={promote}
                          onChange={(e) => setPromote(e.target.checked)}
                        />
                        Promote students
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={doPreview}
                        disabled={submitting || optionsLoading}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {generatingAction === "preview" && <LuRefreshCw className="w-3.5 h-3.5 animate-spin" />}
                        {generatingAction === "preview" ? "Previewing..." : `Preview (${previewCount})`}
                      </button>
                      <button
                        type="button"
                        onClick={doGenerate}
                        disabled={submitting || optionsLoading || cooldownSeconds > 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white border border-[#f86730] text-sm font-medium shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {generatingAction === "generate" && <LuRefreshCw className="w-3.5 h-3.5 animate-spin" />}
                        {generatingAction === "generate"
                          ? "Generating..."
                          : cooldownSeconds > 0
                            ? `Wait ${cooldownSeconds}s`
                            : "Generate Report"}
                      </button>
                    </div>
                  </div>

                  {previewRows.length > 0 && (
                    <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
                      <div className="px-4 py-3 bg-[#0F172A]/5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <h3 className="text-sm font-semibold text-[#0F172A]">
                            Preview Results ({previewRows.length})
                          </h3>
                          {previewSummary && (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 border border-green-200 font-medium">
                                Passed: {previewSummary.passed}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 font-medium">
                                Failed: {previewSummary.failed}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200 font-medium">
                                Pass Rate: {previewSummary.passRate}%
                              </span>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewRows([])}
                          className="text-xs text-gray-600 hover:text-[#f86730] font-medium hover:underline"
                        >
                          Clear Preview
                        </button>
                      </div>

                      <div className="overflow-x-auto max-h-96 overflow-y-auto">
                        <table className="min-w-full text-sm">
                          <thead className="bg-gray-50 text-[#0F172A] sticky top-0 z-10 border-b border-gray-200">
                            <tr>
                              <th className="text-left px-3 py-2 font-semibold text-xs">Sr No.</th>
                              <th className="text-left px-3 py-2 font-semibold text-xs">Student</th>
                              <th className="text-left px-3 py-2 font-semibold text-xs">Subjects Breakdown</th>
                              <th className="text-left px-3 py-2 font-semibold text-xs">Total</th>
                              <th className="text-left px-3 py-2 font-semibold text-xs">%</th>
                              <th className="text-left px-3 py-2 font-semibold text-xs">Grade</th>
                              <th className="text-left px-3 py-2 font-semibold text-xs">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewRows.map((row, idx) => {
                              const info = studentById.get(Number(row.student_id));
                              const studentName =
                                row.student_name ||
                                [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" ") ||
                                info?.name ||
                                "Student";
                              const rollNo = row.roll_number || row.roll_no || info?.roll || "";
                              const subjects = Array.isArray(row.perSubject) ? row.perSubject : [];
                              const passed = row.is_passed === true || row.is_passed === 1;

                              return (
                                <tr key={row.student_id || idx} className="hover:bg-[#f86730]/5 odd:bg-white even:bg-gray-50 transition-colors align-top">
                                  <td className="px-3 py-2.5 text-gray-700 font-medium">{idx + 1}</td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-semibold text-[#0F172A]">{studentName}</div>
                                    {rollNo && <div className="text-[11px] text-gray-500">Roll: {rollNo}</div>}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    {subjects.length === 0 ? (
                                      <span className="text-xs text-gray-400">-</span>
                                    ) : (
                                      <div className="space-y-1">
                                        {subjects.map((sub, sIdx) => {
                                          const subPassed = sub.is_passed === true || sub.is_passed === 1;
                                          return (
                                            <div
                                              key={sub.subject_id || sIdx}
                                              className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs bg-white border border-gray-200 rounded-md px-2 py-1"
                                            >
                                              <span className="font-semibold text-[#0F172A]">{sub.subject_name || "Subject"}:</span>
                                              <span className="text-gray-700">
                                                {sub.total_obtained ?? "-"}/{sub.total_max ?? "-"}
                                                {sub.pass_marks != null ? ` (Pass: ${sub.pass_marks})` : ""}
                                              </span>
                                              {sub.percentage != null && (
                                                <span className="text-gray-600">• {sub.percentage}%</span>
                                              )}
                                              {sub.grade && (
                                                <span className="px-1.5 py-0.5 rounded bg-[#0F172A]/5 text-[#0F172A] font-medium">
                                                  Grade {sub.grade}
                                                </span>
                                              )}
                                              <span
                                                className={`font-medium ${
                                                  subPassed ? "text-green-700" : "text-red-600"
                                                }`}
                                              >
                                                {subPassed ? "Pass" : "Fail"}
                                              </span>
                                              {sub.remarks && (
                                                <span className="text-gray-500 italic">• "{sub.remarks}"</span>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 font-semibold text-[#0F172A] whitespace-nowrap">
                                    {row.total_obtained != null && row.total_max != null
                                      ? `${row.total_obtained} / ${row.total_max}`
                                      : "-"}
                                  </td>
                                  <td className="px-3 py-2.5 text-gray-700 whitespace-nowrap">
                                    {row.percentage != null ? `${row.percentage}%` : "-"}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    {row.grade ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0F172A]/5 text-[#0F172A] text-xs font-semibold">
                                        {row.grade}
                                      </span>
                                    ) : (
                                      <span className="text-gray-400">-</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    {typeof row.is_passed === "boolean" || typeof row.is_passed === "number" ? (
                                      <span
                                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                                          passed
                                            ? "bg-green-100 text-green-700 border-green-200"
                                            : "bg-red-100 text-red-700 border-red-200"
                                        }`}
                                      >
                                        {passed ? "Pass" : "Fail"}
                                      </span>
                                    ) : (
                                      <span className="text-gray-400">-</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="px-4 py-3 bg-[#0F172A]/5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#0F172A]">Generated Reports</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setPage(1);
                    loadList(1, listClassroomId, listSearch);
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <select
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                    value={listClassroomId}
                    onChange={(e) => setListClassroomId(e.target.value)}
                  >
                    <option value="">All Classes</option>
                    {classrooms.map((c) => (
                      <option key={c.classroom_id} value={c.classroom_id}>
                        {c.class_name}{c.section_name ? ` • ${c.section_name}` : ""}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs w-44 sm:w-48 bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                    placeholder="Search student or term..."
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-xs font-medium transition-all"
                  >
                    Filter
                  </button>
                  {(listSearch || listClassroomId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setListSearch("");
                        setListClassroomId("");
                      }}
                      className="px-2 py-1.5 rounded-lg text-xs text-gray-600 hover:text-[#f86730] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </form>
              </div>

              <div className="p-4">
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-[#0F172A]/5 text-[#0F172A]">
                      <tr>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">Sr No.</th>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">Student</th>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">Class</th>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">Term</th>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">Generated</th>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">Updated</th>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">Published</th>
                        <th className="text-left px-3 py-2.5 font-semibold text-xs">PDF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        [...Array(6)].map((_, i) => (
                          <tr key={i} className="animate-pulse odd:bg-white even:bg-gray-50">
                            {Array.from({ length: 8 }).map((__, j) => (
                              <td key={j} className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                            ))}
                          </tr>
                        ))
                      ) : listRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-3 py-8 text-center text-gray-500 text-sm">
                            No reports found
                          </td>
                        </tr>
                      ) : (
                        listRows.map((r, idx) => {
                          const created = formatDateTimeParts(r.created_at);
                          const updated = formatDateTimeParts(r.updated_at);
                          const published = formatDateTimeParts(r.published_at);
                          return (
                            <tr key={r.report_id} className="hover:bg-[#f86730]/5 odd:bg-white even:bg-gray-50 transition-colors">
                              <td className="px-3 py-2.5 text-gray-700 font-medium">
                                {(pagination.current_page - 1) * limit + idx + 1}
                              </td>
                              <td className="px-3 py-2.5 font-semibold text-[#0F172A]">{r.student_name}</td>
                              <td className="px-3 py-2.5 text-gray-700 whitespace-nowrap">{r.class_name} • {r.section_name}</td>
                              <td className="px-3 py-2.5 text-gray-700">{r.term_label || "-"}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                {created ? (
                                  <div>
                                    <div className="text-xs font-medium text-gray-800">{created.date}</div>
                                    {created.time && <div className="text-[11px] text-gray-500">{created.time}</div>}
                                  </div>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                {updated ? (
                                  <div>
                                    <div className="text-xs font-medium text-gray-800">{updated.date}</div>
                                    {updated.time && <div className="text-[11px] text-gray-500">{updated.time}</div>}
                                  </div>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5">
                                <span
                                  title={published ? `Published on ${published.date}${published.time ? ` at ${published.time}` : ""}` : undefined}
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                                    r.is_published
                                      ? "bg-green-100 text-green-700 border-green-200"
                                      : "bg-gray-100 text-gray-600 border-gray-200"
                                  }`}
                                >
                                  {r.is_published ? "Yes" : "No"}
                                </span>
                              </td>
                              <td className="px-3 py-2.5">
                                {r.pdf_path ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadPdf(r)}
                                      disabled={downloadingId === r.report_id}
                                      title="Download PDF"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-xs font-medium transition-all disabled:opacity-60"
                                    >
                                      {downloadingId === r.report_id ? (
                                        <>
                                          <LuRefreshCw className="w-3.5 h-3.5 animate-spin" />
                                          <span>Downloading...</span>
                                        </>
                                      ) : (
                                        <>
                                          <LuDownload className="w-3.5 h-3.5" />
                                          <span>Download</span>
                                        </>
                                      )}
                                    </button>
                                    <a
                                      href={resolvePdfUrl(r.pdf_path)}
                                      target="_blank"
                                      rel="noreferrer"
                                      title="Open in new tab"
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-xs font-medium transition-all"
                                    >
                                      <LuExternalLink className="w-3.5 h-3.5" />
                                      <span>Open</span>
                                    </a>
                                  </div>
                                ) : (
                                  <span className="text-gray-400">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 pt-3 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <div className="text-xs text-gray-600">
                    Page {pagination.current_page} of {pagination.total_pages} • Total {pagination.total_records}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="px-3.5 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                      disabled={loading || pagination.current_page <= 1}
                      onClick={() => {
                        const p = pagination.current_page - 1;
                        setPage(p);
                        loadList(p);
                      }}
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      className="px-3.5 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                      disabled={loading || pagination.current_page >= pagination.total_pages}
                      onClick={() => {
                        const p = pagination.current_page + 1;
                        setPage(p);
                        loadList(p);
                      }}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
