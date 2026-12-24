import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import {
  LuBox,
  LuCalendar,
  LuCircleCheck,
  LuPencil,
  LuPlus,
  LuRefreshCw,
  LuSearch,
  LuShieldAlert,
  LuTrash2,
  LuUsers,
  LuX,
} from "react-icons/lu";
import {
  getTeacherHouses,
  getMyClassHouseRoster,
  allocateStudentToHouse,
  allocateStudentsBulkToHouses,
  updateStudentHouseMembership,
  removeStudentHouseMembership,
  buildBalancedAllocations,
} from "../Utility/houseApi";

function getCurrentAcademicYear() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return m >= 4 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function getAcademicYearOptions() {
  const cur = getCurrentAcademicYear();
  const startYear = Number(cur.split("-")[0]) || new Date().getFullYear();
  return [
    `${startYear - 1}-${startYear}`,
    `${startYear}-${startYear + 1}`,
    `${startYear + 1}-${startYear + 2}`,
  ];
}

function getTodayLocalISO() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function clampFourDigitYear(val) {
  if (!val) return val;
  const parts = String(val).split("-");
  if (parts[0] && parts[0].length > 4) {
    parts[0] = parts[0].slice(0, 4);
    return parts.join("-");
  }
  return val;
}

export default function HouseAllocation() {
  const [academicYear, setAcademicYear] = useState(getCurrentAcademicYear);
  const [selectedClassroomId, setSelectedClassroomId] = useState("");
  const [filterMode, setFilterMode] = useState("ALL"); // "ALL" | "UNALLOCATED" | `HOUSE_${id}`
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 20;

  const [houses, setHouses] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState({
    total_students: 0,
    allocated_count: 0,
    unallocated_count: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    current: 0,
    total: 0,
    total_pages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [housesLoading, setHousesLoading] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState("");

  // Selection state for bulk operations (tracks student objects across pages)
  const [selectedMap, setSelectedMap] = useState(() => new Map());
  const [bulkHouseId, setBulkHouseId] = useState("");
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [bulkAllocatedDate, setBulkAllocatedDate] = useState(getTodayLocalISO);
  const [submittingBulk, setSubmittingBulk] = useState(false);

  // Single Allocate / Change Modal
  const [modalState, setModalState] = useState(null); // { mode: "allocate" | "edit", student }
  const [modalHouseId, setModalHouseId] = useState("");
  const [modalDate, setModalDate] = useState(getTodayLocalISO);
  const [modalStatus, setModalStatus] = useState("ACTIVE");
  const [submittingModal, setSubmittingModal] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  const reqCounterRef = useRef(0);

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [academicYear, selectedClassroomId, filterMode, debouncedSearch]);

  const loadHouses = useCallback(async (ay = academicYear) => {
    try {
      setHousesLoading(true);
      const res = await getTeacherHouses({ academic_year: ay });
      const list = Array.isArray(res?.resources?.data) ? res.resources.data : [];
      setHouses(list);
      setAccessDenied(false);
    } catch (e) {
      if (e?.response?.status === 403) {
        setAccessDenied(true);
      } else {
        toast.error(e?.response?.data?.message || "Failed to load houses");
      }
    } finally {
      setHousesLoading(false);
    }
  }, [academicYear]);

  const loadRoster = useCallback(async () => {
    const reqId = ++reqCounterRef.current;
    try {
      setLoading(true);
      setError("");
      const params = {
        academic_year: academicYear,
        page,
        limit,
        ...(selectedClassroomId ? { classroom_id: Number(selectedClassroomId) } : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(filterMode === "UNALLOCATED" ? { unallocated_only: true } : {}),
        ...(filterMode.startsWith("HOUSE_")
          ? { house_id: Number(filterMode.replace("HOUSE_", "")) }
          : {}),
      };
      const res = await getMyClassHouseRoster(params);
      if (reqId !== reqCounterRef.current) return;

      const data = res?.resources?.data || {};
      const clsList = Array.isArray(data.classrooms) ? data.classrooms : [];
      setClassrooms(clsList);
      setStudents(Array.isArray(data.students) ? data.students : []);
      if (data.summary) {
        setSummary(data.summary);
      }
      if (data.pagination) {
        setPagination(data.pagination);
      }
      setAccessDenied(false);
    } catch (e) {
      if (reqId !== reqCounterRef.current) return;
      if (e?.response?.status === 403) {
        setAccessDenied(true);
      } else {
        const msg = e?.response?.data?.message || e.message || "Failed to load class house roster";
        setError(msg);
      }
    } finally {
      if (reqId === reqCounterRef.current) setLoading(false);
    }
  }, [academicYear, page, limit, selectedClassroomId, debouncedSearch, filterMode]);

  useEffect(() => {
    loadHouses(academicYear);
  }, [academicYear, loadHouses]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadHouses(academicYear), loadRoster()]);
  }, [academicYear, loadHouses, loadRoster]);

  const activeHouses = useMemo(
    () => houses.filter((h) => h.status !== "INACTIVE"),
    [houses]
  );

  const selectedIds = useMemo(() => Array.from(selectedMap.keys()), [selectedMap]);
  const selectedStudentsList = useMemo(
    () => Array.from(selectedMap.values()),
    [selectedMap]
  );

  const allVisibleSelected =
    students.length > 0 &&
    students.every((s) => selectedMap.has(Number(s.student_id)));

  function toggleStudentSelection(stu) {
    const sid = Number(stu.student_id);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(sid)) next.delete(sid);
      else next.set(sid, stu);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allVisibleSelected) {
        students.forEach((s) => next.delete(Number(s.student_id)));
      } else {
        students.forEach((s) => next.set(Number(s.student_id), s));
      }
      return next;
    });
  }

  function selectUnallocatedVisible() {
    const unalloc = students.filter((s) => !s.is_allocated);
    if (unalloc.length === 0) {
      toast("No unallocated students on this page");
      return;
    }
    setSelectedMap((prev) => {
      const next = new Map(prev);
      unalloc.forEach((s) => next.set(Number(s.student_id), s));
      return next;
    });
  }

  function clearSelection() {
    setSelectedMap(new Map());
  }

  // Open single allocate or edit modal
  function openModal(mode, student) {
    setModalState({ mode, student });
    setModalHouseId(
      student.house_id != null
        ? String(student.house_id)
        : activeHouses[0]?.house_id != null
        ? String(activeHouses[0].house_id)
        : ""
    );
    setModalDate(student.allocated_date || getTodayLocalISO());
    setModalStatus(student.membership_status || "ACTIVE");
  }

  function closeModal() {
    if (submittingModal) return;
    setModalState(null);
  }

  async function handleModalSubmit(e) {
    e.preventDefault();
    if (!modalState?.student) return;
    if (!modalHouseId) {
      toast.error("Please select a house.");
      return;
    }
    if (modalDate && !/^\d{4}-\d{2}-\d{2}$/.test(modalDate)) {
      toast.error("Please enter a valid date with a 4-digit year.");
      return;
    }

    const { mode, student } = modalState;
    const targetHouse = houses.find((h) => Number(h.house_id) === Number(modalHouseId));
    const isChangingHouse = Number(student.house_id) !== Number(modalHouseId);
    if (targetHouse && isChangingHouse && Number(targetHouse.available_capacity) <= 0) {
      toast.error(`${targetHouse.house_name} has no remaining capacity.`);
      return;
    }

    try {
      setSubmittingModal(true);
      if (mode === "allocate") {
        const clsId = selectedClassroomId
          ? Number(selectedClassroomId)
          : student.classroom_id
          ? Number(student.classroom_id)
          : undefined;

        await allocateStudentToHouse({
          ...(clsId ? { classroom_id: clsId } : {}),
          student_id: Number(student.student_id),
          house_id: Number(modalHouseId),
          academic_year: academicYear,
          allocated_date: modalDate || getTodayLocalISO(),
        });
        toast.success(`${student.full_name} allocated to ${targetHouse?.house_name || "house"}`);
      } else {
        await updateStudentHouseMembership(student.membership_id, {
          house_id: Number(modalHouseId),
          allocated_date: modalDate || getTodayLocalISO(),
          status: modalStatus,
        });
        toast.success(`Updated house membership for ${student.full_name}`);
      }
      setModalState(null);
      clearSelection();
      await refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save house allocation");
    } finally {
      setSubmittingModal(false);
    }
  }

  async function handleRemoveMembership(student) {
    if (!student?.membership_id) return;
    const ok = window.confirm(
      `Remove ${student.full_name} from ${student.house_name || "this house"}?`
    );
    if (!ok) return;

    try {
      setRemovingId(student.membership_id);
      await removeStudentHouseMembership(student.membership_id);
      toast.success(`${student.full_name} removed from house`);
      setSelectedMap((prev) => {
        const next = new Map(prev);
        next.delete(Number(student.student_id));
        return next;
      });
      await refreshAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to remove membership");
    } finally {
      setRemovingId(null);
    }
  }

  // Group allocations by classroom_id when teacher has >1 class-teacher classrooms & "All" selected
  async function submitBulkByClassroom(allocations) {
    if (allocations.length > 200) {
      toast.error("Maximum 200 students can be allocated in a single batch.");
      return;
    }
    if (bulkAllocatedDate && !/^\d{4}-\d{2}-\d{2}$/.test(bulkAllocatedDate)) {
      toast.error("Please enter a valid allocation date with a 4-digit year.");
      return;
    }

    const byClassroom = new Map();
    allocations.forEach((item) => {
      const stu = selectedMap.get(Number(item.student_id));
      const clsKey = selectedClassroomId
        ? Number(selectedClassroomId)
        : stu?.classroom_id
        ? Number(stu.classroom_id)
        : "DEFAULT";
      if (!byClassroom.has(clsKey)) byClassroom.set(clsKey, []);
      byClassroom.get(clsKey).push(item);
    });

    let totalAllocated = 0;
    let totalSkipped = 0;

    for (const [clsKey, groupAllocs] of byClassroom.entries()) {
      const payload = {
        ...(clsKey !== "DEFAULT" ? { classroom_id: Number(clsKey) } : {}),
        academic_year: academicYear,
        allocated_date: bulkAllocatedDate || getTodayLocalISO(),
        overwrite_existing: Boolean(overwriteExisting),
        allocations: groupAllocs,
      };
      const res = await allocateStudentsBulkToHouses(payload);
      const data = res?.resources?.data || {};
      totalAllocated += Number(data.allocated_count ?? groupAllocs.length);
      totalSkipped += Number(data.skipped_count ?? 0);
    }

    if (totalSkipped > 0) {
      toast.success(`Allocated ${totalAllocated} student(s), skipped ${totalSkipped} already allocated.`);
    } else {
      toast.success(`Successfully allocated ${totalAllocated} student(s).`);
    }
    clearSelection();
    await refreshAll();
  }

  async function handleBulkAssignToHouse() {
    if (!bulkHouseId) {
      toast.error("Please choose a house to assign.");
      return;
    }
    const targetHouse = activeHouses.find((h) => Number(h.house_id) === Number(bulkHouseId));
    const eligible = selectedStudentsList.filter((stu) => {
      if (!stu.is_allocated) return true;
      return overwriteExisting && Number(stu.house_id) !== Number(bulkHouseId);
    });

    if (eligible.length === 0) {
      toast.error(
        overwriteExisting
          ? "Selected students are already in this house."
          : "Selected students are already allocated. Enable overwrite to reassign."
      );
      return;
    }

    if (targetHouse && eligible.length > Number(targetHouse.available_capacity)) {
      toast.error(
        `${targetHouse.house_name} only has ${targetHouse.available_capacity} slot(s) remaining (need ${eligible.length}).`
      );
      return;
    }

    try {
      setSubmittingBulk(true);
      const allocations = eligible.map((s) => ({
        student_id: Number(s.student_id),
        house_id: Number(bulkHouseId),
      }));
      await submitBulkByClassroom(allocations);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Bulk allocation failed");
    } finally {
      setSubmittingBulk(false);
    }
  }

  async function handleAutoDistribute() {
    const { allocations, error: distError } = buildBalancedAllocations(
      selectedIds,
      selectedStudentsList,
      activeHouses,
      overwriteExisting
    );
    if (distError) {
      toast.error(distError);
      return;
    }

    try {
      setSubmittingBulk(true);
      await submitBulkByClassroom(allocations);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Auto-distribution failed");
    } finally {
      setSubmittingBulk(false);
    }
  }

  if (accessDenied) {
    return (
      <div className="p-3 sm:p-4 md:p-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center max-w-xl mx-auto mt-6">
          <div className="w-14 h-14 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center mx-auto mb-4">
            <LuShieldAlert className="w-7 h-7 text-[#f86730]" />
          </div>
          <h1 className="text-lg font-bold text-[#0F172A]">Class Teacher Access Only</h1>
          <p className="text-xs sm:text-sm text-gray-600 mt-1.5">
            House Allocation is only available for teachers assigned as a Class Teacher in an active academic session.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 md:p-6 pb-24">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">Class House Allocation</h1>
            <p className="text-xs text-gray-600">
              Assign and manage campus houses for students in your class
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {classrooms.length > 1 && (
              <select
                value={selectedClassroomId}
                onChange={(e) => {
                  setSelectedClassroomId(e.target.value);
                  clearSelection();
                }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-xs sm:text-sm bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
              >
                <option value="">All My Classrooms</option>
                {classrooms.map((c) => (
                  <option key={c.classroom_id} value={c.classroom_id}>
                    {c.class_name}{c.section_name ? ` • ${c.section_name}` : ""}
                  </option>
                ))}
              </select>
            )}

            <select
              value={academicYear}
              onChange={(e) => {
                setAcademicYear(e.target.value);
                clearSelection();
              }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-xs sm:text-sm bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
            >
              {getAcademicYearOptions().map((ay) => (
                <option key={ay} value={ay}>
                  AY {ay}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={refreshAll}
              disabled={loading || housesLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-xs sm:text-sm font-medium transition-all shadow-sm disabled:opacity-50"
            >
              <LuRefreshCw className={`w-4 h-4 ${loading || housesLoading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="border border-gray-200 rounded-xl p-3.5 bg-gray-50/60 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-gray-500">Total Students</div>
                <div className="text-2xl font-bold text-[#0F172A] mt-0.5">{summary.total_students ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#0F172A]/5 text-[#0F172A]">
                <LuUsers className="w-5 h-5" />
              </div>
            </div>

            <div className="border border-green-200 rounded-xl p-3.5 bg-green-50/40 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-green-700">Allocated</div>
                <div className="text-2xl font-bold text-green-700 mt-0.5">{summary.allocated_count ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-green-100 text-green-700">
                <LuCircleCheck className="w-5 h-5" />
              </div>
            </div>

            <div className="border border-orange-200 rounded-xl p-3.5 bg-orange-50/40 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-[#f86730]">Unallocated</div>
                <div className="text-2xl font-bold text-[#f86730] mt-0.5">{summary.unallocated_count ?? 0}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-orange-100 text-[#f86730]">
                <LuBox className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* House Capacity Cards */}
          {activeHouses.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Campus Houses & Capacity
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {activeHouses.map((h) => {
                  const totalCap = Number(h.capacity_limit || 0);
                  const used = Number(h.total_students || 0);
                  const pct = totalCap > 0 ? Math.min(100, Math.round((used / totalCap) * 100)) : 0;
                  const chipKey = `HOUSE_${h.house_id}`;
                  const isFiltered = filterMode === chipKey;
                  const color = h.house_color || "#64748B";
                  return (
                    <button
                      type="button"
                      key={h.house_id}
                      onClick={() => setFilterMode(isFiltered ? "ALL" : chipKey)}
                      className={`text-left border rounded-xl p-3 transition-all ${
                        isFiltered
                          ? "border-[#f86730] bg-[#f86730]/5 shadow-sm"
                          : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-sm"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: color }}
                          />
                          <span className="font-semibold text-sm text-[#0F172A] truncate">
                            {h.house_name}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 shrink-0">
                          {h.available_capacity} left
                        </span>
                      </div>
                      {h.motto && (
                        <div className="text-[11px] text-gray-500 truncate mb-2">{h.motto}</div>
                      )}
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-gray-500">
                        <span>{used} assigned</span>
                        <span>Cap: {totalCap}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="border border-gray-200 rounded-xl p-3.5 bg-gray-50/50 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterMode("ALL")}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  filterMode === "ALL"
                    ? "bg-[#f86730] text-white border-[#f86730] shadow-sm"
                    : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                }`}
              >
                All ({summary.total_students ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("UNALLOCATED")}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  filterMode === "UNALLOCATED"
                    ? "bg-[#f86730] text-white border-[#f86730] shadow-sm"
                    : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                }`}
              >
                Unallocated ({summary.unallocated_count ?? 0})
              </button>
              {activeHouses.map((h) => {
                const key = `HOUSE_${h.house_id}`;
                const active = filterMode === key;
                return (
                  <button
                    key={h.house_id}
                    type="button"
                    onClick={() => setFilterMode(active ? "ALL" : key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      active
                        ? "bg-[#f86730] text-white border-[#f86730] shadow-sm"
                        : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: active ? "#ffffff" : h.house_color || "#64748B" }}
                    />
                    {h.house_name}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200/70">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <LuSearch className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search student name, roll #, or adm #..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs sm:text-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={selectUnallocatedVisible}
                  className="px-3 py-1.5 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-xs font-medium transition"
                >
                  Select Unallocated
                </button>
                {(filterMode !== "ALL" || searchInput) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilterMode("ALL");
                      setSearchInput("");
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-[#f86730] hover:underline"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Roster Table */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-[#0F172A]/5 text-[#0F172A]">
                  <tr>
                    <th className="px-3 py-2.5 text-left w-10">
                      <input
                        type="checkbox"
                        className="accent-[#f86730]"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Select all visible students"
                      />
                    </th>
                    <th className="text-left px-3 py-2.5 font-semibold text-xs">Roll #</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-xs">Student</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-xs">Class</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-xs">House</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-xs">Allocated Date</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-xs">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    [...Array(8)].map((_, i) => (
                      <tr key={i} className="animate-pulse odd:bg-white even:bg-gray-50">
                        {Array.from({ length: 7 }).map((__, j) => (
                          <td key={j} className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                        ))}
                      </tr>
                    ))
                  ) : students.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-10 text-center text-gray-500 text-sm">
                        No students found for the current filters.
                      </td>
                    </tr>
                  ) : (
                    students.map((s) => {
                      const sid = Number(s.student_id);
                      const checked = selectedMap.has(sid);
                      const displayName =
                        s.full_name ||
                        [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" ") ||
                        "Student";
                      return (
                        <tr
                          key={sid}
                          className={`transition-colors odd:bg-white even:bg-gray-50 hover:bg-[#f86730]/5 ${
                            checked ? "bg-[#f86730]/5" : ""
                          }`}
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              className="accent-[#f86730]"
                              checked={checked}
                              onChange={() => toggleStudentSelection(s)}
                            />
                          </td>
                          <td className="px-3 py-2.5 font-medium text-gray-700">
                            {s.roll_number || "-"}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-[#0F172A]">{displayName}</div>
                            {s.admission_number && (
                              <div className="text-[11px] text-gray-500">Adm: {s.admission_number}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-gray-700 whitespace-nowrap">
                            {s.class_name}{s.section_name ? ` • ${s.section_name}` : ""}
                          </td>
                          <td className="px-3 py-2.5">
                            {s.is_allocated && s.house_name ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white border border-gray-200 text-[#0F172A]">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: s.house_color || "#2563EB" }}
                                />
                                {s.house_name}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                Unallocated
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-gray-600 whitespace-nowrap">
                            {s.allocated_date || "-"}
                          </td>
                          <td className="px-3 py-2.5">
                            {!s.is_allocated ? (
                              <button
                                type="button"
                                onClick={() => openModal("allocate", s)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-xs font-medium transition"
                              >
                                <LuPlus className="w-3.5 h-3.5" />
                                Allocate
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openModal("edit", s)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-xs font-medium transition"
                                >
                                  <LuPencil className="w-3 h-3" />
                                  Change
                                </button>
                                <button
                                  type="button"
                                  disabled={removingId === s.membership_id}
                                  onClick={() => handleRemoveMembership(s)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-600 text-red-600 hover:bg-red-600 hover:text-white text-xs font-medium transition disabled:opacity-50"
                                >
                                  <LuTrash2 className="w-3 h-3" />
                                  Remove
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {!loading && (pagination.total_pages > 1 || students.length > 0) && (
              <div className="px-4 py-3 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm bg-white">
                <div className="text-xs text-gray-600">
                  Page {pagination.page || page} of {pagination.total_pages || 1} • Total {pagination.total ?? students.length}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={loading || (pagination.page || page) <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3.5 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={loading || (pagination.page || page) >= (pagination.total_pages || 1)}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3.5 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 lg:left-72 z-40">
          <div className="max-w-5xl mx-auto bg-[#0F172A] text-white rounded-xl shadow-xl border border-slate-700 p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-2.5 py-1 rounded-full bg-[#f86730] text-white text-xs font-bold">
                {selectedIds.length} selected
              </span>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-[#f86730]"
                  checked={overwriteExisting}
                  onChange={(e) => setOverwriteExisting(e.target.checked)}
                />
                Overwrite existing
              </label>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                <LuCalendar className="w-3.5 h-3.5 text-slate-400" />
                <input
                  type="date"
                  max="9999-12-31"
                  value={bulkAllocatedDate}
                  onChange={(e) => setBulkAllocatedDate(clampFourDigitYear(e.target.value))}
                  className="rounded-md border border-slate-600 bg-slate-800 text-white px-2 py-1 text-xs outline-none focus:border-[#f86730]"
                />
              </div>
              <button
                type="button"
                onClick={clearSelection}
                className="text-xs text-slate-300 hover:text-white underline"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkHouseId}
                onChange={(e) => setBulkHouseId(e.target.value)}
                className="rounded-lg border border-slate-600 bg-slate-800 text-white px-3 py-1.5 text-xs outline-none focus:border-[#f86730]"
              >
                <option value="">Choose House...</option>
                {activeHouses.map((h) => (
                  <option key={h.house_id} value={h.house_id}>
                    {h.house_name} ({h.available_capacity} left)
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={submittingBulk || !bulkHouseId}
                onClick={handleBulkAssignToHouse}
                className="px-3.5 py-1.5 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-xs font-semibold transition disabled:opacity-50"
              >
                {submittingBulk ? "Saving..." : "Assign to House"}
              </button>

              <button
                type="button"
                disabled={submittingBulk || activeHouses.length === 0}
                onClick={handleAutoDistribute}
                className="px-3.5 py-1.5 rounded-lg bg-white text-[#0F172A] hover:bg-slate-100 text-xs font-semibold transition disabled:opacity-50"
              >
                Auto-Distribute Evenly
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Student Allocate / Edit Modal */}
      {modalState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 bg-[#0F172A]/5 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {modalState.mode === "allocate" ? "Allocate Student to House" : "Update House Membership"}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-lg text-gray-500 hover:bg-gray-200"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-4 space-y-4">
              <div className="text-xs bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-1 text-gray-600">
                <div>
                  <span className="font-semibold text-[#0F172A]">Student:</span>{" "}
                  {modalState.student.full_name}
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">Class:</span>{" "}
                  {modalState.student.class_name}
                  {modalState.student.section_name ? ` • ${modalState.student.section_name}` : ""}
                  {modalState.student.roll_number ? ` • Roll ${modalState.student.roll_number}` : ""}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Select House <span className="text-red-500">*</span>
                </label>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {activeHouses.map((h) => {
                    const checked = String(modalHouseId) === String(h.house_id);
                    const isSameHouse = Number(modalState.student.house_id) === Number(h.house_id);
                    const full = !isSameHouse && Number(h.available_capacity) <= 0;
                    return (
                      <label
                        key={h.house_id}
                        className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition ${
                          checked
                            ? "border-[#f86730] bg-[#f86730]/5"
                            : full
                            ? "border-gray-200 bg-gray-50 opacity-60 cursor-not-allowed"
                            : "border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="modalHouse"
                            disabled={full}
                            checked={checked}
                            onChange={() => setModalHouseId(String(h.house_id))}
                            className="accent-[#f86730]"
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: h.house_color || "#2563EB" }}
                          />
                          <span className="font-semibold text-[#0F172A]">{h.house_name}</span>
                        </div>
                        <span className="text-gray-500 font-medium">
                          {h.available_capacity} left
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                    Allocated Date
                  </label>
                  <input
                    type="date"
                    max="9999-12-31"
                    value={modalDate}
                    onChange={(e) => setModalDate(clampFourDigitYear(e.target.value))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs sm:text-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                  />
                </div>

                {modalState.mode === "edit" && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      Membership Status
                    </label>
                    <select
                      value={modalStatus}
                      onChange={(e) => setModalStatus(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs sm:text-sm bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="TRANSFERRED">TRANSFERRED</option>
                      <option value="INACTIVE">INACTIVE</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submittingModal}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingModal || !modalHouseId}
                  className="px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-xs font-medium transition disabled:opacity-50"
                >
                  {submittingModal
                    ? "Saving..."
                    : modalState.mode === "allocate"
                    ? "Confirm Allocate"
                    : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
