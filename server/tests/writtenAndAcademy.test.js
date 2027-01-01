const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { app, resetState } = require("./helpers/testHarness");
const { getCuratedMockByKey } = require("../data/writtenMocks");

test.beforeEach(() => {
  resetState();
});

async function registerUser(name, email) {
  const res = await request(app).post("/api/auth/register").send({
    name,
    email,
    password: "Password123!",
  });
  assert.equal(res.status, 201);
  return {
    token: res.body.token,
    userId: String(res.body._id || res.body.id),
  };
}

test("Written Mocks: lists 9 curated CDS/AFCAT/ICG papers, strips answer keys, grades with authentic negative marking, deduplicates, and updates global Written Leaderboard", async () => {
  const cadet1 = await registerUser("Aarav Sharma", "aarav@example.com");
  const cadet2 = await registerUser("Neha Verma", "neha@example.com");

  // 1. List all curated mocks
  const listRes = await request(app)
    .get("/api/written/mocks")
    .set("Authorization", `Bearer ${cadet1.token}`);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.mocks.length, 9);

  // 2. Fetch AFCAT paper (+3 / -1) and confirm answer keys & explanations are stripped
  const paperRes = await request(app)
    .get("/api/written/mocks/afcat-mock-1")
    .set("Authorization", `Bearer ${cadet1.token}`);
  assert.equal(paperRes.status, 200);
  assert.equal(paperRes.body.positiveMarks, 3);
  assert.equal(paperRes.body.negativeMarks, 1);
  assert.equal(paperRes.body.questions.length, 20);
  assert.equal(paperRes.body.questions[0].correctAnswer, undefined);
  assert.equal(paperRes.body.questions[0].explanation, undefined);

  // 3. Submit AFCAT paper: 12 correct (+36), 3 incorrect (-3) => net score 33, 5 skipped
  const realAfcat = getCuratedMockByKey("afcat-mock-1");
  const answers = realAfcat.questions.map((q, idx) => {
    if (idx < 12) return { questionId: q.id, selectedAnswer: q.correctAnswer };
    if (idx < 15) {
      const wrong = q.options.find((o) => o !== q.correctAnswer);
      return { questionId: q.id, selectedAnswer: wrong };
    }
    return { questionId: q.id, selectedAnswer: "" };
  });

  const subRes = await request(app)
    .post("/api/written/submit")
    .set("Authorization", `Bearer ${cadet1.token}`)
    .send({
      mockKey: "afcat-mock-1",
      answers,
      timeTaken: 600,
      submissionId: "afcat-sub-12345",
    });
  assert.equal(subRes.status, 201);
  assert.equal(subRes.body.attempt.score, 33);
  assert.equal(subRes.body.attempt.maxScore, 60);
  assert.equal(subRes.body.attempt.correctCount, 12);
  assert.equal(subRes.body.attempt.incorrectCount, 3);
  assert.equal(subRes.body.attempt.skippedCount, 5);
  assert.equal(subRes.body.attempt.accuracy, 60);

  // 4. Duplicate submissionId returns existing attempt idempotently
  const dupRes = await request(app)
    .post("/api/written/submit")
    .set("Authorization", `Bearer ${cadet1.token}`)
    .send({
      mockKey: "afcat-mock-1",
      answers,
      timeTaken: 600,
      submissionId: "afcat-sub-12345",
    });
  assert.equal(dupRes.status, 200);
  assert.equal(dupRes.body.deduplicated, true);
  assert.equal(String(dupRes.body.attemptId), String(subRes.body.attemptId));

  // 5. Report ownership check: cadet1 can read, cadet2 gets 403
  const ownRep = await request(app)
    .get(`/api/written/report/${subRes.body.attemptId}`)
    .set("Authorization", `Bearer ${cadet1.token}`);
  assert.equal(ownRep.status, 200);
  assert.equal(ownRep.body.review.length, 20);
  assert.ok(ownRep.body.review[0].explanation.length > 5);

  const otherRep = await request(app)
    .get(`/api/written/report/${subRes.body.attemptId}`)
    .set("Authorization", `Bearer ${cadet2.token}`);
  assert.equal(otherRep.status, 403);

  // 6. Cadet 2 takes Coast Guard ICG mock (+1 / 0 negative marking): 16 correct, 4 wrong => score 16 (80%)
  const realIcg = getCuratedMockByKey("icg-mock-1");
  const icgAnswers = realIcg.questions.map((q, idx) =>
    idx < 16
      ? { questionId: q.id, selectedAnswer: q.correctAnswer }
      : { questionId: q.id, selectedAnswer: q.options.find((o) => o !== q.correctAnswer) }
  );
  const icgRes = await request(app)
    .post("/api/written/submit")
    .set("Authorization", `Bearer ${cadet2.token}`)
    .send({ mockKey: "icg-mock-1", answers: icgAnswers, timeTaken: 450 });
  assert.equal(icgRes.status, 201);
  assert.equal(icgRes.body.attempt.score, 16);
  assert.equal(icgRes.body.attempt.accuracy, 80);

  // 7. Global Written Leaderboard ranks Neha (80%) #1 ahead of Aarav (60%) #2
  const lbRes = await request(app)
    .get("/api/leaderboard?tab=written&period=all")
    .set("Authorization", `Bearer ${cadet1.token}`);
  assert.equal(lbRes.status, 200);
  assert.deepEqual(
    lbRes.body.entries.map((e) => e.displayName),
    ["Neha V.", "Aarav S."]
  );
  assert.equal(lbRes.body.entries[0].writtenBestAccuracy, 80);
  assert.equal(lbRes.body.currentUserEntry.rank, 2);
});

test("B2B Academy: director creates academy & batch, students join via code, mentor creates custom exam & pushes curated/custom live, inspects dossier, posts remark, views batch leaderboard, and exports CSV", async () => {
  const director = await registerUser("Col. Rajesh Nair", "director@academy.in");
  const student1 = await registerUser("Rohan Kulkarni", "rohan@student.in");
  const student2 = await registerUser("Simran Gill", "simran@student.in");
  const outsider = await registerUser("Outsider User", "outsider@student.in");

  // 1. Director creates Academy + first batch
  const createRes = await request(app)
    .post("/api/academy/create")
    .set("Authorization", `Bearer ${director.token}`)
    .send({
      academyName: "Cavalier SSB Academy",
      city: "Dehradun",
      initialBatchName: "CDS-2 2027 Batch A",
      targetExam: "CDS",
    });
  assert.equal(createRes.status, 201);
  const batchId = createRes.body.batch.id;
  const joinCode = createRes.body.batch.joinCode;
  assert.ok(joinCode.includes("-"));

  // 2. Students enroll via join code; bad code returns 404
  const badJoin = await request(app)
    .post("/api/academy/join")
    .set("Authorization", `Bearer ${student1.token}`)
    .send({ joinCode: "NOPE-9999" });
  assert.equal(badJoin.status, 404);

  const join1 = await request(app)
    .post("/api/academy/join")
    .set("Authorization", `Bearer ${student1.token}`)
    .send({ joinCode });
  assert.equal(join1.status, 200);

  const join2 = await request(app)
    .post("/api/academy/join")
    .set("Authorization", `Bearer ${student2.token}`)
    .send({ joinCode });
  assert.equal(join2.status, 200);

  // 3. Mentor pushes curated CDS Mock 1 LIVE to batch
  const assignCurated = await request(app)
    .post("/api/academy/assignments")
    .set("Authorization", `Bearer ${director.token}`)
    .send({
      batchId,
      mockKey: "cds-mock-1",
      isLive: true,
      instructions: "Complete before Saturday morning drill",
    });
  assert.equal(assignCurated.status, 201);

  // 4. Mentor builds a Custom MCQ Exam and pushes it LIVE to batch immediately
  const customExamRes = await request(app)
    .post("/api/academy/custom-exams")
    .set("Authorization", `Bearer ${director.token}`)
    .send({
      title: "Academy Weekly Defence Current Affairs",
      examType: "CDS",
      durationMinutes: 15,
      positiveMarks: 2,
      negativeMarks: 0.5,
      publishToBatchId: batchId,
      instructions: "Weekly faculty test",
      questions: [
        {
          section: "Defence GK",
          question: "Which command of the Indian Army is headquartered in Pune?",
          options: ["Northern Command", "Southern Command", "Eastern Command", "Central Command"],
          correctAnswer: "Southern Command",
          explanation: "Southern Command is headquartered in Pune.",
        },
        {
          section: "Maths",
          question: "What is 12^2 + 5^2?",
          options: ["144", "156", "169", "196"],
          correctAnswer: "169",
          explanation: "144 + 25 = 169.",
        },
      ],
    });
  assert.equal(customExamRes.status, 201);
  const customMockKey = customExamRes.body.exam.mockKey;

  // 5. Outsider cannot access the academy's custom exam (403)
  const outsiderPaper = await request(app)
    .get(`/api/written/mocks/${encodeURIComponent(customMockKey)}`)
    .set("Authorization", `Bearer ${outsider.token}`);
  assert.equal(outsiderPaper.status, 403);

  // 6. Enrolled Student 1 sees 2 live exams on /api/academy/me and completes the custom exam (2/2 = 4/4, 100%)
  const stuStatus = await request(app)
    .get("/api/academy/me")
    .set("Authorization", `Bearer ${student1.token}`);
  assert.equal(stuStatus.status, 200);
  assert.equal(stuStatus.body.mode, "student");
  assert.equal(stuStatus.body.liveExams.length, 2);

  const customPaper = await request(app)
    .get(`/api/written/mocks/${encodeURIComponent(customMockKey)}`)
    .set("Authorization", `Bearer ${student1.token}`);
  assert.equal(customPaper.status, 200);
  assert.equal(customPaper.body.questions.length, 2);

  const stu1Submit = await request(app)
    .post("/api/written/submit")
    .set("Authorization", `Bearer ${student1.token}`)
    .send({
      mockKey: customMockKey,
      answers: [
        { questionId: "Q-1", selectedAnswer: "Southern Command" },
        { questionId: "Q-2", selectedAnswer: "169" },
      ],
      timeTaken: 95,
    });
  assert.equal(stu1Submit.status, 201);
  assert.equal(stu1Submit.body.attempt.score, 4);
  assert.equal(stu1Submit.body.attempt.accuracy, 100);

  // Student 2 gets 1 right (+2) and 1 wrong (-0.5) => 1.5 / 4 (50%)
  const stu2Submit = await request(app)
    .post("/api/written/submit")
    .set("Authorization", `Bearer ${student2.token}`)
    .send({
      mockKey: customMockKey,
      answers: [
        { questionId: "Q-1", selectedAnswer: "Southern Command" },
        { questionId: "Q-2", selectedAnswer: "144" },
      ],
      timeTaken: 110,
    });
  assert.equal(stu2Submit.status, 201);
  assert.equal(stu2Submit.body.attempt.score, 1.5);
  assert.equal(stu2Submit.body.attempt.accuracy, 50);

  // 7. Mentor posts a coaching remark for Student 1
  const remarkRes = await request(app)
    .post("/api/academy/remarks")
    .set("Authorization", `Bearer ${director.token}`)
    .send({
      studentId: student1.userId,
      module: "WRITTEN",
      readinessTag: "Recommended Track",
      remark: "Outstanding accuracy in weekly defence drill.",
      actionItem: "Attempt CDS Mock 2 next.",
    });
  assert.equal(remarkRes.status, 201);

  // Student 1 sees the remark in Profile details
  const stuProfile = await request(app)
    .get("/api/profile/details")
    .set("Authorization", `Bearer ${student1.token}`);
  assert.equal(stuProfile.status, 200);
  assert.equal(stuProfile.body.academyMembership.academy.name, "Cavalier SSB Academy");
  assert.equal(stuProfile.body.mentorRemarks.length, 1);
  assert.equal(stuProfile.body.mentorRemarks[0].readinessTag, "Recommended Track");

  // 8. Mentor checks Dashboard: KPIs, roster, private Batch Leaderboard, and live completion counts
  const dashRes = await request(app)
    .get(`/api/academy/dashboard?batchId=${batchId}`)
    .set("Authorization", `Bearer ${director.token}`);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.kpis.totalStudents, 2);
  assert.equal(dashRes.body.kpis.avgWrittenAccuracy, 75);
  assert.deepEqual(
    dashRes.body.batchLeaderboard.written.map((r) => r.name),
    ["Rohan Kulkarni", "Simran Gill"]
  );

  // Mentor can inspect Student 1's written report directly
  const mentorReportView = await request(app)
    .get(`/api/written/report/${stu1Submit.body.attemptId}`)
    .set("Authorization", `Bearer ${director.token}`);
  assert.equal(mentorReportView.status, 200);

  // Mentor can inspect Student 1's full dossier
  const dossierRes = await request(app)
    .get(`/api/academy/students/${student1.userId}`)
    .set("Authorization", `Bearer ${director.token}`);
  assert.equal(dossierRes.status, 200);
  assert.equal(dossierRes.body.writtenAttempts.length, 1);
  assert.equal(dossierRes.body.remarks.length, 1);

  // Assignments list shows 2 / 2 completion for the custom exam
  const asgnRes = await request(app)
    .get(`/api/academy/assignments?batchId=${batchId}`)
    .set("Authorization", `Bearer ${director.token}`);
  assert.equal(asgnRes.status, 200);
  const customAsgn = asgnRes.body.assignments.find((a) => a.mockKey === customMockKey);
  assert.equal(customAsgn.completedCount, 2);
  assert.equal(customAsgn.totalBatchStudents, 2);

  // 9. Mentor exports CSV Batch Report
  const csvRes = await request(app)
    .get(`/api/academy/export?batchId=${batchId}`)
    .set("Authorization", `Bearer ${director.token}`);
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.text.includes("Candidate Name"));
  assert.ok(csvRes.text.includes("Rohan Kulkarni"));
  assert.ok(csvRes.text.includes("Simran Gill"));
});
