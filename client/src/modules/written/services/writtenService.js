import apiClient from "../../../utils/apiClient";

export async function getWrittenMocks(examType = "ALL") {
  const res = await apiClient.get("/api/written/mocks", {
    params: { examType },
  });
  return res.data;
}

export async function getWrittenMockPaper(mockKey) {
  const res = await apiClient.get(`/api/written/mocks/${encodeURIComponent(mockKey)}`);
  return res.data;
}

export async function submitWrittenMock(payload) {
  const res = await apiClient.post("/api/written/submit", payload);
  return res.data;
}

export async function getWrittenReport(attemptId) {
  const res = await apiClient.get(`/api/written/report/${encodeURIComponent(attemptId)}`);
  return res.data;
}

export async function getWrittenHistory() {
  const res = await apiClient.get("/api/written/history");
  return res.data;
}
