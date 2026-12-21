import { useEffect, useMemo, useState } from "react";
import { getTeacherTickets } from "../../Utility/ticketApi";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, AlertCircle, CheckCircle, Clock, XCircle, List } from "lucide-react";
import { FaTags } from "react-icons/fa";

const CATEGORY_COLORS = [
  "#f86730",
  "#3b82f6",
  "#22c55e",
  "#8b5cf6",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#6366f1",
  "#14b8a6",
];

function getPriorityStyle(priority) {
  switch (priority?.toLowerCase()) {
    case "critical":
      return "text-red-700 bg-red-100 border-red-300";
    case "high":
      return "text-red-600 bg-red-50 border-red-200";
    case "medium":
      return "text-amber-700 bg-amber-50 border-amber-200";
    case "low":
      return "text-green-700 bg-green-50 border-green-200";
    default:
      return "text-gray-600 bg-gray-50 border-gray-200";
  }
}

export default function TicketList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState(() => searchParams.get("category") || "ALL");
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get("status") || "ALL");
  const [priorityFilter, setPriorityFilter] = useState(() => searchParams.get("priority") || "ALL");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState("grouped"); // "grouped" | "flat"

  useEffect(() => {
    const cat = searchParams.get("category");
    const st = searchParams.get("status");
    const pr = searchParams.get("priority");
    setSelectedCategory(cat || "ALL");
    setStatusFilter(st || "ALL");
    setPriorityFilter(pr || "ALL");
  }, [searchParams]);

  const loadTickets = async () => {
    setLoading(true);
    const res = await getTeacherTickets();
    setLoading(false);

    if (res?.status) {
      const rows = Array.isArray(res?.resources?.data) ? res.resources.data : [];
      setTickets(rows);
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const categories = useMemo(() => {
    const counts = new Map();
    tickets.forEach((t) => {
      const name = (t.category_name || "").trim() || "Uncategorized";
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count], idx) => ({
        name,
        count,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tickets]);

  const categoryColorMap = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => map.set(c.name, c.color));
    return map;
  }, [categories]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      const cat = (t.category_name || "").trim() || "Uncategorized";
      if (selectedCategory !== "ALL" && cat !== selectedCategory) return false;
      if (
        statusFilter !== "ALL" &&
        (t.ticket_status || "").toLowerCase() !== statusFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        priorityFilter !== "ALL" &&
        (t.priority || "").toLowerCase() !== priorityFilter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const hay = `${t.title || ""} ${t.ticket_number || ""} ${t.description || ""} ${cat}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, selectedCategory, statusFilter, priorityFilter, search]);

  const groupedTickets = useMemo(() => {
    const groups = new Map();
    filteredTickets.forEach((t) => {
      const cat = (t.category_name || "").trim() || "Uncategorized";
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat).push(t);
    });
    return Array.from(groups.entries())
      .map(([category, items]) => ({
        category,
        items,
        color: categoryColorMap.get(category) || CATEGORY_COLORS[0],
      }))
      .sort((a, b) => a.category.localeCompare(b.category));
  }, [filteredTickets, categoryColorMap]);

  const getStatusStyle = (status) => {
    const base = "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium";
    switch (status?.toLowerCase()) {
      case "open":
        return base + " bg-red-50 text-red-700";
      case "in progress":
        return base + " bg-yellow-50 text-yellow-700";
      case "resolved":
        return base + " bg-green-50 text-green-700";
      case "closed":
        return base + " bg-gray-100 text-gray-700";
      default:
        return base + " bg-gray-100 text-gray-700";
    }
  };

  const getStatusIcon = (status) => {
    switch (status?.toLowerCase()) {
      case "open":
        return <AlertCircle className="w-3 h-3" />;
      case "in progress":
        return <Clock className="w-3 h-3" />;
      case "resolved":
        return <CheckCircle className="w-3 h-3" />;
      case "closed":
        return <XCircle className="w-3 h-3" />;
      default:
        return null;
    }
  };

  const renderTicketCard = (t, showCategoryBadge = false) => (
    <Link
      to={`/tickets/${t.ticket_id}`}
      key={t.ticket_id}
      className="block bg-white rounded-lg shadow-sm border border-gray-200 hover:shadow-md hover:border-[#f86730]/30 transition-all group"
    >
      <div className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-semibold text-sm text-[#0F172A] group-hover:text-[#f86730] transition-colors truncate">
                {t.title}
              </h2>
              <span className="text-xs text-gray-400 font-mono">
                #{t.ticket_number}
              </span>
              {showCategoryBadge && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700 border border-gray-200">
                  {t.category_name || "Uncategorized"}
                </span>
              )}
            </div>
            {t.description && (
              <p className="text-xs text-gray-500 mt-1 line-clamp-1">
                {t.description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2.5 flex-shrink-0">
            {t.priority && (
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${getPriorityStyle(
                  t.priority
                )}`}
              >
                {t.priority}
              </span>
            )}
            <span className={getStatusStyle(t.ticket_status)}>
              {getStatusIcon(t.ticket_status)}
              {t.ticket_status}
            </span>
            <svg
              className="w-4 h-4 text-gray-300 group-hover:text-[#f86730] transition-colors flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </div>
      </div>
    </Link>
  );

  return (
    <div className="p-3 md:p-4 space-y-4 font-sans bg-[#F8FAFC] min-h-screen">
      <div className="max-w-7xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">My Tickets</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {tickets.length > 0
                ? `${filteredTickets.length} of ${tickets.length} ticket${tickets.length > 1 ? "s" : ""} across ${categories.length} categor${categories.length === 1 ? "y" : "ies"}`
                : "Manage your support tickets"}
            </p>
          </div>
          <Link
            to="/tickets/create"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#f86730] text-white rounded-lg hover:bg-[#e55a29] transition text-sm font-medium shadow-sm hover:shadow"
          >
            <Plus className="w-4 h-4" />
            Create Ticket
          </Link>
        </div>

        {/* Category Pills & Filters */}
        {!loading && tickets.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-3.5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  selectedCategory === "ALL"
                    ? "bg-[#f86730] text-white border-[#f86730] shadow-sm"
                    : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                }`}
              >
                All Categories
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                    selectedCategory === "ALL"
                      ? "bg-white/20 text-white"
                      : "bg-gray-200 text-gray-700"
                  }`}
                >
                  {tickets.length}
                </span>
              </button>

              {categories.map((cat) => {
                const active = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(active ? "ALL" : cat.name)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      active
                        ? "bg-[#f86730] text-white border-[#f86730] shadow-sm"
                        : "bg-white text-gray-700 border-gray-200 hover:border-[#f86730]/40 hover:bg-[#f86730]/5"
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: active ? "#ffffff" : cat.color }}
                    />
                    <span>{cat.name}</span>
                    <span
                      className={`px-1.5 rounded-full text-[10px] font-semibold ${
                        active ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {cat.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, ticket #, or category..."
                  className="border border-gray-300 rounded-lg px-3 py-1.5 text-xs w-full sm:w-64 bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                </select>
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:border-[#f86730] focus:ring-1 focus:ring-[#f86730] outline-none"
                >
                  <option value="ALL">All Priorities</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                {(selectedCategory !== "ALL" || statusFilter !== "ALL" || priorityFilter !== "ALL" || search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory("ALL");
                      setStatusFilter("ALL");
                      setPriorityFilter("ALL");
                      setSearch("");
                      setSearchParams({});
                    }}
                    className="text-xs text-gray-600 hover:text-[#f86730] font-medium hover:underline px-1.5"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="inline-flex rounded-lg border border-gray-200 p-0.5 bg-gray-50">
                <button
                  type="button"
                  onClick={() => setViewMode("grouped")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                    viewMode === "grouped"
                      ? "bg-[#f86730] text-white shadow-sm"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <FaTags className="w-3 h-3" />
                  By Category
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("flat")}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition ${
                    viewMode === "flat"
                      ? "bg-[#f86730] text-white shadow-sm"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  All List
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-[#f86730] border-t-transparent"></div>
            <p className="mt-3 text-sm text-gray-500">Loading tickets...</p>
          </div>
        ) : tickets.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
            <div className="w-16 h-16 bg-[#f86730]/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-[#f86730]/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
              </svg>
            </div>
            <h3 className="text-sm font-semibold text-gray-700 mb-1">No tickets found</h3>
            <p className="text-xs text-gray-500">Create your first ticket to get started</p>
            <Link
              to="/tickets/create"
              className="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-[#f86730] text-white rounded-lg hover:bg-[#e55a29] transition text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              Create Ticket
            </Link>
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10 text-center">
            <p className="text-sm font-medium text-gray-700">No matching tickets found</p>
            <p className="text-xs text-gray-500 mt-1">Try changing your category, status, or search filter.</p>
          </div>
        ) : viewMode === "grouped" ? (
          <div className="space-y-4">
            {groupedTickets.map((group) => (
              <div
                key={group.category}
                className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden"
              >
                <div className="px-4 py-3 bg-[#0F172A]/5 border-b border-gray-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: group.color }}
                    />
                    <h2 className="text-sm font-bold text-[#0F172A] truncate">
                      {group.category}
                    </h2>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-gray-200 text-gray-700 shrink-0">
                    {group.items.length} ticket{group.items.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="p-3 space-y-2.5 bg-gray-50/40">
                  {group.items.map((t) => renderTicketCard(t, false))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTickets.map((t) => renderTicketCard(t, true))}
          </div>
        )}
      </div>
    </div>
  );
}