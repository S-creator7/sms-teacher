import { useEffect, useState } from "react";
import { useNavigate, useParams, Link, useLocation } from "react-router-dom";
import { getSchedulerResults, submitBatchResults, updateBatchResults, getTeacherExams } from "../Utility/examApi";
import toast from "react-hot-toast";
import { getStudentList } from "../Utility/dashboardApi";
import { ArrowLeft } from "lucide-react";

export default function ExamResultEntry() {
  const { schedulerId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const passed = (location?.state || {});

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [meta, setMeta] = useState({ total_marks: 0, exam_name: "Exam", subject_name: "-", class_name: "-", section_name: "-" });
  const [rows, setRows] = useState([]);
  const [ids, setIds] = useState({
    scheduler_id: schedulerId,
    exam_id: passed?.exam_id || "",
    subject_id: passed?.subject_id || "",
    classroom_id: passed?.classroom_id || "",
  });

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  async function load({ resetPage = true } = {}) {
    try {
      setLoading(true);
      setError("");
      const res = await getSchedulerResults(schedulerId);
      const resultList = Array.isArray(res?.resources?.data) ? res.resources.data : [];
      const first = resultList[0] || {};
      let classroom_id = passed?.classroom_id || first.classroom_id || first.classroomId || "";

      let nextMeta = {
        exam_name: first.exam_name || passed?.exam_name,
        subject_name: first.subject_name || passed?.subject_name,
        class_name: first.class_name || passed?.class_name,
        section_name: first.section_name || passed?.section_name,
        total_marks: first.total_marks ?? passed?.total_marks,
        pass_marks: first.pass_marks ?? passed?.pass_marks,
        exam_date: first.exam_date || passed?.exam_date,
      };

      setIds((prev) => ({
        scheduler_id: schedulerId,
        exam_id: prev.exam_id || first.exam_id || first.examId || "",
        subject_id: prev.subject_id || first.subject_id || first.subjectId || "",
        classroom_id: prev.classroom_id || classroom_id || "",
      }));

      const existingByStudent = new Map();
      for (const r of resultList) {
        if (r && r.student_id != null) {
          existingByStudent.set(String(r.student_id), r);
        }
      }

      if (!nextMeta.class_name || !nextMeta.section_name || nextMeta.total_marks == null || !classroom_id) {
        try {
          const exLimit = 50;
          let found;
          for (const f of ["past", "upcoming"]) {
            if (found) break;
            let page = 1;
            let totalPages = 1;
            do {
              const ex = await getTeacherExams({ filter: f, page, limit: exLimit });
              const exams = Array.isArray(ex?.resources?.data?.exams) ? ex.resources.data.exams : [];
              for (const e of exams) {
                if (String(e.scheduler_id) === String(schedulerId)) { found = e; break; }
              }
              const pg = ex?.resources?.data?.pagination;
              totalPages = Math.max(1, Number(pg?.total_pages || 1));
              page += 1;
            } while (!found && page <= totalPages && page <= 10);
          }
          if (found) {
            nextMeta = {
              exam_name: nextMeta.exam_name || found.exam_name,
              subject_name: nextMeta.subject_name || found.subject_name,
              class_name: nextMeta.class_name || found.class_name,
              section_name: nextMeta.section_name || found.section_name,
              total_marks: nextMeta.total_marks ?? found.total_marks,
              pass_marks: nextMeta.pass_marks ?? found.pass_marks,
              exam_date: nextMeta.exam_date || found.exam_date,
            };
            classroom_id = classroom_id || found.classroom_id;
          }
        } catch (_) { /* ignore */ }
      }

      setMeta({
        exam_name: nextMeta.exam_name || "Exam",
        subject_name: nextMeta.subject_name || "-",
        class_name: nextMeta.class_name || "-",
        section_name: nextMeta.section_name || "-",
        total_marks: nextMeta.total_marks,
        pass_marks: nextMeta.pass_marks,
        exam_date: nextMeta.exam_date,
      });

      let students = [];
      if (classroom_id) {
        try {
          const sres = await getStudentList(classroom_id);
          const sdata = Array.isArray(sres?.resources?.data) ? sres.resources.data : [];
          students = sdata.map((s) => ({
            student_id: s.student_id,
            roll_no: s.roll_number || s.roll_no,
            student_name: [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" ").trim(),
          }));
        } catch (_) {
          students = resultList
            .filter((s) => s.student_id != null)
            .map((s) => ({ student_id: s.student_id, roll_no: s.roll_number || s.roll_no, student_name: s.student_name }));
        }
      }

      const merged = students.map((stu) => {
        const ex = existingByStudent.get(String(stu.student_id));
        const initMarks = ex?.obtained_marks ?? "";
        const initRemarks = ex?.remarks ?? "";
        return {
          result_id: ex?.result_id,
          student_id: stu.student_id,
          roll_no: stu.roll_no,
          student_name: stu.student_name,
          marks_obtained: initMarks,
          remarks: initRemarks,
          initial_marks: initMarks,
          initial_remarks: initRemarks,
        };
      });
      setRows(merged);
      if (resetPage) setCurrentPage(1);
    } catch (e) {
      setError(e?.response?.data?.message || e.message || "Failed to load students");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load({ resetPage: true }); }, [schedulerId]);

  function updateRow(idx, field, value) {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      const max = Number(meta.total_marks) || undefined;

      const isRowDirty = (r) =>
        String(r.marks_obtained ?? "") !== String(r.initial_marks ?? "") ||
        String(r.remarks ?? "") !== String(r.initial_remarks ?? "");

      const dirtyExisting = rows.filter((r) => r.result_id != null && isRowDirty(r));
      const newRows = rows.filter((r) => r.result_id == null);

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const isExisting = r.result_id != null;
        if (isExisting && !isRowDirty(r)) continue;
        if (!isExisting && (r.marks_obtained === "" || r.marks_obtained === null || r.marks_obtained === undefined)) {
          continue;
        }
        if (isExisting && (r.marks_obtained === "" || r.marks_obtained === null || r.marks_obtained === undefined)) {
          toast.error(`Row ${i + 1}: Marks are required`);
          return;
        }
        const val = Number(r.marks_obtained);
        if (Number.isNaN(val)) {
          toast.error(`Row ${i + 1} (${r.student_name || r.roll_no}): Marks must be a valid number`);
          return;
        }
        if (val < 0) {
          toast.error(`Row ${i + 1} (${r.student_name || r.roll_no}): Marks cannot be negative`);
          return;
        }
        if (max !== undefined && !Number.isNaN(max) && val > max) {
          toast.error(`Row ${i + 1} (${r.student_name || r.roll_no}): Marks cannot exceed total (${max})`);
          return;
        }
        const decimals = (String(rawMarks).trim().split(".")[1] || "").length;
        if (decimals > 2) {
          toast.error(`Row ${i + 1} (${r.student_name || r.roll_no}): Marks can have at most 2 decimal places`);
          return;
        }
        if ((r.remarks ?? "").length > 500) {
          toast.error(`Row ${i + 1} (${r.student_name || r.roll_no}): Remarks cannot exceed 500 characters`);
          return;
        }

        const entry = {
          student_id: r.student_id,
          marks_obtained: val,
          remarks: r.remarks ?? "",
        };

        if (isExisting) {
          updatedResults.push(entry);
        } else {
          newResults.push(entry);
        }
      }

      if (newResults.length === 0 && updatedResults.length === 0) {
        if (rows.length > 0 && pendingUnfilledCount === 0) {
          toast("No changes detected.");
        } else {
          toast.error("Please enter or modify marks for at least one student before saving.");
        }
        return;
      }

      const emptyNewMarks = newRows.filter(
        (r) => r.marks_obtained === "" || r.marks_obtained === null || r.marks_obtained === undefined
      );

      if (newRows.length > 0 && dirtyExisting.length === 0 && emptyNewMarks.length > 0) {
        toast.error("Marks are required for all students.");
        return;
      }

      const newResults = newRows
        .filter((r) => r.marks_obtained !== "" && r.marks_obtained !== null && r.marks_obtained !== undefined)
        .map((r) => ({
          student_id: r.student_id,
          marks_obtained: Number(r.marks_obtained),
          remarks: r.remarks || "",
        }));

      const updateResults = dirtyExisting.map((r) => ({
        student_id: r.student_id,
        marks_obtained: Number(r.marks_obtained),
        remarks: r.remarks || "",
      }));

      if (newResults.length === 0 && updateResults.length === 0) {
        toast.error("No changes detected. Please enter or modify marks before saving.");
        return;
      }

      setSubmitting(true);
      if (newResults.length > 0) {
        await submitBatchResults(schedulerId, newResults);
      }
      if (updateResults.length > 0) {
        await updateBatchResults(schedulerId, updateResults);
      }
      toast.success(
        updateResults.length > 0 && newResults.length === 0
          ? "Marks updated successfully"
          : "Results saved successfully"
      );
      navigate(`/results/${schedulerId}`);
    } catch (e) {
      toast.error(e?.response?.data?.message || e.message || "Failed to save results");
      await load({ resetPage: false });
    } finally {
      setSubmitting(false);
    }
  }

  const handleBack = () => {
    navigate(-1);
  };

  // Pagination & progress calculations
  const savedCount = rows.filter((r) => r.result_id != null).length;
  const readyNewCount = rows.filter(
    (r) =>
      r.result_id == null &&
      r.marks_obtained !== "" &&
      r.marks_obtained !== null &&
      r.marks_obtained !== undefined &&
      String(r.marks_obtained).trim() !== ""
  ).length;
  const modifiedSavedCount = rows.filter((r) => {
    if (r.result_id == null) return false;
    const rawMarks = r.marks_obtained;
    const isBlank =
      rawMarks === "" ||
      rawMarks === null ||
      rawMarks === undefined ||
      String(rawMarks).trim() === "";
    const marksChanged = isBlank || Number(rawMarks) !== Number(r.original_marks);
    const remarksChanged = (r.remarks ?? "") !== (r.original_remarks ?? "");
    return marksChanged || remarksChanged;
  }).length;
  const readyCount = readyNewCount + modifiedSavedCount;
  const pendingCount = rows.length - savedCount - readyNewCount;

  const totalPages = Math.ceil(rows.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentRows = rows.slice(startIndex, endIndex);

  return (
    <div className="p-2 sm:p-3 md:p-4 bg-[#F8FAFC] min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          <div className="px-4 py-3 border-b bg-[#0F172A] rounded-t-xl flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <button
                onClick={handleBack}
                className="p-1.5 rounded-md hover:bg-white/10 text-white transition-colors duration-200 group"
                title="Go Back"
              >
                <ArrowLeft size={18} className="group-hover:scale-110 transition-transform duration-200" />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-semibold text-white">{meta.exam_name} • {meta.subject_name}</h1>
                <p className="text-[10px] text-gray-300">{meta.class_name} • Sec {meta.section_name} • Max {meta.total_marks ?? '-'}</p>
              </div>
            </div>
            <div className="flex gap-1.5">
              <Link 
                to={`/results/${schedulerId}`} 
                className="px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs transition-colors duration-200"
              >
                View Results
              </Link>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-3 sm:p-4">
            {error && (
              <div className="mb-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{error}</div>
            )}

            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead className="bg-gray-50 text-gray-700">
                  <tr>
                    <th className="text-left px-2 py-1.5 border-b font-semibold">#</th>
                    <th className="text-left px-2 py-1.5 border-b font-semibold">Roll No</th>
                    <th className="text-left px-2 py-1.5 border-b font-semibold">Student</th>
                    <th className="text-left px-2 py-1.5 border-b font-semibold">Marks</th>
                    <th className="text-left px-2 py-1.5 border-b font-semibold">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    [...Array(10)].map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        {Array.from({ length: 5 }).map((__, j) => (
                          <td key={j} className="px-2 py-2 border-b"><div className="h-3.5 bg-gray-100 rounded"/></td>
                        ))}
                      </tr>
                    ))
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-2 py-4 text-center text-gray-500 text-xs">No students</td>
                    </tr>
                  ) : (
                    currentRows.map((r, idx) => {
                      const globalIdx = startIndex + idx;
                      const isDirty =
                        r.result_id != null &&
                        (String(r.marks_obtained ?? "") !== String(r.initial_marks ?? "") ||
                          String(r.remarks ?? "") !== String(r.initial_remarks ?? ""));
                      return (
                        <tr key={r.student_id || idx} className={`hover:bg-gray-50/80 transition ${isDirty ? "bg-orange-50/40" : ""}`}>
                          <td className="px-2 py-1.5 border-b text-gray-500">{globalIdx + 1}</td>
                          <td className="px-2 py-1.5 border-b font-medium text-gray-800">{r.roll_no}</td>
                          <td className="px-2 py-1.5 border-b text-gray-700">
                            <div className="flex items-center gap-1.5">
                              <span>{r.student_name || '-'}</span>
                              {isModified ? (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium">Edited</span>
                              ) : isSaved ? (
                                <span className="px-1.5 py-0.5 rounded bg-green-50 text-green-700 border border-green-200 text-[10px] font-medium">Saved</span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-2 py-1.5 border-b w-28">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max={meta.total_marks || undefined}
                              value={r.marks_obtained}
                              onChange={(e) => updateRow(globalIdx, "marks_obtained", e.target.value)}
                              className="w-24 border border-gray-300 rounded-md px-1.5 py-0.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#f86730] focus:border-transparent transition"
                            />
                          </td>
                          <td className="px-2 py-1.5 border-b">
                            <input
                              value={r.remarks}
                              maxLength={500}
                              onChange={(e) => updateRow(globalIdx, "remarks", e.target.value)}
                              className="w-full border border-gray-300 rounded-md px-1.5 py-0.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#f86730] focus:border-transparent transition"
                              placeholder="Remarks"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {!loading && rows.length > itemsPerPage && (
              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-gray-100">
                <div className="text-xs text-gray-500">
                  Showing {startIndex + 1} to {Math.min(endIndex, rows.length)} of {rows.length} students
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 rounded-md border border-gray-200 text-xs bg-white hover:bg-gray-50 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <span className="px-3 py-1.5 text-xs text-gray-600">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1.5 rounded-md border border-gray-200 text-xs bg-white hover:bg-gray-50 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            {/* Student Count & Progress */}
            {!loading && rows.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                <span>Total: {rows.length} student{rows.length > 1 ? 's' : ''}</span>
                <span className="text-green-700">Saved: {savedCount}</span>
                {readyCount > 0 && <span className="text-[#f86730] font-medium">Ready to save: {readyCount}</span>}
                <span>Pending: {pendingCount}</span>
              </div>
            )}

            <div className="mt-3 flex flex-col sm:flex-row items-center justify-end gap-1.5">
              <button 
                type="button" 
                onClick={() => load({ resetPage: false })} 
                className="px-2.5 py-1.5 rounded-md bg-gray-100 hover:bg-gray-200 border border-gray-300 text-xs transition-colors duration-200 w-full sm:w-auto" 
                disabled={loading || submitting}
              >
                Reset
              </button>
              <button 
                type="submit" 
                className="px-2.5 py-1.5 rounded-md bg-[#f86730] hover:bg-[#e55a29] text-white border border-[#f86730] text-xs transition-colors duration-200 disabled:opacity-60 w-full sm:w-auto" 
                disabled={loading || submitting}
              >
                {submitting
                  ? "Saving..."
                  : rows.length > 0 && rows.every((r) => r.result_id != null)
                    ? "Update Results"
                    : "Save Results"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}