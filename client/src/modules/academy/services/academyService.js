import apiClient from "../../../utils/apiClient";

export async function getMyAcademyStatus() {
  const res = await apiClient.get("/api/academy/me");
  return res.data;
}

export async function createAcademy(payload) {
  const res = await apiClient.post("/api/academy/create", payload);
  return res.data;
}

export async function joinBatchByCode(joinCode) {
  const res = await apiClient.post("/api/academy/join", { joinCode });
  return res.data;
}

export async function leaveBatch() {
  const res = await apiClient.post("/api/academy/leave");
  return res.data;
}

export async function getAcademyDashboard(batchId = "all") {
  const res = await apiClient.get("/api/academy/dashboard", {
    params: { batchId },
  });
  return res.data;
}

export async function createBatch(payload) {
  const res = await apiClient.post("/api/academy/batches", payload);
  return res.data;
}

export async function updateBatch(batchId, payload) {
  const res = await apiClient.patch(`/api/academy/batches/${batchId}`, payload);
  return res.data;
}

export async function removeStudentFromBatch(batchId, studentId) {
  const res = await apiClient.delete(
    `/api/academy/batches/${batchId || "all"}/students/${studentId}`
  );
  return res.data;
}

export async function getStudentDossier(studentId) {
  const res = await apiClient.get(`/api/academy/students/${studentId}`);
  return res.data;
}

export async function addMentorRemark(payload) {
  const res = await apiClient.post("/api/academy/remarks", payload);
  return res.data;
}

export async function listAssignments(batchId = "all") {
  const res = await apiClient.get("/api/academy/assignments", {
    params: { batchId },
  });
  return res.data;
}

export async function upsertAssignment(payload) {
  const res = await apiClient.post("/api/academy/assignments", payload);
  return res.data;
}

export async function toggleAssignment(assignmentId, payload) {
  const res = await apiClient.patch(`/api/academy/assignments/${assignmentId}`, payload);
  return res.data;
}

export async function listCustomExams() {
  const res = await apiClient.get("/api/academy/custom-exams");
  return res.data;
}

export async function createCustomExam(payload) {
  const res = await apiClient.post("/api/academy/custom-exams", payload);
  return res.data;
}

export async function deleteCustomExam(examId) {
  const res = await apiClient.delete(`/api/academy/custom-exams/${examId}`);
  return res.data;
}

export async function downloadBatchCsv(batchId = "all") {
  const res = await apiClient.get("/api/academy/export", {
    params: { batchId },
    responseType: "blob",
  });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", "academy-batch-report.csv");
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
