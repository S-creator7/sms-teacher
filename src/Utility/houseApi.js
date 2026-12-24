import axios from "axios";

const API_ENDPOINT = import.meta.env.VITE_API_BASE_URL;

function getAuthHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// 1. List active campus houses with remaining capacity
export async function getTeacherHouses(params = {}) {
  const res = await axios.get(`${API_ENDPOINT}/v1/teacher/hrms/houses`, {
    headers: getAuthHeaders(),
    params,
  });
  return res.data;
}

// 2. Get class teacher's classroom(s), summary counts, pagination, and student roster
export async function getMyClassHouseRoster(params = {}) {
  const res = await axios.get(`${API_ENDPOINT}/v1/teacher/hrms/houses/my-class`, {
    headers: getAuthHeaders(),
    params,
  });
  return res.data;
}

// 3. Allocate a single student to a house
export async function allocateStudentToHouse(payload) {
  const res = await axios.post(
    `${API_ENDPOINT}/v1/teacher/hrms/houses/allocate`,
    payload,
    {
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
    }
  );
  return res.data;
}

// 4. Bulk allocate 1-200 class students across houses atomically
export async function allocateStudentsBulkToHouses(payload) {
  const res = await axios.post(
    `${API_ENDPOINT}/v1/teacher/hrms/houses/allocate-bulk`,
    payload,
    {
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
    }
  );
  return res.data;
}

// 5. Update / reassign an existing student house membership
export async function updateStudentHouseMembership(membershipId, payload) {
  const res = await axios.put(
    `${API_ENDPOINT}/v1/teacher/hrms/houses/memberships/${membershipId}`,
    payload,
    {
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
    }
  );
  return res.data;
}

// 6. Soft-deactivate (remove) a student's house membership (no JSON body / Content-Type)
export async function removeStudentHouseMembership(membershipId) {
  const res = await axios.delete(
    `${API_ENDPOINT}/v1/teacher/hrms/houses/memberships/${membershipId}`,
    {
      headers: getAuthHeaders(),
    }
  );
  return res.data;
}

// Round-robin balanced distribution helper across active houses with available capacity
export function buildBalancedAllocations(
  selectedStudentIds,
  students,
  houses,
  overwriteExisting
) {
  const eligibleHouses = (houses || [])
    .filter((h) => Number(h.available_capacity) > 0 && h.status !== "INACTIVE")
    .map((h) => ({ ...h, remaining: Number(h.available_capacity) }));

  if (eligibleHouses.length === 0) {
    return { allocations: [], error: "No active houses have remaining capacity." };
  }

  const studentMap = new Map((students || []).map((s) => [Number(s.student_id), s]));
  const allocations = [];
  let idx = 0;

  for (const rawSid of selectedStudentIds) {
    const sid = Number(rawSid);
    const stu = studentMap.get(sid);
    if (stu?.is_allocated && !overwriteExisting) continue;

    let pickedHouseId = null;
    for (let attempt = 0; attempt < eligibleHouses.length; attempt++) {
      const candidate = eligibleHouses[(idx + attempt) % eligibleHouses.length];
      if (candidate.remaining > 0) {
        pickedHouseId = candidate.house_id;
        candidate.remaining -= 1;
        idx = (idx + attempt + 1) % eligibleHouses.length;
        break;
      }
    }

    if (!pickedHouseId) {
      return {
        allocations: [],
        error: "Combined remaining house capacity is less than selected students.",
      };
    }

    allocations.push({ student_id: sid, house_id: pickedHouseId });
  }

  if (allocations.length === 0) {
    return {
      allocations: [],
      error: "Selected students are already allocated. Enable overwrite to reassign.",
    };
  }

  return { allocations };
}
