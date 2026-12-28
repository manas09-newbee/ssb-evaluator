const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const { app, store, resetState } = require("./helpers/testHarness");
const {
  formatLeaderboardName,
  clearLeaderboardCache,
} = require("../modules/leaderboard/leaderboard.service");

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
    userId: String(res.body._id || res.body.id || res.body.user?.id),
  };
}

test("Leaderboard: formatLeaderboardName preserves privacy with first name + last initial", () => {
  assert.equal(formatLeaderboardName("Mohit Sharma"), "Mohit S.");
  assert.equal(formatLeaderboardName("Rohan Kumar Singh"), "Rohan S.");
  assert.equal(formatLeaderboardName("Ananya"), "Ananya");
  assert.equal(formatLeaderboardName("   "), "Cadet");
});

test("Leaderboard: requires authentication and rejects invalid tab or period query params", async () => {
  const unauthRes = await request(app).get("/api/leaderboard");
  assert.equal(unauthRes.status, 401);

  const u = await registerUser("Vikram Mehta", "vikram@example.com");

  const badTab = await request(app)
    .get("/api/leaderboard?tab=invalid")
    .set("Authorization", `Bearer ${u.token}`);
  assert.equal(badTab.status, 400);

  const badPeriod = await request(app)
    .get("/api/leaderboard?tab=overall&period=month")
    .set("Authorization", `Bearer ${u.token}`);
  assert.equal(badPeriod.status, 400);
});

test("Leaderboard: ranks candidates accurately across Overall, OIR, PPDT, and Streak tabs without leaking emails", async () => {
  const mohit = await registerUser("Mohit Sharma", "mohit.private@example.com");
  const priya = await registerUser("Priya Nair", "priya.private@example.com");
  const arjun = await registerUser("Arjun Verma", "arjun.private@example.com");

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

  // Mohit: strongest OIR (92% accuracy across 2 mocks) + decent PPDT (7.5)
  store.oirAttempts.push(
    {
      _id: "oir-m1",
      user: mohit.userId,
      mockId: 1,
      accuracy: 92,
      score: 46,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 1000,
      oirRating: "OIR 1",
      createdAt: now,
    },
    {
      _id: "oir-m2",
      user: mohit.userId,
      mockId: 2,
      accuracy: 88,
      score: 44,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 1050,
      oirRating: "OIR 2",
      createdAt: now,
    }
  );
  store.ppdtReports.push({
    _id: "ppdt-m1",
    user: mohit.userId,
    storyScore: 7,
    olqScores: { leadership: 8, reasoning: 8 },
    createdAt: now,
  });
  store.interviewPreparations.push({
    _id: "prep-m1",
    user: mohit.userId,
    isLatest: true,
    completedCount: 15,
    totalQuestions: 20,
    progressPercent: 75,
    updatedAt: now,
    createdAt: now,
  });

  // Priya: highest PPDT composite (9.2) + 3-day consecutive streak
  store.ppdtReports.push({
    _id: "ppdt-p1",
    user: priya.userId,
    storyScore: 9,
    olqScores: { leadership: 9, courage: 10 },
    createdAt: now,
  });
  store.oirAttempts.push(
    {
      _id: "oir-p1",
      user: priya.userId,
      mockId: 1,
      accuracy: 70,
      score: 35,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 1400,
      oirRating: "OIR 3",
      createdAt: yesterday,
    },
    {
      _id: "oir-p2",
      user: priya.userId,
      mockId: 2,
      accuracy: 74,
      score: 37,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 1300,
      oirRating: "OIR 3",
      createdAt: twoDaysAgo,
    }
  );

  // Arjun: modest OIR only (60%)
  store.oirAttempts.push({
    _id: "oir-a1",
    user: arjun.userId,
    mockId: 1,
    accuracy: 60,
    score: 30,
    maxScore: 50,
    totalQuestions: 50,
    timeTaken: 1500,
    oirRating: "OIR 4",
    createdAt: now,
  });

  clearLeaderboardCache();

  // 1. Overall tab
  const overallRes = await request(app)
    .get("/api/leaderboard?tab=overall&period=all")
    .set("Authorization", `Bearer ${mohit.token}`);
  assert.equal(overallRes.status, 200);
  assert.equal(overallRes.body.totalRanked, 3);
  assert.equal(overallRes.body.entries[0].displayName, "Mohit S.");
  assert.equal(overallRes.body.entries[0].isCurrentUser, true);
  assert.equal(overallRes.body.currentUserEntry.rank, 1);
  assert.equal(overallRes.body.currentUserEntry.showOnLeaderboard, true);

  // Ensure zero email addresses are present in response payload
  const rawJson = JSON.stringify(overallRes.body);
  assert.equal(rawJson.includes("@example.com"), false);

  // 2. OIR tab -> Mohit (92%) > Priya (74%) > Arjun (60%)
  const oirRes = await request(app)
    .get("/api/leaderboard?tab=oir")
    .set("Authorization", `Bearer ${priya.token}`);
  assert.equal(oirRes.status, 200);
  assert.deepEqual(
    oirRes.body.entries.map((e) => e.displayName),
    ["Mohit S.", "Priya N.", "Arjun V."]
  );
  assert.equal(oirRes.body.entries[0].oirRating, "OIR 1");
  assert.equal(oirRes.body.currentUserEntry.rank, 2);

  // 3. PPDT tab -> Priya (9.2) > Mohit (7.6); Arjun has no PPDT attempts
  const ppdtRes = await request(app)
    .get("/api/leaderboard?tab=ppdt")
    .set("Authorization", `Bearer ${arjun.token}`);
  assert.equal(ppdtRes.status, 200);
  assert.deepEqual(
    ppdtRes.body.entries.map((e) => e.displayName),
    ["Priya N.", "Mohit S."]
  );
  assert.equal(ppdtRes.body.currentUserEntry.rank, null);

  // 4. Streak tab -> Priya (3 days) is #1
  const streakRes = await request(app)
    .get("/api/leaderboard?tab=streak&period=week")
    .set("Authorization", `Bearer ${priya.token}`);
  assert.equal(streakRes.status, 200);
  assert.equal(streakRes.body.period, "all");
  assert.equal(streakRes.body.entries[0].displayName, "Priya N.");
  assert.equal(streakRes.body.entries[0].streak, 3);
});

test("Leaderboard: period=week excludes older attempts outside the last 7 days", async () => {
  const recentUser = await registerUser("Karan Patel", "karan@example.com");
  const oldUser = await registerUser("Deepak Joshi", "deepak@example.com");

  const now = new Date();
  const twentyDaysAgo = new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000);

  store.oirAttempts.push(
    {
      _id: "oir-recent",
      user: recentUser.userId,
      mockId: 1,
      accuracy: 78,
      score: 39,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 1200,
      createdAt: now,
    },
    {
      _id: "oir-old",
      user: oldUser.userId,
      mockId: 1,
      accuracy: 96,
      score: 48,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 900,
      createdAt: twentyDaysAgo,
    }
  );

  clearLeaderboardCache();

  const allRes = await request(app)
    .get("/api/leaderboard?tab=oir&period=all")
    .set("Authorization", `Bearer ${recentUser.token}`);
  assert.equal(allRes.status, 200);
  assert.equal(allRes.body.entries[0].displayName, "Deepak J.");

  const weekRes = await request(app)
    .get("/api/leaderboard?tab=oir&period=week")
    .set("Authorization", `Bearer ${recentUser.token}`);
  assert.equal(weekRes.status, 200);
  assert.equal(weekRes.body.totalRanked, 1);
  assert.equal(weekRes.body.entries[0].displayName, "Karan P.");
});

test("Leaderboard: Profile opt-out toggle hides candidate immediately and opt-in restores them", async () => {
  const sneha = await registerUser("Sneha Rao", "sneha@example.com");
  const rohit = await registerUser("Rohit Kapoor", "rohit@example.com");

  const now = new Date();
  store.oirAttempts.push(
    {
      _id: "oir-sneha",
      user: sneha.userId,
      mockId: 1,
      accuracy: 94,
      score: 47,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 950,
      createdAt: now,
    },
    {
      _id: "oir-rohit",
      user: rohit.userId,
      mockId: 1,
      accuracy: 80,
      score: 40,
      maxScore: 50,
      totalQuestions: 50,
      timeTaken: 1100,
      createdAt: now,
    }
  );

  clearLeaderboardCache();

  // Warm cache first: Sneha is #1
  const beforeRes = await request(app)
    .get("/api/leaderboard?tab=oir")
    .set("Authorization", `Bearer ${sneha.token}`);
  assert.equal(beforeRes.status, 200);
  assert.equal(beforeRes.body.entries[0].displayName, "Sneha R.");

  // Opt out via Profile API (should invalidate cache immediately)
  const optOutRes = await request(app)
    .put("/api/profile/details")
    .set("Authorization", `Bearer ${sneha.token}`)
    .send({ showOnLeaderboard: false });
  assert.equal(optOutRes.status, 200);
  assert.equal(optOutRes.body.user.showOnLeaderboard, false);

  // Confirm profile GET reflects preference
  const profileGet = await request(app)
    .get("/api/profile/details")
    .set("Authorization", `Bearer ${sneha.token}`);
  assert.equal(profileGet.status, 200);
  assert.equal(profileGet.body.user.showOnLeaderboard, false);

  // Sneha is removed from public entries, Rohit becomes #1, Sneha still sees private summary
  const hiddenRes = await request(app)
    .get("/api/leaderboard?tab=oir")
    .set("Authorization", `Bearer ${sneha.token}`);
  assert.equal(hiddenRes.status, 200);
  assert.equal(hiddenRes.body.totalRanked, 1);
  assert.equal(hiddenRes.body.entries[0].displayName, "Rohit K.");
  assert.equal(hiddenRes.body.currentUserEntry.showOnLeaderboard, false);
  assert.equal(hiddenRes.body.currentUserEntry.rank, null);

  // Opt back in -> Sneha immediately returns as #1
  const optInRes = await request(app)
    .put("/api/profile/details")
    .set("Authorization", `Bearer ${sneha.token}`)
    .send({ showOnLeaderboard: true });
  assert.equal(optInRes.status, 200);
  assert.equal(optInRes.body.user.showOnLeaderboard, true);

  const restoredRes = await request(app)
    .get("/api/leaderboard?tab=oir")
    .set("Authorization", `Bearer ${sneha.token}`);
  assert.equal(restoredRes.status, 200);
  assert.equal(restoredRes.body.totalRanked, 2);
  assert.equal(restoredRes.body.entries[0].displayName, "Sneha R.");
  assert.equal(restoredRes.body.currentUserEntry.rank, 1);
});
