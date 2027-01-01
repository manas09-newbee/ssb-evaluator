const { CDS_MOCKS } = require("./written/cdsMocks");
const { AFCAT_MOCKS } = require("./written/afcatMocks");
const { ICG_MOCKS } = require("./written/icgMocks");

const CURATED_WRITTEN_MOCKS = [...CDS_MOCKS, ...AFCAT_MOCKS, ...ICG_MOCKS];

const CURATED_MOCK_MAP = new Map(
  CURATED_WRITTEN_MOCKS.map((m) => [m.mockKey, m])
);

function getCuratedMocks(examType = null) {
  if (!examType || examType === "ALL") return CURATED_WRITTEN_MOCKS;
  const upper = String(examType).toUpperCase();
  return CURATED_WRITTEN_MOCKS.filter((m) => m.examType === upper);
}

function getCuratedMockByKey(mockKey) {
  return CURATED_MOCK_MAP.get(String(mockKey || "").trim()) || null;
}

module.exports = {
  CURATED_WRITTEN_MOCKS,
  getCuratedMocks,
  getCuratedMockByKey,
};
