import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { LuRefreshCw, LuX } from "react-icons/lu";
import { getStudentLeaveList, manageStudentLeave } from "../Utility/leaveApi";

function formatDate(dt) {
  if (!dt) return "-";
  const d = new Date(dt);
  return Number.isNaN(d.getTime())
    ? String(dt)
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Leave() {
  const [studentLeaves, setStudentLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actioningId, setActioningId] = useState(null);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [classFilter, setClassFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const itemsPerPage = 10;

  const [modalAction, setModalAction] = useState(null);
  const [remarkInput, setRemarkInput] = useState("");

  async function refreshStudentLeaves() {
    try {
      setLoading(true);
      const res = await getStudentLeaveList();
      const arr = Array.isArray(res?.resources?.data?.leaveList)
        ? res.resources.data.leaveList
        : Array.isArray(res?.resources?.data)
        ? res.resources.data
        : Array.isArray(res?.data?.leaveList)
        ? res.data.leaveList
        : Array.isArray(res?.data)
        ? res.data
        : [];
      setStudentLeaves(arr);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Failed to load student leaves");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshStudentLeaves();
  }, []);

  const classOptions = useMemo(() => {
    const map = new Map();
    studentLeaves.forEach((s) => {
      if (!s.classroom_id && !s.class_name) return;
      const key = String(s.classroom_id || `${s.class_name}-${s.section_name || ""}`);
      if (!map.has(key)) {
        map.set(key, `${s.class_name || ""}${s.section_name ? ` • ${s.section_name}` : ""}`);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [studentLeaves]);

  const counts = useMemo(() => {
    const total = studentLeaves.length;
    const pending = studentLeaves.filter((s) => (s.leave_status || "").toLowerCase() === "pending").length;
    const approved = studentLeaves.filter((s) => (s.leave_status || "").toLowerCase() === "approved").length;
    const rejected = studentLeaves.filter((s) => (s.leave_status || "").toLowerCase() === "rejected").length;
    return { total, pending, approved, rejected };
  }, [studentLeaves]);

  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentLeaves.filter((s) => {
      if (statusFilter !== "ALL" && (s.leave_status || "").toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      const clsKey = String(s.classroom_id || `${s.class_name || ""}-${s.section_name || ""}`);
      if (classFilter !== "ALL" && clsKey !== classFilter) {
        return false;
      }
      if (q) {
        const fullName = [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" ");
        const hay = `${fullName} ${s.admission_number || ""} ${s.leave_type || ""} ${s.reason || ""} ${s.remark || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [studentLeaves, statusFilter, classFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredLeaves.length / itemsPerPage));
  const paginatedLeaves = useMemo(() => {
    const start = (page - 1) * itemsPerPage;
    return filteredLeaves.slice(start, start + itemsPerPage);
  }, [filteredLeaves, page]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, classFilter, search, studentLeaves.length]);

  function openActionModal(leave, status) {
    setModalAction({ leave, status });
    setRemarkInput(status === "Approved" ? "Handled by teacher" : "");
  }

  function closeActionModal() {
    if (actioningId != null) return;
    setModalAction(null);
    setRemarkInput("");
  }

  async function confirmStudentLeaveAction(e) {
    e?.preventDefault?.();
    if (!modalAction?.leave) return;
    const { leave, status } = modalAction;
    try {
      setActioningId(leave.student_leave_id);
      await manageStudentLeave(leave.student_leave_id, {
        status,
        remark: remarkInput.trim() || (status === "Approved" ? "Handled by teacher" : ""),
      });
      toast.success(`Student leave ${status.toLowerCase()} successfully`);
      setModalAction(null);
      setRemarkInput("");
      await refreshStudentLeaves();
    } catch (err) {
      toast.error(err?.response?.data?.message || `Failed to ${status.toLowerCase()} leave`);
    } finally {
      setActioningId(null);
    }
  }

  return (
    <div className="p-3 sm:p-4 md:p-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">Student Leave Requests</h1>
            <p className="text-xs text-gray-600">Review, approve, or reject leave requests submitted by students in your classes</p>
          </div>
          <button
            type="button"
            onClick={refreshStudentLeaves}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#f86730] hover:bg-[#e55a29] text-white text-sm font-medium transition-all shadow-sm disabled:opacity-50"
          >
            <LuRefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: "ALL", label: "All", count: counts.total },
                { key: "Pending", label: "Pending", count: counts.pending },
                { key: "Approved", label: "Approved", count: counts.approved },
                { key: "Rejected", label: "Rejected", count: counts.rejected },
              ].map((item) => {
                const active = statusFilter.toLowerCase() === item.key.toLowerCase();
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setStatusFilter(item.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      active
                        ? "bg-[#f86730] text-white border-[#f86730] shadow-sm"
                        : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                        active ? "bg-white/20 text-white" : "bg-gray-200 text-gray-700"
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-xs sm:text-sm bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
              >
                <option value="ALL">All Classes</option>
                {classOptions.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, admission no, reason..."
                className="border border-gray-300 rounded-lg px-3 py-2 text-xs sm:text-sm w-60 bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
              />

              {(statusFilter !== "ALL" || classFilter !== "ALL" || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("ALL");
                    setClassFilter("ALL");
                    setSearch("");
                  }}
                  className="text-xs font-medium text-gray-600 hover:text-[#f86730] hover:underline px-1.5"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="min-w-full text-sm">
              <thead className="bg-[#0F172A]/5 text-[#0F172A]">
                <tr>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Sr No.</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Student</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Class</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Type</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Dates</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Reason</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Status</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Remark</th>
                  <th className="text-left px-3 py-2.5 font-semibold text-xs">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  [...Array(6)].map((_, i) => (
                    <tr key={i} className="animate-pulse odd:bg-white even:bg-gray-50">
                      {Array.from({ length: 9 }).map((__, j) => (
                        <td key={j} className="px-3 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                      ))}
                    </tr>
                  ))
                ) : paginatedLeaves.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-gray-500 text-sm">
                      No student leave requests found
                    </td>
                  </tr>
                ) : (
                  paginatedLeaves.map((s, idx) => {
                    const fullName = [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" ") || "Student";
                    const statusLower = (s.leave_status || "").toLowerCase();
                    const isPending = statusLower === "pending";
                    return (
                      <tr key={s.student_leave_id} className="hover:bg-[#f86730]/5 odd:bg-white even:bg-gray-50 transition-colors">
                        <td className="px-3 py-2.5 text-gray-700 font-medium">
                          {(page - 1) * itemsPerPage + idx + 1}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[#0F172A] capitalize">{fullName}</div>
                          {s.admission_number && (
                            <div className="text-[11px] text-gray-500">Adm: {s.admission_number}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-gray-700 whitespace-nowrap">
                          {s.class_name}{s.section_name ? ` • ${s.section_name}` : ""}
                        </td>
                        <td className="px-3 py-2.5 capitalize text-gray-700">{s.leave_type || "-"}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="text-xs font-medium text-gray-800">
                            {formatDate(s.start_date)} → {formatDate(s.end_date)}
                          </div>
                          {s.created_at && (
                            <div className="text-[11px] text-gray-500">Applied: {formatDate(s.created_at)}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-gray-700 max-w-[200px]">
                          <div className="line-clamp-2 text-xs whitespace-pre-wrap break-words">
                            {s.reason?.trim() || "-"}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                              statusLower === "approved"
                                ? "bg-green-100 text-green-700 border-green-200"
                                : statusLower === "rejected"
                                ? "bg-red-100 text-red-700 border-red-200"
                                : "bg-amber-100 text-amber-800 border-amber-200"
                            }`}
                          >
                            {s.leave_status || "Pending"}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-gray-600 max-w-[160px] break-words">
                          {s.remark?.trim() || "-"}
                        </td>
                        <td className="px-3 py-2.5">
                          {isPending ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={actioningId === s.student_leave_id}
                                onClick={() => openActionModal(s, "Approved")}
                                className="px-2.5 py-1 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-medium transition disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={actioningId === s.student_leave_id}
                                onClick={() => openActionModal(s, "Rejected")}
                                className="px-2.5 py-1 rounded-lg border border-red-600 text-red-600 hover:bg-red-600 hover:text-white text-xs font-medium transition disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={actioningId === s.student_leave_id}
                              onClick={() => openActionModal(s, statusLower === "approved" ? "Rejected" : "Approved")}
                              className="px-2.5 py-1 rounded-lg border border-[#0F172A] text-[#0F172A] hover:bg-[#0F172A] hover:text-white text-xs font-medium transition disabled:opacity-50"
                            >
                              Update
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loading && filteredLeaves.length > 0 && (
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div className="text-xs text-gray-600">
                Page {page} of {totalPages} • Total {filteredLeaves.length}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3.5 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3.5 py-1.5 rounded-lg border border-[#f86730] text-[#f86730] hover:bg-[#f86730] hover:text-white text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#f86730]"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {modalAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-md overflow-hidden">
            <div className="px-4 py-3 bg-[#0F172A]/5 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {modalAction.status === "Approved" ? "Approve Student Leave" : "Reject Student Leave"}
              </h3>
              <button
                type="button"
                onClick={closeActionModal}
                className="p-1 rounded-lg text-gray-500 hover:bg-gray-200"
              >
                <LuX className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={confirmStudentLeaveAction} className="p-4 space-y-3">
              <div className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-1">
                <div>
                  <span className="font-semibold text-[#0F172A]">Student:</span>{" "}
                  {[modalAction.leave.first_name, modalAction.leave.middle_name, modalAction.leave.last_name]
                    .filter(Boolean)
                    .join(" ")}
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">Dates:</span>{" "}
                  {formatDate(modalAction.leave.start_date)} → {formatDate(modalAction.leave.end_date)}
                </div>
                <div>
                  <span className="font-semibold text-[#0F172A]">Reason:</span>{" "}
                  {modalAction.leave.reason?.trim() || "-"}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Remark (optional)
                </label>
                <textarea
                  rows={3}
                  value={remarkInput}
                  onChange={(e) => setRemarkInput(e.target.value)}
                  placeholder="Enter remark..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeActionModal}
                  disabled={actioningId != null}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actioningId != null}
                  className={`px-4 py-2 rounded-lg text-white text-xs font-medium transition disabled:opacity-50 ${
                    modalAction.status === "Approved"
                      ? "bg-green-600 hover:bg-green-700"
                      : "bg-red-600 hover:bg-red-700"
                  }`}
                >
                  {actioningId != null
                    ? "Saving..."
                    : modalAction.status === "Approved"
                    ? "Confirm Approve"
                    : "Confirm Reject"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
