const mongoose = require("mongoose");
const { z } = require("zod");
const Academy = require("../../models/Academy");
const Batch = require("../../models/Batch");
const User = require("../../models/User");
const WrittenMock = require("../../models/WrittenMock");
const BatchAssignment = require("../../models/BatchAssignment");
const WrittenAttempt = require("../../models/WrittenAttempt");
const OIRAttempt = require("../../models/OIRAttempt");
const PPDTReport = require("../../models/PPDTReport");
const InterviewPreparation = require("../../models/InterviewPreparation");
const MentorRemark = require("../../models/MentorRemark");
const {
  CURATED_WRITTEN_MOCKS,
  getCuratedMockByKey,
} = require("../../data/writtenMocks");
const {
  generateUniqueJoinCode,
  resolveMentorAcademy,
  buildAcademyDashboard,
  buildBatchCsvReport,
} = require("./academy.service");

const createAcademySchema = z.object({
  academyName: z.string().trim().min(2, "Academy name must be at least 2 characters.").max(120),
  city: z.string().trim().max(80).optional().default(""),
  tagline: z.string().trim().max(180).optional().default(""),
  initialBatchName: z.string().trim().min(2).max(100).optional().default("Batch 1 — Foundation"),
  targetExam: z.enum(["SSB", "CDS", "AFCAT", "ICG", "ALL"]).optional().default("ALL"),
});

const joinBatchSchema = z.object({
  joinCode: z.string().trim().min(4, "Enter a valid batch join code.").max(20),
});

const createBatchSchema = z.object({
  name: z.string().trim().min(2, "Batch name must be at least 2 characters.").max(100),
  targetExam: z.enum(["SSB", "CDS", "AFCAT", "ICG", "ALL"]).optional().default("ALL"),
});

const updateBatchSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  targetExam: z.enum(["SSB", "CDS", "AFCAT", "ICG", "ALL"]).optional(),
  isActive: z.boolean().optional(),
  regenerateCode: z.boolean().optional(),
});

const remarkSchema = z.object({
  studentId: z.string().trim().min(1),
  module: z.enum(["GENERAL", "PPDT", "OIR", "WRITTEN", "INTERVIEW"]).optional().default("GENERAL"),
  readinessTag: z
    .enum(["Recommended Track", "Borderline", "Needs Attention"])
    .optional()
    .default("Borderline"),
  remark: z.string().trim().min(3, "Remark must be at least 3 characters.").max(1000),
  actionItem: z.string().trim().max(300).optional().default(""),
});

const assignmentSchema = z.object({
  batchId: z.string().trim().min(1, "Select a batch."),
  mockKey: z.string().trim().min(1, "Select a mock exam."),
  isLive: z.boolean().optional().default(true),
  dueDate: z.string().nullable().optional(),
  instructions: z.string().trim().max(400).optional().default(""),
});

const toggleAssignmentSchema = z.object({
  isLive: z.boolean().optional(),
  dueDate: z.string().nullable().optional(),
  instructions: z.string().trim().max(400).optional(),
});

const customQuestionSchema = z.object({
  section: z.string().trim().min(1).max(60).optional().default("General"),
  question: z.string().trim().min(5, "Question text must be at least 5 characters.").max(800),
  options: z.array(z.string().trim().min(1)).length(4, "Provide exactly 4 options."),
  correctAnswer: z.string().trim().min(1),
  explanation: z.string().trim().max(600).optional().default(""),
});

const createCustomExamSchema = z.object({
  title: z.string().trim().min(3, "Exam title must be at least 3 characters.").max(140),
  examType: z.enum(["CDS", "AFCAT", "ICG", "CUSTOM"]).optional().default("CUSTOM"),
  description: z.string().trim().max(400).optional().default(""),
  durationMinutes: z.number().min(5).max(180).optional().default(30),
  positiveMarks: z.number().min(0.5).max(10).optional().default(1),
  negativeMarks: z.number().min(0).max(5).optional().default(0),
  questions: z.array(customQuestionSchema).min(1, "Add at least 1 question.").max(150),
  publishToBatchId: z.string().trim().optional(),
  dueDate: z.string().nullable().optional(),
  instructions: z.string().trim().max(400).optional().default(""),
});

/**
 * GET /api/academy/me — returns membership status (none | student | mentor)
 */
const getMyAcademyStatus = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("-password");
    if (!user) return res.status(404).json({ message: "User not found." });

    const mentorAcademy = await resolveMentorAcademy(user);
    if (mentorAcademy) {
      const batches = await Batch.find({ academy: mentorAcademy._id }).sort({ createdAt: -1 });
      return res.json({
        mode: "mentor",
        academy: {
          id: String(mentorAcademy._id),
          name: mentorAcademy.name,
          city: mentorAcademy.city || "",
          tagline: mentorAcademy.tagline || "",
        },
        batches: batches.map((b) => ({
          id: String(b._id),
          name: b.name,
          targetExam: b.targetExam,
          joinCode: b.joinCode,
          isActive: b.isActive !== false,
        })),
      });
    }

    if (user.academyId && user.batchId) {
      const [academy, batch, liveAssignments, remarks] = await Promise.all([
        Academy.findById(user.academyId),
        Batch.findById(user.batchId),
        BatchAssignment.find({ batch: user.batchId, isLive: true }).sort({ createdAt: -1 }),
        MentorRemark.find({ student: user._id, academy: user.academyId }).sort({ createdAt: -1 }),
      ]);

      if (academy && batch) {
        const myAttempts = await WrittenAttempt.find({ user: user._id }).select(
          "mockKey score maxScore accuracy createdAt"
        );
        const attemptByKey = new Map();
        for (const a of myAttempts) {
          const prev = attemptByKey.get(a.mockKey);
          if (!prev || Number(a.accuracy) > Number(prev.accuracy)) {
            attemptByKey.set(a.mockKey, a);
          }
        }

        return res.json({
          mode: "student",
          academy: {
            id: String(academy._id),
            name: academy.name,
            city: academy.city || "",
            tagline: academy.tagline || "",
          },
          batch: {
            id: String(batch._id),
            name: batch.name,
            targetExam: batch.targetExam,
            joinCode: batch.joinCode,
          },
          liveExams: liveAssignments.map((a) => {
            const best = attemptByKey.get(a.mockKey);
            return {
              assignmentId: String(a._id),
              mockKey: a.mockKey,
              mockSource: a.mockSource,
              examType: a.examType,
              title: a.title,
              dueDate: a.dueDate || null,
              instructions: a.instructions || "",
              completed: Boolean(best),
              bestAccuracy: best ? best.accuracy : null,
              bestScore: best ? best.score : null,
              maxScore: best ? best.maxScore : null,
            };
          }),
          mentorRemarks: remarks.slice(0, 15).map((r) => ({
            id: String(r._id),
            module: r.module,
            readinessTag: r.readinessTag,
            remark: r.remark,
            actionItem: r.actionItem,
            mentorName: r.mentorName,
            createdAt: r.createdAt,
          })),
        });
      }
    }

    return res.json({ mode: "none" });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academy/create — create a new Academy + initial Batch and promote creator to mentor
 */
const createAcademy = async (req, res, next) => {
  try {
    const parsed = createAcademySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid academy details.",
      });
    }

    const existing = await resolveMentorAcademy(req.user);
    if (existing) {
      return res.status(409).json({
        message: `You already manage "${existing.name}". Open your Academy Dashboard to add batches.`,
      });
    }

    const { academyName, city, tagline, initialBatchName, targetExam } = parsed.data;

    const academy = await Academy.create({
      name: academyName,
      city,
      tagline,
      owner: req.user._id,
      mentors: [req.user._id],
    });

    const joinCode = await generateUniqueJoinCode(
      targetExam === "ALL" ? academyName.slice(0, 3) : targetExam
    );

    const batch = await Batch.create({
      academy: academy._id,
      name: initialBatchName,
      targetExam,
      joinCode,
      createdBy: req.user._id,
    });

    const nextRole = req.user.role === "admin" ? "admin" : "mentor";
    await User.findByIdAndUpdate(req.user._id, {
      $set: {
        role: nextRole,
        academyId: academy._id,
        batchId: null,
      },
    });

    return res.status(201).json({
      message: "Academy created successfully.",
      academy: {
        id: String(academy._id),
        name: academy.name,
        city: academy.city,
        tagline: academy.tagline,
      },
      batch: {
        id: String(batch._id),
        name: batch.name,
        targetExam: batch.targetExam,
        joinCode: batch.joinCode,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academy/join — student joins an active batch via Join Code
 */
const joinBatchByCode = async (req, res, next) => {
  try {
    const parsed = joinBatchSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Enter a valid batch join code.",
      });
    }

    const normalizedCode = parsed.data.joinCode.toUpperCase();
    const batch = await Batch.findOne({ joinCode: normalizedCode });
    if (!batch || batch.isActive === false) {
      return res.status(404).json({
        message: "Batch code not found or no longer accepting enrollments.",
      });
    }

    const academy = await Academy.findById(batch.academy);
    if (!academy || academy.isActive === false) {
      return res.status(404).json({ message: "Academy not found." });
    }

    // Prevent academy owner from accidentally overwriting their own mentor role
    const isOwner = String(academy.owner) === String(req.user._id);
    if (isOwner) {
      return res.status(400).json({
        message: "You are the director of this academy. Share this join code with your students.",
      });
    }

    await User.findByIdAndUpdate(req.user._id, {
      $set: {
        academyId: academy._id,
        batchId: batch._id,
      },
    });

    return res.json({
      message: `Enrolled in ${academy.name} (${batch.name}).`,
      academy: {
        id: String(academy._id),
        name: academy.name,
        city: academy.city || "",
      },
      batch: {
        id: String(batch._id),
        name: batch.name,
        targetExam: batch.targetExam,
        joinCode: batch.joinCode,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academy/leave — student leaves current batch
 */
const leaveBatch = async (req, res, next) => {
  try {
    const mentorAcademy = await resolveMentorAcademy(req.user);
    if (mentorAcademy) {
      return res.status(400).json({
        message: "Academy directors cannot leave via student batch leave.",
      });
    }

    await User.findByIdAndUpdate(req.user._id, {
      $set: {
        academyId: null,
        batchId: null,
      },
    });

    return res.json({ message: "You have left your academy batch." });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academy/batches — mentor creates a new batch
 */
const createBatch = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const parsed = createBatchSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid batch details.",
      });
    }

    const joinCode = await generateUniqueJoinCode(
      parsed.data.targetExam === "ALL" ? academy.name.slice(0, 3) : parsed.data.targetExam
    );

    const batch = await Batch.create({
      academy: academy._id,
      name: parsed.data.name,
      targetExam: parsed.data.targetExam,
      joinCode,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      batch: {
        id: String(batch._id),
        name: batch.name,
        targetExam: batch.targetExam,
        joinCode: batch.joinCode,
        isActive: true,
        studentCount: 0,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/academy/batches/:batchId — rename, toggle active, or regenerate join code
 */
const updateBatch = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const { batchId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(batchId)) {
      return res.status(400).json({ message: "Invalid batch ID." });
    }

    const batch = await Batch.findById(batchId);
    if (!batch || String(batch.academy) !== String(academy._id)) {
      return res.status(404).json({ message: "Batch not found in your academy." });
    }

    const parsed = updateBatchSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid batch update payload.",
      });
    }

    const updates = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.targetExam !== undefined) updates.targetExam = parsed.data.targetExam;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    if (parsed.data.regenerateCode) {
      updates.joinCode = await generateUniqueJoinCode(
        (parsed.data.targetExam || batch.targetExam) === "ALL"
          ? academy.name.slice(0, 3)
          : parsed.data.targetExam || batch.targetExam
      );
    }

    const updated = await Batch.findByIdAndUpdate(batch._id, { $set: updates }, { new: true });

    return res.json({
      batch: {
        id: String(updated._id),
        name: updated.name,
        targetExam: updated.targetExam,
        joinCode: updated.joinCode,
        isActive: updated.isActive !== false,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/academy/dashboard?batchId=...
 */
const getAcademyDashboard = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const batchIdParam = req.query.batchId && req.query.batchId !== "all" ? req.query.batchId : null;
    if (batchIdParam && !mongoose.Types.ObjectId.isValid(batchIdParam)) {
      return res.status(400).json({ message: "Invalid batchId filter." });
    }

    const dashboard = await buildAcademyDashboard(academy, batchIdParam);
    return res.json(dashboard);
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/academy/export?batchId=... — 1-click CSV Batch Performance Report
 */
const exportAcademyCsv = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const batchIdParam = req.query.batchId && req.query.batchId !== "all" ? req.query.batchId : null;
    const dashboard = await buildAcademyDashboard(academy, batchIdParam);
    const csv = buildBatchCsvReport(dashboard);
    const safeName = academy.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeName || "academy"}-batch-report.csv"`
    );
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/academy/students/:studentId — deep mentor drill-down dossier
 */
const getStudentDossier = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({ message: "Invalid student ID." });
    }

    const student = await User.findById(studentId).select(
      "_id name email avatarUrl academyId batchId lastLogin createdAt"
    );
    if (!student || String(student.academyId) !== String(academy._id)) {
      return res.status(404).json({ message: "Student not found in your academy." });
    }

    const [batch, oirAttempts, ppdtReports, writtenAttempts, latestPrep, remarks] =
      await Promise.all([
        student.batchId ? Batch.findById(student.batchId) : null,
        OIRAttempt.find({ user: student._id }).sort({ createdAt: -1 }).select("-answers"),
        PPDTReport.find({ user: student._id }).sort({ createdAt: -1 }),
        WrittenAttempt.find({ user: student._id })
          .sort({ createdAt: -1 })
          .select("-responses"),
        InterviewPreparation.findOne({ user: student._id, isLatest: true }).select(
          "completedCount totalQuestions progressPercent updatedAt"
        ),
        MentorRemark.find({ academy: academy._id, student: student._id }).sort({
          createdAt: -1,
        }),
      ]);

    return res.json({
      student: {
        id: String(student._id),
        name: student.name,
        email: student.email,
        avatarUrl: student.avatarUrl || null,
        batchName: batch ? batch.name : "Unassigned",
        lastLogin: student.lastLogin,
        joinedAt: student.createdAt,
      },
      oirAttempts: oirAttempts.slice(0, 10),
      ppdtReports: ppdtReports.slice(0, 8).map((r) => ({
        id: String(r._id),
        storyScore: r.storyScore,
        handwritingScore: r.handwritingScore,
        grammarScore: r.grammarScore,
        olqScores: r.olqScores || {},
        feedback: r.feedback || "",
        transcribedText: r.transcribedText || "",
        createdAt: r.createdAt,
      })),
      writtenAttempts: writtenAttempts.slice(0, 12),
      studioProgress: latestPrep
        ? {
            completedCount: latestPrep.completedCount || 0,
            totalQuestions: latestPrep.totalQuestions || 20,
            progressPercent: latestPrep.progressPercent || 0,
            updatedAt: latestPrep.updatedAt,
          }
        : null,
      remarks: remarks.map((rm) => ({
        id: String(rm._id),
        module: rm.module,
        readinessTag: rm.readinessTag,
        remark: rm.remark,
        actionItem: rm.actionItem,
        mentorName: rm.mentorName,
        createdAt: rm.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/academy/batches/:batchId/students/:studentId
 */
const removeStudentFromBatch = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({ message: "Invalid student ID." });
    }

    const student = await User.findById(studentId);
    if (!student || String(student.academyId) !== String(academy._id)) {
      return res.status(404).json({ message: "Student not found in your academy." });
    }

    await User.findByIdAndUpdate(student._id, {
      $set: { academyId: null, batchId: null },
    });

    return res.json({ message: `${student.name} was removed from the academy batch.` });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academy/remarks — mentor adds structured coaching feedback for a student
 */
const addMentorRemark = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const parsed = remarkSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid mentor remark.",
      });
    }

    const { studentId, module: mod, readinessTag, remark, actionItem } = parsed.data;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({ message: "Invalid student ID." });
    }

    const student = await User.findById(studentId);
    if (!student || String(student.academyId) !== String(academy._id)) {
      return res.status(404).json({ message: "Student not found in your academy." });
    }

    const created = await MentorRemark.create({
      academy: academy._id,
      batch: student.batchId || null,
      student: student._id,
      mentor: req.user._id,
      mentorName: req.user.name || "Academy Mentor",
      module: mod,
      readinessTag,
      remark,
      actionItem,
    });

    return res.status(201).json({
      remark: {
        id: String(created._id),
        module: created.module,
        readinessTag: created.readinessTag,
        remark: created.remark,
        actionItem: created.actionItem,
        mentorName: created.mentorName,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/academy/assignments?batchId=... — lists live/closed batch exam assignments + full catalog
 */
const listAssignments = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const batchIdFilter =
      req.query.batchId && req.query.batchId !== "all" ? req.query.batchId : null;
    const filter = { academy: academy._id };
    if (batchIdFilter && mongoose.Types.ObjectId.isValid(batchIdFilter)) {
      filter.batch = batchIdFilter;
    }

    const [assignments, customExams, batches, batchStudents, attempts] = await Promise.all([
      BatchAssignment.find(filter).sort({ createdAt: -1 }),
      WrittenMock.find({ academy: academy._id }).sort({ createdAt: -1 }),
      Batch.find({ academy: academy._id }).sort({ createdAt: -1 }),
      User.find({ academyId: academy._id }).select("_id batchId isActive"),
      WrittenAttempt.find({ academy: academy._id }).select("user batch mockKey accuracy score"),
    ]);

    const batchMap = new Map(batches.map((b) => [String(b._id), b]));

    const studentCountByBatch = new Map();
    for (const s of batchStudents) {
      if (s.isActive === false || !s.batchId) continue;
      const bid = String(s.batchId);
      studentCountByBatch.set(bid, (studentCountByBatch.get(bid) || 0) + 1);
    }

    const completionByBatchAndKey = new Map();
    for (const a of attempts) {
      if (!a.batch) continue;
      const composite = `${String(a.batch)}::${a.mockKey}`;
      if (!completionByBatchAndKey.has(composite)) {
        completionByBatchAndKey.set(composite, new Set());
      }
      completionByBatchAndKey.get(composite).add(String(a.user));
    }

    const catalog = [
      ...customExams.map((c) => ({
        mockKey: `custom:${c._id}`,
        mockSource: "custom",
        examType: c.examType || "CUSTOM",
        title: c.title,
        durationMinutes: c.durationMinutes,
        totalQuestions: (c.questions || []).length,
        positiveMarks: c.positiveMarks,
        negativeMarks: c.negativeMarks,
      })),
      ...CURATED_WRITTEN_MOCKS.map((m) => ({
        mockKey: m.mockKey,
        mockSource: "curated",
        examType: m.examType,
        title: m.title,
        durationMinutes: m.durationMinutes,
        totalQuestions: m.questions.length,
        positiveMarks: m.positiveMarks,
        negativeMarks: m.negativeMarks,
      })),
    ];

    return res.json({
      assignments: assignments.map((a) => {
        const bid = String(a.batch);
        const completedSet = completionByBatchAndKey.get(`${bid}::${a.mockKey}`);
        return {
          id: String(a._id),
          batchId: bid,
          batchName: batchMap.get(bid)?.name || "Batch",
          mockKey: a.mockKey,
          mockSource: a.mockSource,
          examType: a.examType,
          title: a.title,
          isLive: a.isLive !== false,
          dueDate: a.dueDate || null,
          instructions: a.instructions || "",
          completedCount: completedSet ? completedSet.size : 0,
          totalBatchStudents: studentCountByBatch.get(bid) || 0,
          createdAt: a.createdAt,
        };
      }),
      catalog,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academy/assignments — make a curated or custom exam LIVE for a batch
 */
const upsertAssignment = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const parsed = assignmentSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid exam assignment.",
      });
    }

    const { batchId, mockKey, isLive, dueDate, instructions } = parsed.data;
    if (!mongoose.Types.ObjectId.isValid(batchId)) {
      return res.status(400).json({ message: "Invalid batchId." });
    }

    const batch = await Batch.findById(batchId);
    if (!batch || String(batch.academy) !== String(academy._id)) {
      return res.status(404).json({ message: "Batch not found in your academy." });
    }

    let mockSource = "curated";
    let examType = "CUSTOM";
    let title = "";

    const curated = getCuratedMockByKey(mockKey);
    if (curated) {
      mockSource = "curated";
      examType = curated.examType;
      title = curated.title;
    } else if (mockKey.startsWith("custom:")) {
      const rawId = mockKey.slice("custom:".length);
      if (!mongoose.Types.ObjectId.isValid(rawId)) {
        return res.status(400).json({ message: "Invalid custom exam key." });
      }
      const customDoc = await WrittenMock.findById(rawId);
      if (!customDoc || String(customDoc.academy) !== String(academy._id)) {
        return res.status(404).json({ message: "Custom exam not found in your academy." });
      }
      mockSource = "custom";
      examType = customDoc.examType || "CUSTOM";
      title = customDoc.title;
    } else {
      return res.status(404).json({ message: "Mock exam not found." });
    }

    const parsedDueDate = dueDate ? new Date(dueDate) : null;
    const validDueDate =
      parsedDueDate && !Number.isNaN(parsedDueDate.getTime()) ? parsedDueDate : null;

    const existing = await BatchAssignment.findOne({ batch: batch._id, mockKey });
    if (existing) {
      const updated = await BatchAssignment.findByIdAndUpdate(
        existing._id,
        {
          $set: {
            isLive,
            dueDate: validDueDate,
            instructions,
            title,
          },
        },
        { new: true }
      );
      return res.json({
        message: isLive ? "Exam is now LIVE for the batch." : "Exam closed for the batch.",
        assignment: updated,
      });
    }

    const created = await BatchAssignment.create({
      academy: academy._id,
      batch: batch._id,
      mockKey,
      mockSource,
      examType,
      title,
      isLive,
      dueDate: validDueDate,
      instructions,
      assignedBy: req.user._id,
    });

    return res.status(201).json({
      message: isLive ? "Exam pushed LIVE to the batch." : "Exam saved to batch.",
      assignment: created,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/academy/assignments/:assignmentId — toggle Live / Closed
 */
const toggleAssignment = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const { assignmentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
      return res.status(400).json({ message: "Invalid assignment ID." });
    }

    const existing = await BatchAssignment.findById(assignmentId);
    if (!existing || String(existing.academy) !== String(academy._id)) {
      return res.status(404).json({ message: "Assignment not found in your academy." });
    }

    const parsed = toggleAssignmentSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid update payload." });
    }

    const updates = {};
    if (parsed.data.isLive !== undefined) updates.isLive = parsed.data.isLive;
    if (parsed.data.instructions !== undefined) updates.instructions = parsed.data.instructions;
    if (parsed.data.dueDate !== undefined) {
      updates.dueDate = parsed.data.dueDate ? new Date(parsed.data.dueDate) : null;
    }

    const updated = await BatchAssignment.findByIdAndUpdate(
      existing._id,
      { $set: updates },
      { new: true }
    );

    return res.json({ assignment: updated });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/academy/custom-exams — list custom exams authored by this academy
 */
const listCustomExams = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const exams = await WrittenMock.find({ academy: academy._id }).sort({ createdAt: -1 });
    return res.json({
      exams: exams.map((e) => ({
        id: String(e._id),
        mockKey: `custom:${e._id}`,
        title: e.title,
        examType: e.examType,
        description: e.description || "",
        durationMinutes: e.durationMinutes,
        positiveMarks: e.positiveMarks,
        negativeMarks: e.negativeMarks,
        totalQuestions: (e.questions || []).length,
        sections: [...new Set((e.questions || []).map((q) => q.section || "General"))],
        createdAt: e.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/academy/custom-exams — mentor creates a new MCQ exam (& optionally pushes live to a batch)
 */
const createCustomExam = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const parsed = createCustomExamSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message || "Invalid custom exam payload.",
      });
    }

    const {
      title,
      examType,
      description,
      durationMinutes,
      positiveMarks,
      negativeMarks,
      questions,
      publishToBatchId,
      dueDate,
      instructions,
    } = parsed.data;

    // Validate every question's correctAnswer matches one of its 4 options
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.options.includes(q.correctAnswer)) {
        return res.status(400).json({
          message: `Question ${i + 1}: correctAnswer must exactly match one of the 4 options.`,
        });
      }
    }

    const formattedQuestions = questions.map((q, idx) => ({
      id: `Q-${idx + 1}`,
      section: q.section || "General",
      question: q.question,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || "",
    }));

    const exam = await WrittenMock.create({
      title,
      examType,
      description,
      academy: academy._id,
      createdBy: req.user._id,
      durationMinutes,
      positiveMarks,
      negativeMarks,
      questions: formattedQuestions,
      isPublished: true,
    });

    const mockKey = `custom:${exam._id}`;
    let liveAssignment = null;

    if (publishToBatchId && mongoose.Types.ObjectId.isValid(publishToBatchId)) {
      const batch = await Batch.findById(publishToBatchId);
      if (batch && String(batch.academy) === String(academy._id)) {
        liveAssignment = await BatchAssignment.create({
          academy: academy._id,
          batch: batch._id,
          mockKey,
          mockSource: "custom",
          examType,
          title,
          isLive: true,
          dueDate: dueDate ? new Date(dueDate) : null,
          instructions: instructions || "",
          assignedBy: req.user._id,
        });
      }
    }

    return res.status(201).json({
      message: liveAssignment
        ? "Custom exam created and pushed LIVE to your batch!"
        : "Custom exam created successfully.",
      exam: {
        id: String(exam._id),
        mockKey,
        title: exam.title,
        examType: exam.examType,
        durationMinutes: exam.durationMinutes,
        positiveMarks: exam.positiveMarks,
        negativeMarks: exam.negativeMarks,
        totalQuestions: exam.questions.length,
      },
      assignment: liveAssignment,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/academy/custom-exams/:examId
 */
const deleteCustomExam = async (req, res, next) => {
  try {
    const academy = await resolveMentorAcademy(req.user);
    if (!academy) {
      return res.status(403).json({ message: "Mentor academy access required." });
    }

    const { examId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(examId)) {
      return res.status(400).json({ message: "Invalid exam ID." });
    }

    const exam = await WrittenMock.findById(examId);
    if (!exam || String(exam.academy) !== String(academy._id)) {
      return res.status(404).json({ message: "Custom exam not found in your academy." });
    }

    await WrittenMock.findByIdAndUpdate(exam._id, { $set: { isPublished: false } });
    await BatchAssignment.updateMany(
      { academy: academy._id, mockKey: `custom:${exam._id}` },
      { $set: { isLive: false } }
    );

    return res.json({ message: "Custom exam archived and closed for batches." });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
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
};
