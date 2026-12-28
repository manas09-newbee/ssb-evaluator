import apiClient from "../../../utils/apiClient";

const API = "/api/oir";

export const getOirMocks = async () => {
  const res = await apiClient.get(`${API}/mocks`);
  return res.data;
};

export const getOirMockTest = async (mockId) => {
  const res = await apiClient.get(`${API}/mocks/${encodeURIComponent(mockId)}`);
  return res.data;
};

export const getQuestions = async (difficulty, limit) => {
  const res = await apiClient.get(
    `${API}/questions?difficulty=${encodeURIComponent(difficulty)}&limit=${encodeURIComponent(limit)}`
  );
  return res.data;
};

export const submitAnswers = async (payload) => {
  const res = await apiClient.post(`${API}/submit`, payload, { retryable: true });
  return res.data;
};

export const getDashboardStats = async () => {
  const res = await apiClient.get(`${API}/stats`);
  return res.data;
};

export const getReportDetails = async (id) => {
  const res = await apiClient.get(`${API}/report/${encodeURIComponent(id)}`);
  return res.data;
};