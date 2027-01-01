const express = require("express");
const { protect } = require("../../middleware/authentication");
const { authRouteLimiter } = require("../../middleware/rateLimiter");
const {
  getMyAcademyStatus,
  createAcademy,
  joinBatchByCode,
  leaveBatch,
  createBatch,
  updateBatch,
  getAcademyDashboard,
  exportAcademyCsv,
  getStudentDossier,
  removeStudentFromBatch,
  addMentorRemark,
  listAssignments,
  upsertAssignment,
  toggleAssignment,
  listCustomExams,
  createCustomExam,
  deleteCustomExam,
} = require("./academy.controller");

const router = express.Router();

// Membership & Onboarding
router.get("/me", protect, authRouteLimiter, getMyAcademyStatus);
router.post("/create", protect, authRouteLimiter, createAcademy);
router.post("/join", protect, authRouteLimiter, joinBatchByCode);
router.post("/leave", protect, authRouteLimiter, leaveBatch);

// Batches
router.post("/batches", protect, authRouteLimiter, createBatch);
router.patch("/batches/:batchId", protect, authRouteLimiter, updateBatch);
router.delete("/batches/:batchId/students/:studentId", protect, authRouteLimiter, removeStudentFromBatch);

// Mentor Command Center, Analytics & Export
router.get("/dashboard", protect, authRouteLimiter, getAcademyDashboard);
router.get("/export", protect, authRouteLimiter, exportAcademyCsv);
router.get("/students/:studentId", protect, authRouteLimiter, getStudentDossier);
router.post("/remarks", protect, authRouteLimiter, addMentorRemark);

// Live Batch Exam Assignments
router.get("/assignments", protect, authRouteLimiter, listAssignments);
router.post("/assignments", protect, authRouteLimiter, upsertAssignment);
router.patch("/assignments/:assignmentId", protect, authRouteLimiter, toggleAssignment);

// Mentor Custom MCQ Exam Builder
router.get("/custom-exams", protect, authRouteLimiter, listCustomExams);
router.post("/custom-exams", protect, authRouteLimiter, createCustomExam);
router.delete("/custom-exams/:examId", protect, authRouteLimiter, deleteCustomExam);

module.exports = router;
