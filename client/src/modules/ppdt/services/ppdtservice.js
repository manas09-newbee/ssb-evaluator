import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "";
const API = `${BASE_URL}/api/ppdt`;

const getHeaders = () => {
  const token = localStorage.getItem("olqinsight_token");
  return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
};

export const evaluateHandwrittenStory = async (
  imageBase64,
  pictureId = null,
  piqId = null,
  onUploadProgress = null
) => {
  const config = {
    ...getHeaders(),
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

  const response = await axios.post(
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
  const response = await axios.get(`${API}/images`, getHeaders());
  return response.data;
};

export const getPpdtHistory = async () => {
  const response = await axios.get(`${API}/history`, getHeaders());
  return response.data;
};