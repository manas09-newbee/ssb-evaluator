import apiClient from "../../../utils/apiClient";

const API = "/api/answer-studio";

export const generatePreparation = async (piq, options = {}) => {
  const payload = {
    piq,
    ...(options.forceRegenerate ? { forceRegenerate: true } : {}),
    ...(options.generationKey ? { generationKey: options.generationKey } : {}),
  };
  const res = await apiClient.post(`${API}/generate`, payload, {
    retryable: true,
    timeout: 90000,
  });
  return res.data;
};

export const listPreparations = async () => {
  const res = await apiClient.get(API);
  return res.data;
};

export const getLatestPreparation = async () => {
  const res = await apiClient.get(`${API}/latest`);
  return res.data;
};

export const getPreparation = async (id) => {
  const res = await apiClient.get(`${API}/${encodeURIComponent(id)}`);
  return res.data;
};

export const saveCandidateAnswer = async (
  preparationId,
  questionId,
  { text, mode = "draft", expectedUpdatedAt = null }
) => {
  const res = await apiClient.patch(
    `${API}/${encodeURIComponent(preparationId)}/answers/${encodeURIComponent(questionId)}`,
    { text, mode, expectedUpdatedAt },
    { retryable: true }
  );
  return res.data;
};

export const reviewCandidateAnswer = async (
  preparationId,
  questionId,
  { action, answerText }
) => {
  const res = await apiClient.post(
    `${API}/${encodeURIComponent(preparationId)}/review/${encodeURIComponent(questionId)}`,
    { action, answerText },
    { retryable: true }
  );
  return res.data;
};

export const regeneratePreparation = async (preparationId, piqOverride = null) => {
  const payload = piqOverride ? { piq: piqOverride } : {};
  const res = await apiClient.post(
    `${API}/${encodeURIComponent(preparationId)}/regenerate`,
    payload,
    { retryable: true, timeout: 90000 }
  );
  return res.data;
};
