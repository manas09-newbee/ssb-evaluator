import apiClient from "../../../utils/apiClient";

const API = "/api/ppdt";

/**
 * Stage 1 (Fast Vision OCR): Returns { transcription, handwritingScore, provider, durationMs }
 */
export const extractHandwritingOcr = async (
  imageBase64,
  pictureId = null,
  onUploadProgress = null
) => {
  const config = {
    retryable: true,
    ...(typeof onUploadProgress === "function"
      ? {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const pct = Math.min(
                100,
                Math.round((progressEvent.loaded * 100) / progressEvent.total)
              );
              onUploadProgress(pct);
            }
          },
        }
      : {}),
  };

  const response = await apiClient.post(
    `${API}/ocr`,
    {
      image: imageBase64,
      pictureId,
    },
    config
  );

  return response.data;
};

/**
 * Stage 2 (Fast Text-Only Grading): Evaluates transcribed story with Groq-primary (~2s).
 */
export const evaluateTranscribedStory = async ({
  transcription,
  handwritingScore = 7,
  pictureId = null,
  piqId = null,
}) => {
  const response = await apiClient.post(
    `${API}/evaluate`,
    {
      transcription,
      handwritingScore,
      pictureId,
      piqId,
    },
    { retryable: true }
  );

  return response.data;
};

export const evaluateHandwrittenStory = async (
  imageBase64,
  pictureId = null,
  piqId = null,
  onUploadProgress = null
) => {
  const config = {
    retryable: true,
    ...(typeof onUploadProgress === "function"
      ? {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const pct = Math.min(
                100,
                Math.round((progressEvent.loaded * 100) / progressEvent.total)
              );
              onUploadProgress(pct);
            }
          },
        }
      : {}),
  };

  const response = await apiClient.post(
    `${API}/evaluate`,
    {
      image: imageBase64,
      pictureId,
      piqId,
    },
    config
  );

  return response.data;
};

export const getPpdtImages = async () => {
  const response = await apiClient.get(`${API}/images`);
  return response.data;
};

export const getPpdtHistory = async () => {
  const response = await apiClient.get(`${API}/history`);
  return response.data;
};