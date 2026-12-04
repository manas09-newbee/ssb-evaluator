import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "";
const API = `${BASE_URL}/api/interview`;

const getHeaders = () => {
  const token = localStorage.getItem("olqinsight_token");
  return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
};

export const startInterview = async (piq) => {
  const res = await axios.post(`${API}/start`, { piq }, getHeaders());
  return res.data;
};

export const getActiveInterviewSession = async () => {
  const res = await axios.get(`${API}/active`, getHeaders());
  return res.data;
};

export const getInterviewSession = async (sessionId) => {
  const res = await axios.get(`${API}/session/${encodeURIComponent(sessionId)}`, getHeaders());
  return res.data;
};

export const getInterviewHistoryList = async () => {
  const res = await axios.get(`${API}/history`, getHeaders());
  return res.data;
};

export const getHistory = async (sessionId) => {
  const res = await axios.get(`${API}/history/${encodeURIComponent(sessionId)}`, getHeaders());
  return res.data;
};

export const submitAnswer = async (sessionId, answer) => {
  const res = await axios.post(`${API}/answer`, { sessionId, answer }, getHeaders());
  return res.data;
};

export const endInterview = async (sessionId) => {
  const res = await axios.post(`${API}/end`, { sessionId }, getHeaders());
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

  const res = await axios.post(`${API}/transcribe`, formData, getHeaders());
  return res.data;
};