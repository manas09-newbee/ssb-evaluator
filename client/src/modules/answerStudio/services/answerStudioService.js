import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "";
const API = `${BASE_URL}/api/answer-studio`;

const getHeaders = () => {
  const token = localStorage.getItem("olqinsight_token");
  return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
};

export const generatePreparation = async (piq, options = {}) => {
  const payload = {
    piq,
    ...(options.forceRegenerate ? { forceRegenerate: true } : {}),
    ...(options.generationKey ? { generationKey: options.generationKey } : {}),
  };
  const res = await axios.post(`${API}/generate`, payload, getHeaders());
  return res.data;
};

export const listPreparations = async () => {
  const res = await axios.get(API, getHeaders());
  return res.data;
};

export const getLatestPreparation = async () => {
  const res = await axios.get(`${API}/latest`, getHeaders());
  return res.data;
};

export const getPreparation = async (id) => {
  const res = await axios.get(`${API}/${encodeURIComponent(id)}`, getHeaders());
  return res.data;
};

export const saveCandidateAnswer = async (
  preparationId,
  questionId,
  { text, mode = "draft", expectedUpdatedAt = null }
) => {
  const res = await axios.patch(
    `${API}/${encodeURIComponent(preparationId)}/answers/${encodeURIComponent(questionId)}`,
    { text, mode, expectedUpdatedAt },
    getHeaders()
  );
  return res.data;
};

export const reviewCandidateAnswer = async (
  preparationId,
  questionId,
  { action, answerText }
) => {
  const res = await axios.post(
    `${API}/${encodeURIComponent(preparationId)}/review/${encodeURIComponent(questionId)}`,
    { action, answerText },
    getHeaders()
  );
  return res.data;
};

export const regeneratePreparation = async (preparationId, piqOverride = null) => {
  const payload = piqOverride ? { piq: piqOverride } : {};
  const res = await axios.post(
    `${API}/${encodeURIComponent(preparationId)}/regenerate`,
    payload,
    getHeaders()
  );
  return res.data;
};
