import apiClient from "../../../utils/apiClient";

const API = "/api/interview";

export const startInterview = async (piq) => {
  const res = await apiClient.post(`${API}/start`, { piq }, { retryable: true });
  return res.data;
};

export const getActiveInterviewSession = async () => {
  const res = await apiClient.get(`${API}/active`);
  return res.data;
};

export const getInterviewSession = async (sessionId) => {
  const res = await apiClient.get(`${API}/session/${encodeURIComponent(sessionId)}`);
  return res.data;
};

export const getInterviewHistoryList = async () => {
  const res = await apiClient.get(`${API}/history`);
  return res.data;
};

export const getHistory = async (sessionId) => {
  const res = await apiClient.get(`${API}/history/${encodeURIComponent(sessionId)}`);
  return res.data;
};

export const submitAnswer = async (sessionId, answer) => {
  const res = await apiClient.post(`${API}/answer`, { sessionId, answer });
  return res.data;
};

export const endInterview = async (sessionId) => {
  const res = await apiClient.post(`${API}/end`, { sessionId }, { retryable: true });
  return res.data;
};

export const transcribeAudio = async (audioBlob) => {
  const formData = new FormData();
  const mime = audioBlob?.type || "audio/webm";
  const ext = mime.includes("mp4")
    ? "mp4"
    : mime.includes("ogg")
    ? "ogg"
    : mime.includes("wav")
    ? "wav"
    : "webm";

  formData.append("audio", audioBlob, `answer.${ext}`);

  const res = await apiClient.post(`${API}/transcribe`, formData, { retryable: true });
  return res.data;
};