import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  LuCheck,
  LuChevronLeft,
  LuChevronRight,
  LuCircleAlert,
  LuPencil,
  LuRefreshCw,
  LuSearch,
  LuShieldAlert,
  LuShuffle,
  LuTrash2,
  LuUserCheck,
  LuUsers,
  LuX,
} from "react-icons/lu";
import {
  allocateStudentsBulkToHouses,
  allocateStudentToHouse,
  getMyHouseClassRoster,
  getTeacherHouses,
  removeStudentHouseMembership,
  updateStudentHouseMembership,
} from "../../Utility/hrmsApi";
import { formatDate } from "../../Utility/hrmsUtils";

function getDefaultAcademicYear() {
  const now = new Date();
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${startYear + 1}`;
}

function getAcademicYearOptions() {
  const now = new Date();
  const base = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return [`${base - 1}-${base}`, `${base}-${base + 1}`, `${base + 1}-${base + 2}`];
}

function getLocalTodayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getVisiblePages(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push("ellipsis-left");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push("ellipsis-right");
  pages.push(totalPages);
  return pages;
}

function HousePill({ houseName, houseCode, houseColor }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-[#0F172A] border border-gray-200">
      <span
        className="w-2.5 h-2.5 rounded-full flex-shrink-0 border border-black/10"
        style={{ backgroundColor: houseColor || "#f86730" }}
      />
      <span>{houseName || "House"}</span>
      {houseCode ? <span className="text-xs text-gray-500">({houseCode})</span> : null}
    </span>
  );
}

const controlClass =
  "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-[#0F172A] shadow-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none transition";

export default function HrmsHouses() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState("");

  const [academicYear, setAcademicYear] = useState(getDefaultAcademicYear);
  const [allocatedDate, setAllocatedDate] = useState(getLocalTodayISO);
  const [classrooms, setClassrooms] = useState([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState("");

  const [houses, setHouses] = useState([]);
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState({
    total_students: 0,
    allocated_count: 0,
    unallocated_count: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    current: 0,
    total: 0,
    total_pages: 1,
  });

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [houseFilter, setHouseFilter] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Bulk & row-level selection/draft state
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [draftHouseByStudent, setDraftHouseByStudent] = useState({});
  const [bulkHouseId, setBulkHouseId] = useState("");
  const [overwriteExisting, setOverwriteExisting] = useState(false);

  // Row edit & remove modal state
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [editHouseId, setEditHouseId] = useState("");
  const [removeTarget, setRemoveTarget] = useState(null);

  const yearOptions = useMemo(() => {
    const opts = getAcademicYearOptions();
    if (!opts.includes(academicYear)) opts.unshift(academicYear);
    return opts;
  }, [academicYear]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(
    async (showRefreshToast = false) => {
      try {
        setLoading(true);
        setAccessDeniedMessage("");

        const rosterParams = {
          academic_year: academicYear,
          page,
          limit,
        };
        if (selectedClassroomId) rosterParams.classroom_id = Number(selectedClassroomId);
        if (search) rosterParams.search = search;
        if (houseFilter === "UNALLOCATED") {
          rosterParams.unallocated_only = true;
        } else if (houseFilter) {
          rosterParams.house_id = Number(houseFilter);
        }

        const [housesRes, rosterRes] = await Promise.all([
          getTeacherHouses({ academic_year: academicYear }),
          getMyHouseClassRoster(rosterParams),
        ]);

        const houseList = housesRes?.resources?.data || [];
        const rosterData = rosterRes?.resources?.data || {};
        const roomList = Array.isArray(rosterData.classrooms) ? rosterData.classrooms : [];

        setHouses(Array.isArray(houseList) ? houseList : []);
        setClassrooms(roomList);
        if (!selectedClassroomId && roomList.length > 0) {
          setSelectedClassroomId(String(roomList[0].classroom_id));
        }

        setStudents(Array.isArray(rosterData.students) ? rosterData.students : []);
        setSummary(
          rosterData.summary || {
            total_students: 0,
            allocated_count: 0,
            unallocated_count: 0,
          }
        );
        setPagination(
          rosterData.pagination || {
            page,
            limit,
            current: 0,
            total: 0,
            total_pages: 1,
          }
        );

        if (showRefreshToast) {
          toast.success("Class house roster refreshed");
        }
      } catch (err) {
        const status = err?.response?.status;
        const msg = err?.response?.data?.message || err?.message || "Failed to load house allocation data";
        if (status === 403) {
          setAccessDeniedMessage(msg);
        } else {
          toast.error(msg);
        }
      } finally {
        setLoading(false);
      }
    },
    [academicYear, selectedClassroomId, search, houseFilter, page, limit]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    setSelectedIds(new Set());
    setDraftHouseByStudent({});
    setEditingStudentId(null);
  }, [selectedClassroomId, academicYear, page, limit]);

  const houseMap = useMemo(() => {
    const map = new Map();
    houses.forEach((h) => map.set(Number(h.house_id), h));
    return map;
  }, [houses]);

  const studentMap = useMemo(() => {
    const map = new Map();
    students.forEach((s) => map.set(Number(s.student_id), s));
    return map;
  }, [students]);

  const capacityWarnings = useMemo(() => {
    const deltas = new Map();
    selectedIds.forEach((sid) => {
      const targetHouseId = Number(draftHouseByStudent[sid]);
      if (!targetHouseId) return;
      const stu = studentMap.get(sid);
      if (stu?.is_allocated && !overwriteExisting) return;
      const oldHouseId = stu?.is_allocated ? Number(stu.house_id) : null;
      if (oldHouseId === targetHouseId) return;
      if (oldHouseId) {
        deltas.set(oldHouseId, (deltas.get(oldHouseId) || 0) - 1);
      }
      deltas.set(targetHouseId, (deltas.get(targetHouseId) || 0) + 1);
    });

    const warnings = [];
    deltas.forEach((delta, hid) => {
      if (delta <= 0) return;
      const h = houseMap.get(hid);
      if (h && delta > Number(h.available_capacity ?? 0)) {
        warnings.push(
          `${h.house_name} only has ${h.available_capacity} spot(s) left (selected +${delta})`
        );
      }
    });
    return warnings;
  }, [selectedIds, draftHouseByStudent, studentMap, overwriteExisting, houseMap]);

  const toggleStudentSelection = (studentId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds(new Set(students.map((s) => Number(s.student_id))));
  };

  const selectAllUnallocatedVisible = () => {
    const ids = students.filter((s) => !s.is_allocated).map((s) => Number(s.student_id));
    if (ids.length === 0) {
      toast("No unallocated students on this page");
      return;
    }
    setSelectedIds(new Set(ids));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const applyHouseToSelected = () => {
    if (!bulkHouseId) {
      toast.error("Please choose a house first");
      return;
    }
    if (selectedIds.size === 0) {
      toast.error("Select at least one student");
      return;
    }
    setDraftHouseByStudent((prev) => {
      const next = { ...prev };
      selectedIds.forEach((sid) => {
        next[sid] = String(bulkHouseId);
      });
      return next;
    });
    toast.success(`Assigned ${selectedIds.size} selected student(s) in draft`);
  };

  const autoDistributeSelected = () => {
    if (selectedIds.size === 0) {
      toast.error("Select at least one student to auto-distribute");
      return;
    }
    const eligibleHouses = houses.filter((h) => Number(h.available_capacity ?? 0) > 0);
    if (eligibleHouses.length === 0) {
      toast.error("No active houses have remaining capacity");
      return;
    }

    const remaining = new Map(
      eligibleHouses.map((h) => [Number(h.house_id), Number(h.available_capacity ?? 0)])
    );
    const orderedIds = Array.from(selectedIds);
    const assignments = {};
    let idx = 0;

    for (const sid of orderedIds) {
      const stu = studentMap.get(sid);
      if (stu?.is_allocated && !overwriteExisting) continue;

      let picked = null;
      for (let attempt = 0; attempt < eligibleHouses.length; attempt++) {
        const candidate = eligibleHouses[(idx + attempt) % eligibleHouses.length];
        const hid = Number(candidate.house_id);
        if ((remaining.get(hid) || 0) > 0) {
          picked = hid;
          remaining.set(hid, remaining.get(hid) - 1);
          idx = (idx + attempt + 1) % eligibleHouses.length;
          break;
        }
      }
      if (!picked) {
        toast.error("Combined remaining house capacity is less than selected students");
        return;
      }
      assignments[sid] = String(picked);
    }

    if (Object.keys(assignments).length === 0) {
      toast("Selected students are already allocated (enable Overwrite to redistribute)");
      return;
    }

    setDraftHouseByStudent((prev) => ({ ...prev, ...assignments }));
    toast.success(
      `Distributed ${Object.keys(assignments).length} student(s) evenly across ${eligibleHouses.length} house(s). Review and click Save Bulk Allocation.`
    );
  };

  const handleBulkSave = async () => {
    const allocations = [];
    selectedIds.forEach((sid) => {
      const hid = Number(draftHouseByStudent[sid]);
      if (hid > 0) {
        allocations.push({ student_id: sid, house_id: hid });
      }
    });

    if (allocations.length === 0) {
      toast.error("Choose a house for the selected students before saving");
      return;
    }

    const targetClassroomId = Number(selectedClassroomId || classrooms[0]?.classroom_id);
    if (!targetClassroomId) {
      toast.error("Please select a classroom");
      return;
    }

    try {
      setSubmitting(true);
      const res = await allocateStudentsBulkToHouses({
        classroom_id: targetClassroomId,
        academic_year: academicYear,
        allocated_date: allocatedDate,
        overwrite_existing: overwriteExisting,
        allocations,
      });

      const resultData = res?.resources?.data;
      toast.success(
        res?.message ||
          `Allocated ${resultData?.allocated_count ?? allocations.length} student(s)`
      );
      setSelectedIds(new Set());
      setDraftHouseByStudent({});
      await loadData(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Bulk house allocation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSingleAllocate = async (studentId) => {
    const targetHouseId = Number(draftHouseByStudent[studentId]);
    if (!targetHouseId) {
      toast.error("Please select a house for this student");
      return;
    }

    const targetClassroomId = Number(selectedClassroomId || classrooms[0]?.classroom_id);
    if (!targetClassroomId) {
      toast.error("Please select a classroom");
      return;
    }

    try {
      setSubmitting(true);
      await allocateStudentToHouse({
        classroom_id: targetClassroomId,
        student_id: studentId,
        house_id: targetHouseId,
        academic_year: academicYear,
        allocated_date: allocatedDate,
      });
      toast.success("Student allocated to house");
      setDraftHouseByStudent((prev) => {
        const next = { ...prev };
        delete next[studentId];
        return next;
      });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(studentId);
        return next;
      });
      await loadData(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to allocate student");
    } finally {
      setSubmitting(false);
    }
  };

  const startEditRow = (student) => {
    setEditingStudentId(student.student_id);
    setEditHouseId(String(student.house_id || ""));
  };

  const handleUpdateMembership = async (student) => {
    if (!editHouseId) {
      toast.error("Select a target house");
      return;
    }
    try {
      setSubmitting(true);
      await updateStudentHouseMembership(student.membership_id, {
        house_id: Number(editHouseId),
        allocated_date: allocatedDate,
      });
      toast.success("Student house updated");
      setEditingStudentId(null);
      setEditHouseId("");
      await loadData(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update house membership");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmRemoveMembership = async () => {
    if (!removeTarget?.membership_id) return;
    try {
      setSubmitting(true);
      await removeStudentHouseMembership(removeTarget.membership_id);
      toast.success("Student removed from house");
      setRemoveTarget(null);
      await loadData(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to remove student from house");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedClassroom = classrooms.find(
    (c) => String(c.classroom_id) === String(selectedClassroomId)
  );

  if (accessDeniedMessage) {
    return (
      <div className="p-3 sm:p-4 md:p-6">
        <div className="bg-white rounded-xl border border-amber-200 p-8 text-center shadow-sm space-y-4 max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <LuShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#0F172A]">Class Teacher Access Only</h1>
          <p className="text-sm text-gray-600">{accessDeniedMessage}</p>
          <div>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-sm font-medium transition-all duration-200 shadow-sm"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 md:p-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        {/* Page Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
              Class House Allocation
            </h1>
            <p className="text-xs text-gray-600">
              Allocate students of your assigned class across school houses individually or in bulk
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {classrooms.length > 1 && (
              <select
                value={selectedClassroomId}
                onChange={(e) => {
                  setPage(1);
                  setSelectedClassroomId(e.target.value);
                }}
                className={controlClass}
              >
                {classrooms.map((c) => (
                  <option key={c.classroom_id} value={c.classroom_id}>
                    {c.class_name} • {c.section_name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={academicYear}
              onChange={(e) => {
                setPage(1);
                setAcademicYear(e.target.value);
              }}
              className={controlClass}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  AY {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-sm font-medium transition-all duration-200 shadow-sm disabled:opacity-50"
            >
              <LuRefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Compact Class Overview Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-gray-200 rounded-xl border border-gray-200 bg-gray-50/40">
            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#0F172A]/5 text-[#0F172A] flex items-center justify-center flex-shrink-0">
                  <LuUsers className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A]">Class Students</div>
                  <div className="text-xs text-gray-500 truncate">
                    {selectedClassroom
                      ? `${selectedClassroom.class_name} • ${selectedClassroom.section_name}`
                      : "Assigned class"}
                  </div>
                </div>
              </div>
              <span className="text-xl font-bold text-[#0F172A]">{summary.total_students}</span>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
                  <LuUserCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A]">Allocated</div>
                  <div className="text-xs text-gray-500 truncate">Assigned to a house</div>
                </div>
              </div>
              <span className="text-xl font-bold text-emerald-600">{summary.allocated_count}</span>
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
                  <LuCircleAlert className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0F172A]">Unallocated</div>
                  <div className="text-xs text-gray-500 truncate">Pending allocation</div>
                </div>
              </div>
              <span className="text-xl font-bold text-[#f86730]">{summary.unallocated_count}</span>
            </div>
          </div>

          {/* Compact Campus Houses Capacity Bar */}
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-3">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="text-xs font-semibold text-[#0F172A] uppercase tracking-wide">
                Active Campus Houses
              </h2>
              <span className="text-xs text-gray-500">{houses.length} active</span>
            </div>

            {houses.length === 0 ? (
              <p className="text-xs text-gray-500 py-1">
                No active houses configured for this campus yet.
              </p>
            ) : (
              <div
                className={`grid gap-2.5 ${
                  houses.length === 1
                    ? "grid-cols-1"
                    : houses.length === 2
                      ? "grid-cols-1 sm:grid-cols-2"
                      : houses.length === 3
                        ? "grid-cols-1 sm:grid-cols-3"
                        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
                }`}
              >
                {houses.map((h) => {
                  const total = Number(h.total_students ?? 0);
                  const limit = Number(h.capacity_limit ?? 500);
                  const pct = limit > 0 ? Math.min(100, Math.round((total / limit) * 100)) : 0;
                  return (
                    <div
                      key={h.house_id}
                      className="px-3 py-2 rounded-lg border border-gray-200 bg-gray-50/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0 border border-black/10"
                            style={{ backgroundColor: h.house_color || "#f86730" }}
                          />
                          <span className="text-sm font-semibold text-[#0F172A] truncate">
                            {h.house_name}
                          </span>
                          <span className="text-xs text-gray-400 font-medium flex-shrink-0">
                            {h.house_code}
                          </span>
                        </div>
                        <div className="text-xs whitespace-nowrap flex-shrink-0">
                          <span className="text-gray-500">
                            {total}/{limit}
                          </span>{" "}
                          <span className="font-semibold text-emerald-700">
                            ({h.available_capacity} left)
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden mt-1.5">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: h.house_color || "#f86730",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Class Roster & Allocation Section */}
          <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
            <div className="px-4 py-3 bg-[#0F172A]/5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">Class Student Roster</h2>
                <p className="text-xs text-gray-500">
                  Filter students, assign individually, or select multiple for bulk allocation
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllUnallocatedVisible}
                  className="px-3 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all"
                >
                  Select Unallocated
                </button>
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="px-3 py-1.5 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-xs font-medium transition-all"
                >
                  Select All
                </button>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-[#f86730] hover:underline"
                  >
                    Clear ({selectedIds.size})
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 space-y-4">
              {/* Filter Toolbar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Search Student
                  </label>
                  <div className="relative">
                    <LuSearch className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search by name, admission #, or roll #..."
                      className={`w-full pl-9 pr-3 ${controlClass}`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Filter by House
                  </label>
                  <select
                    value={houseFilter}
                    onChange={(e) => {
                      setPage(1);
                      setHouseFilter(e.target.value);
                    }}
                    className={`w-full ${controlClass}`}
                  >
                    <option value="">All Students</option>
                    <option value="UNALLOCATED">Unallocated Only</option>
                    {houses.map((h) => (
                      <option key={h.house_id} value={String(h.house_id)}>
                        {h.house_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Allocation Date
                  </label>
                  <input
                    type="date"
                    value={allocatedDate}
                    onChange={(e) => setAllocatedDate(e.target.value)}
                    className={`w-full ${controlClass}`}
                  />
                </div>
              </div>

              {/* Bulk Action Bar */}
              {selectedIds.size > 0 && (
                <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-semibold text-[#0F172A]">
                      {selectedIds.size} selected
                    </span>

                    <select
                      value={bulkHouseId}
                      onChange={(e) => setBulkHouseId(e.target.value)}
                      className={controlClass}
                    >
                      <option value="">Choose house...</option>
                      {houses.map((h) => (
                        <option key={h.house_id} value={String(h.house_id)}>
                          {h.house_name} ({h.available_capacity} left)
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={applyHouseToSelected}
                      className="px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-[#0F172A] transition"
                    >
                      Apply to Selected
                    </button>

                    <button
                      type="button"
                      onClick={autoDistributeSelected}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-[#0F172A] transition"
                    >
                      <LuShuffle className="w-3.5 h-3.5 text-[#f86730]" />
                      Auto-Distribute Evenly
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overwriteExisting}
                        onChange={(e) => setOverwriteExisting(e.target.checked)}
                        className="rounded border-gray-300 text-[#f86730] focus:ring-[#f86730]"
                      />
                      Overwrite existing
                    </label>

                    <button
                      type="button"
                      disabled={submitting || capacityWarnings.length > 0}
                      onClick={handleBulkSave}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-sm font-medium shadow-sm disabled:opacity-50 transition-all duration-200"
                    >
                      <LuCheck className="w-4 h-4" />
                      Save Bulk Allocation
                    </button>
                  </div>
                </div>
              )}

              {capacityWarnings.length > 0 && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                  Capacity warning: {capacityWarnings.join(" • ")}
                </div>
              )}

              {/* Students Table */}
              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="min-w-full text-sm">
                  <thead className="bg-[#0F172A]/5 text-[#0F172A]">
                    <tr>
                      <th className="text-left px-3 py-2.5 w-10">
                        <input
                          type="checkbox"
                          checked={
                            students.length > 0 &&
                            students.every((s) => selectedIds.has(Number(s.student_id)))
                          }
                          onChange={(e) =>
                            e.target.checked ? selectAllVisible() : clearSelection()
                          }
                          className="rounded border-gray-300 text-[#f86730] focus:ring-[#f86730]"
                        />
                      </th>
                      <th className="text-left px-3 py-2.5 font-semibold text-xs">Student</th>
                      <th className="text-left px-3 py-2.5 font-semibold text-xs">Roll No.</th>
                      <th className="text-left px-3 py-2.5 font-semibold text-xs">Admission No.</th>
                      <th className="text-left px-3 py-2.5 font-semibold text-xs">Current House</th>
                      <th className="text-left px-3 py-2.5 font-semibold text-xs">
                        Assign / Reassign
                      </th>
                      <th className="text-right px-3 py-2.5 font-semibold text-xs">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {loading && students.length === 0 ? (
                      [...Array(5)].map((_, i) => (
                        <tr key={i} className="animate-pulse odd:bg-white even:bg-gray-50">
                          {Array.from({ length: 7 }).map((__, j) => (
                            <td key={j} className="px-3 py-3">
                              <div className="h-4 bg-gray-100 rounded" />
                            </td>
                          ))}
                        </tr>
                      ))
                    ) : students.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-sm text-gray-500">
                          No students match the current filter.
                        </td>
                      </tr>
                    ) : (
                      students.map((stu) => {
                        const sid = Number(stu.student_id);
                        const isChecked = selectedIds.has(sid);
                        const isEditing = editingStudentId === stu.student_id;
                        const draftHouse = draftHouseByStudent[sid] || "";

                        return (
                          <tr
                            key={sid}
                            className={`odd:bg-white even:bg-gray-50 hover:bg-orange-50/30 transition ${
                              isChecked ? "bg-orange-50/50" : ""
                            }`}
                          >
                            <td className="px-3 py-3">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleStudentSelection(sid)}
                                className="rounded border-gray-300 text-[#f86730] focus:ring-[#f86730]"
                              />
                            </td>
                            <td className="px-3 py-3">
                              <div className="font-medium text-[#0F172A]">
                                {stu.full_name ||
                                  `${stu.first_name || ""} ${stu.last_name || ""}`.trim()}
                              </div>
                              <div className="text-xs text-gray-500">
                                {stu.class_name} • {stu.section_name}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-gray-700">{stu.roll_number || "-"}</td>
                            <td className="px-3 py-3 text-gray-700">
                              {stu.admission_number || "-"}
                            </td>
                            <td className="px-3 py-3">
                              {stu.is_allocated ? (
                                <div className="space-y-1">
                                  <HousePill
                                    houseName={stu.house_name}
                                    houseCode={stu.house_code}
                                    houseColor={stu.house_color}
                                  />
                                  {stu.allocated_date ? (
                                    <div className="text-xs text-gray-500">
                                      Since {formatDate(stu.allocated_date)}
                                    </div>
                                  ) : null}
                                </div>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                  Unallocated
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              {isEditing ? (
                                <select
                                  value={editHouseId}
                                  onChange={(e) => setEditHouseId(e.target.value)}
                                  className="rounded-lg border border-[#f86730] bg-white px-2.5 py-1.5 text-sm text-[#0F172A] outline-none"
                                >
                                  <option value="">Select house...</option>
                                  {houses.map((h) => (
                                    <option key={h.house_id} value={String(h.house_id)}>
                                      {h.house_name} ({h.available_capacity} left)
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <select
                                  value={draftHouse}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setDraftHouseByStudent((prev) => ({ ...prev, [sid]: val }));
                                    if (val) {
                                      setSelectedIds((prev) => {
                                        const next = new Set(prev);
                                        next.add(sid);
                                        return next;
                                      });
                                    }
                                  }}
                                  className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-[#0F172A] focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                                >
                                  <option value="">
                                    {stu.is_allocated ? "Draft reassign..." : "Select house..."}
                                  </option>
                                  {houses.map((h) => (
                                    <option key={h.house_id} value={String(h.house_id)}>
                                      {h.house_name} ({h.available_capacity} left)
                                    </option>
                                  ))}
                                </select>
                              )}
                            </td>
                            <td className="px-3 py-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {isEditing ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={submitting}
                                      onClick={() => handleUpdateMembership(stu)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium disabled:opacity-50"
                                    >
                                      <LuCheck className="w-3.5 h-3.5" />
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingStudentId(null);
                                        setEditHouseId("");
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 text-xs"
                                    >
                                      <LuX className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                ) : stu.is_allocated ? (
                                  <>
                                    {draftHouse ? (
                                      <button
                                        type="button"
                                        disabled={submitting}
                                        onClick={() => handleSingleAllocate(sid)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-xs font-medium disabled:opacity-50"
                                      >
                                        Apply
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() => startEditRow(stu)}
                                      title="Change House"
                                      className="p-1.5 rounded-lg border border-gray-300 text-[#0F172A] hover:bg-gray-100"
                                    >
                                      <LuPencil className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setRemoveTarget(stu)}
                                      title="Remove from House"
                                      className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                    >
                                      <LuTrash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={submitting || !draftHouse}
                                    onClick={() => handleSingleAllocate(sid)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-xs font-medium disabled:opacity-40 transition"
                                  >
                                    Allocate
                                  </button>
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

              {/* Pagination */}
              {pagination.total > 0 && (
                <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-600">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      Showing{" "}
                      <span className="font-semibold text-[#0F172A]">
                        {(pagination.page - 1) * pagination.limit + 1}
                      </span>
                      –
                      <span className="font-semibold text-[#0F172A]">
                        {Math.min(pagination.page * pagination.limit, pagination.total)}
                      </span>{" "}
                      of <span className="font-semibold text-[#0F172A]">{pagination.total}</span>{" "}
                      students
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span>Rows:</span>
                      <select
                        value={limit}
                        onChange={(e) => {
                          setPage(1);
                          setLimit(Number(e.target.value));
                        }}
                        className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-[#0F172A] focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                      >
                        {[10, 20, 50, 100].map((size) => (
                          <option key={size} value={size}>
                            {size}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={loading || page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                    >
                      <LuChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>

                    {getVisiblePages(pagination.page, Math.max(1, pagination.total_pages)).map(
                      (item) =>
                        typeof item === "number" ? (
                          <button
                            key={item}
                            type="button"
                            disabled={loading}
                            onClick={() => setPage(item)}
                            className={`min-w-[32px] px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                              item === pagination.page
                                ? "bg-[#f86730] border-[#f86730] text-white shadow-sm"
                                : "border-gray-300 bg-white text-[#0F172A] hover:bg-gray-50"
                            }`}
                          >
                            {item}
                          </button>
                        ) : (
                          <span key={item} className="px-1.5 text-gray-400">
                            ...
                          </span>
                        )
                    )}

                    <button
                      type="button"
                      disabled={loading || page >= pagination.total_pages}
                      onClick={() => setPage((p) => p + 1)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                    >
                      Next
                      <LuChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Confirm Remove Modal */}
      {removeTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0F172A]">Remove Student from House?</h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              Are you sure you want to remove{" "}
              <span className="font-semibold text-[#0F172A]">
                {removeTarget.full_name ||
                  `${removeTarget.first_name} ${removeTarget.last_name}`}
              </span>{" "}
              from{" "}
              <span className="font-semibold text-[#0F172A]">{removeTarget.house_name}</span>?
              You can reallocate them anytime.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-[#0F172A] hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={confirmRemoveMembership}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-medium disabled:opacity-50"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
