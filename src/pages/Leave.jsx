import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import {
  getStudentLeaveList,
  manageStudentLeave,
} from "../Utility/leaveApi";

export default function Leave() {
  const [studentLeaves, setStudentLeaves] = useState([]);
  const [loadingStudentLeaves, setLoadingStudentLeaves] = useState(false);
  const [actioningId, setActioningId] = useState(null);

  // Pagination state
  const [studentPage, setStudentPage] = useState(1);
  const itemsPerPage = 10;

  // Paginated data for student leaves
  const paginatedStudentLeaves = useMemo(() => {
    const start = (studentPage - 1) * itemsPerPage;
    const end = start + itemsPerPage;
    return studentLeaves.slice(start, end);
  }, [studentLeaves, studentPage]);

  // Total pages
  const studentTotalPages = Math.ceil(studentLeaves.length / itemsPerPage);

  useEffect(() => {
    refreshStudentLeaves();
  }, []);

  // Reset page when data changes
  useEffect(() => {
    setStudentPage(1);
  }, [studentLeaves.length]);

  async function refreshStudentLeaves() {
    try {
      setLoadingStudentLeaves(true);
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
      setLoadingStudentLeaves(false);
    }
  }

  async function handleStudentLeaveAction(id, status) {
    let remark = "";
    if (status === "Rejected") {
      const input = prompt("Add remark (optional)");
      if (input === null) return;
      remark = input.trim();
    }
    try {
      setActioningId(id);
      await manageStudentLeave(id, { status, remark });
      toast.success(`Student leave ${status.toLowerCase()} successfully`);
      refreshStudentLeaves();
    } catch (e) {
      toast.error(e?.response?.data?.message || `Failed to ${status.toLowerCase()} leave`);
    } finally {
      setActioningId(null);
    }
  }

  return (
    <div className="p-3 md:p-4 space-y-4 font-sans bg-[#F8FAFC] min-h-screen">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Leave Management</h1>
              <p className="text-sm text-gray-500 mt-0.5">Manage student leave applications for your classes</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-gray-800">Student Leave Requests</h2>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {studentLeaves.length > 0 
                      ? `${studentLeaves.length} student requests` 
                      : "Student leave requests for your classes"}
                  </p>
                </div>
                <button
                  onClick={refreshStudentLeaves}
                  className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 transition bg-white text-gray-600"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  Refresh
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Student</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Class</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Type</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">From</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">To</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Reason</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingStudentLeaves ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-sm">
                        <div className="inline-block animate-spin rounded-full h-6 w-6 border-2 border-[#f86730] border-t-transparent"></div>
                        <p className="mt-2">Loading...</p>
                      </td>
                    </tr>
                  ) : paginatedStudentLeaves?.length ? (
                    paginatedStudentLeaves.map((s) => (
                      <tr key={s.student_leave_id} className="border-b border-gray-50 hover:bg-gray-50/50 transition">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-gray-800">
                            {s.first_name} {s.last_name}
                          </div>
                          <div className="text-xs text-gray-500">Adm: {s.admission_number}</div>
                        </td>
                        <td className="px-4 py-2.5 text-gray-600">
                          {s.class_name} - {s.section_name}
                        </td>
                        <td className="px-4 py-2.5 capitalize text-gray-600">{s.leave_type}</td>
                        <td className="px-4 py-2.5 text-gray-600">{s.start_date}</td>
                        <td className="px-4 py-2.5 text-gray-600">{s.end_date}</td>
                        <td className="px-4 py-2.5 text-gray-600 max-w-[160px] truncate" title={s.reason}>{s.reason}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              s.leave_status === "Approved"
                                ? "bg-green-50 text-green-700"
                                : s.leave_status === "Rejected"
                                ? "bg-red-50 text-red-700"
                                : "bg-yellow-50 text-yellow-700"
                            }`}
                          >
                            {s.leave_status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex gap-1.5">
                            <button
                              disabled={actioningId === s.student_leave_id || s.leave_status !== "Pending"}
                              onClick={() => handleStudentLeaveAction(s.student_leave_id, "Approved")}
                              className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                                actioningId === s.student_leave_id || s.leave_status !== "Pending"
                                  ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                                  : "bg-green-50 text-green-700 hover:bg-green-100"
                              }`}
                            >
                              Approve
                            </button>
                            <button
                              disabled={actioningId === s.student_leave_id || s.leave_status !== "Pending"}
                              onClick={() => handleStudentLeaveAction(s.student_leave_id, "Rejected")}
                              className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                                actioningId === s.student_leave_id || s.leave_status !== "Pending"
                                  ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                                  : "bg-red-50 text-red-700 hover:bg-red-100"
                              }`}
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-gray-500 text-sm">
                        No student leave requests
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {/* Student Leaves Pagination */}
              {!loadingStudentLeaves && studentLeaves.length > 0 && studentTotalPages > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-t border-gray-100">
                  <div className="text-sm text-gray-500">
                    Showing {((studentPage - 1) * itemsPerPage) + 1} to{' '}
                    {Math.min(studentPage * itemsPerPage, studentLeaves.length)} of {studentLeaves.length}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setStudentPage(prev => Math.max(prev - 1, 1))}
                      disabled={studentPage === 1}
                      className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition bg-white text-gray-600"
                    >
                      Previous
                    </button>
                    <span className="px-3 py-1.5 text-sm text-gray-500">
                      Page {studentPage} of {studentTotalPages}
                    </span>
                    <button
                      onClick={() => setStudentPage(prev => Math.min(prev + 1, studentTotalPages))}
                      disabled={studentPage === studentTotalPages}
                      className="px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition bg-white text-gray-600"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
      </div>
    </div>
  );
}