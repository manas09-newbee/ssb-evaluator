const crypto = require("crypto");
const { generateWithGemini } = require("../../services/geminiClient");
const { callWithFallback } = require("../../services/groqService");
const { answerStudioBatchSchema } = require("../../services/aiSchemas");

const CATEGORIES = [
  {
    key: "personal_awareness",
    label: "Personal introduction and self-awareness",
    target: 3,
    batch: 1,
    piqFields: ["name", "dob", "maxResidence", "presentResidence", "permanentResidence", "presentOccupation"],
  },
  {
    key: "family_relationships",
    label: "Family and relationships",
    target: 3,
    batch: 1,
    piqFields: ["fatherOccupation", "fatherIncome", "motherOccupation", "motherIncome", "siblings"],
  },
  {
    key: "education_academics",
    label: "Education and academics",
    target: 3,
    batch: 1,
    piqFields: ["education_10th", "education_12th", "education_graduation"],
  },
  {
    key: "hobbies_interests",
    label: "Hobbies and interests",
    target: 3,
    batch: 2,
    piqFields: ["hobbies", "sports", "extracurricular"],
  },
  {
    key: "achievements_responsibilities",
    label: "Achievements and responsibilities",
    target: 3,
    batch: 2,
    piqFields: ["positionsOfResponsibility", "nccTraining", "sports", "extracurricular"],
  },
  {
    key: "friends_social",
    label: "Friends and social behaviour",
    target: 2,
    batch: 1,
    piqFields: ["presentResidence", "education_graduation", "hobbies", "sports", "extracurricular"],
  },
  {
    key: "defence_motivation",
    label: "Defence motivation and career goals",
    target: 3,
    batch: 2,
    piqFields: ["entry", "selectionBoard", "attempts", "previousSsbDetails", "nccTraining", "presentOccupation"],
  },
];

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.key, c]));

const FALLBACK_TEMPLATES = {
  personal_awareness: [
    {
      question: "Tell me about yourself, your place of maximum residence, and your daily routine.",
      whyGenerated: "Standard SSB opening question to assess self-awareness, clarity, and routine discipline.",
      modelAnswer:
        "Sir/Ma'am, I am from [Add your city/district and one notable factual detail about it]. Currently, I am [Add your study/work status]. My day follows a structured routine: [Add your actual morning, study/work, fitness, and evening habits]. One habit I am actively working to improve is [Add one honest habit].",
      modelAnswerRationale: "A crisp, chronological introduction shows structured thinking and lets the Interviewing Officer follow up on real habits.",
      missingDetails: ["Your hometown details", "Your actual daily schedule", "One genuine habit you are improving"],
      personalizationTips: ["Keep your introduction under 60–90 seconds.", "Name facts you can defend if cross-questioned."],
      reflectionQuestions: ["What are two practical strengths you have demonstrated in daily life?", "What is one genuine weakness you are actively working on?"],
      suggestedFollowUps: ["What two civic issues in your hometown need improvement?", "How do you plan your weekends differently from weekdays?"],
    },
    {
      question: "What are your honest strengths and two areas you are actively working to improve?",
      whyGenerated: "SSB officers evaluate self-awareness and honesty about personal limitations.",
      modelAnswer:
        "My key strength is [Add one specific strength, e.g. consistency in deadlines], which I demonstrated when [Add a real incident from academics, home, or college]. An area I am improving is [Add an honest weakness, e.g. overthinking before delegating tasks], and I am addressing it by [Add a concrete step you are currently taking].",
      modelAnswerRationale: "Linking every strength to an incident and every weakness to an active corrective step signals maturity.",
      missingDetails: ["A real incident backing your strength", "An honest weakness and corrective action"],
      personalizationTips: ["Avoid cliché weaknesses like 'I am a perfectionist'.", "Show measurable effort toward improvement."],
      reflectionQuestions: ["Which situation recently tested your patience or adaptability?", "What feedback do close friends or mentors give you most often?"],
      suggestedFollowUps: ["Give me an example where that weakness affected your work.", "How do you measure whether you are improving on it?"],
    },
    {
      question: "Describe a recent personal setback and explain how you responded to it.",
      whyGenerated: "Evaluates emotional balance, accountability, and ability to learn from failure.",
      modelAnswer:
        "In [Add timeframe], I faced a setback when [Describe the real academic, sports, or personal disappointment without blaming others]. Initially I felt [brief honest reflection], then I analyzed what went wrong: [Add 1–2 concrete causes]. I changed my approach by [Add specific steps], which resulted in [Add actual outcome or current progress].",
      modelAnswerRationale: "Ownership without excuses is closely watched in SSB interviews.",
      missingDetails: ["A real setback from your life", "Specific root causes and corrective action"],
      personalizationTips: ["Take responsibility for your own mistakes rather than blaming circumstances.", "Focus most of the answer on recovery steps."],
      reflectionQuestions: ["What decision would you handle differently if you faced that situation again?", "Who helped you keep perspective during that phase?"],
      suggestedFollowUps: ["What did you change permanently after that experience?", "How do you keep calm when plans fail?"],
    },
  ],
  family_relationships: [
    {
      question: "Tell me about your family members, what they do, and how you contribute at home.",
      whyGenerated: "Family background forms a core rapid-fire segment in SSB personal interviews.",
      modelAnswer:
        "My family consists of [Add number of family members, parents' occupations, and siblings' current status]. At home, I take responsibility for [Add real household chores, budgeting, errands, or mentoring siblings]. Staying with/close to them has taught me [Add one real value backed by family context].",
      modelAnswerRationale: "Officers check whether you genuinely understand and contribute to your family's day-to-day responsibilities.",
      missingDetails: ["Actual family members' occupations and status", "Specific responsibilities you handle at home"],
      personalizationTips: ["Know basic facts about your parents' work and approximate income.", "State practical chores rather than vague statements like 'I support my parents emotionally'."],
      reflectionQuestions: ["Which specific household task do you own every week?", "How do family decisions get made at your home?"],
      suggestedFollowUps: ["Who manages family finances and major decisions?", "What is one challenge your parents faced that shaped you?"],
    },
    {
      question: "Whom do you approach first in your family during a difficult decision, and why?",
      whyGenerated: "Explores emotional openness, trust, and decision-making maturity within the family.",
      modelAnswer:
        "When facing a difficult decision, I usually speak first with [Add the actual family member you trust most] because [Add a genuine quality, e.g. practical perspective or calm listening]. Before speaking to them, I try to [Add how you think through options yourself]. For example, when [Add a brief real situation], their advice helped me [Add outcome].",
      modelAnswerRationale: "Balanced candidates seek perspective while still owning the final decision.",
      missingDetails: ["Which family member you turn to", "A real decision example"],
      personalizationTips: ["Show respect for elders while demonstrating independent thinking.", "Prepare a concrete example before the interview."],
      reflectionQuestions: ["When did you last disagree with your parents, and how was it resolved?", "What quality do you admire most in your mother and father respectively?"],
      suggestedFollowUps: ["Have you ever taken a decision against their initial advice?", "Who in the family comes to you for help?"],
    },
    {
      question: "Tell me about a time you disagreed with a family member and how you resolved it.",
      whyGenerated: "Tests maturity, respect, and conflict-resolution ability in close relationships.",
      modelAnswer:
        "A disagreement came up regarding [Add a real, everyday topic such as career path, study plan, or household routine]. I listened to their concern, which was [Add their perspective fairly], and explained my reasoning clearly using [Add facts or plan]. We reached a middle ground by [Add actual resolution].",
      modelAnswerRationale: "Healthy disagreement resolved constructively shows emotional poise and communication clarity.",
      missingDetails: ["A genuine disagreement topic", "How the conversation ended constructively"],
      personalizationTips: ["Avoid portraying family members negatively.", "Keep the focus on calm dialogue and mutual understanding."],
      reflectionQuestions: ["What did you learn about your family member's perspective?", "How do you react when a conversation turns heated?"],
      suggestedFollowUps: ["Would you handle that disagreement differently today?", "How do you balance family expectations with personal goals?"],
    },
  ],
  education_academics: [
    {
      question: "Walk me through your academic journey from Class 10 onwards and explain any variations in your marks.",
      whyGenerated: "SSB officers check consistency, effort, and honest accountability for academic trends.",
      modelAnswer:
        "In Class 10 I scored [Add actual %/board/year], in Class 12 [Add actual %/stream/year], and in graduation [Add actual degree/% or CGPA]. Wherever there was a dip/rise, the practical reason was [Add honest reason such as transition to hostel, subject difficulty, or improved study routine]. That phase taught me [Add lesson].",
      modelAnswerRationale: "Straightforward numbers with honest explanations prevent contradictions during rapid-fire questioning.",
      missingDetails: ["Exact Class 10, Class 12, and graduation percentages/years", "Honest reason for any fluctuation"],
      personalizationTips: ["Memorize your exact marks, passing years, and board names.", "Never make excuses—state what happened and what you adjusted."],
      reflectionQuestions: ["Which academic period are you most proud of, and why?", "Were there subjects where you had to work unusually hard?"],
      suggestedFollowUps: ["Which subjects did you enjoy most and least?", "Why did you choose your current stream or degree?"],
    },
    {
      question: "Which subject have you liked the most and which the least, and how did you handle the difficult one?",
      whyGenerated: "Tests intellectual curiosity and persistence when dealing with less-preferred tasks.",
      modelAnswer:
        "My favorite subject was [Add real subject] because [Add practical reason linked to how you learned or applied it]. My toughest subject was [Add real subject] due to [Add specific difficulty]. To clear it well, I [Add concrete method such as daily practice problems, peer study, or faculty office hours] and achieved [Add actual result].",
      modelAnswerRationale: "A future officer must stay effective even on work that does not come naturally.",
      missingDetails: ["Favorite and least favorite subjects", "Study tactic used on the weaker subject"],
      personalizationTips: ["Refresh fundamental concepts from your favorite subject—IOs often ask basic technical questions.", "Mention real steps taken to improve in the weaker subject."],
      reflectionQuestions: ["Can you explain one core concept from your favorite subject in 30 seconds?", "How does your education help you in day-to-day problem solving?"],
      suggestedFollowUps: ["Explain one practical application of your favorite subject.", "Who was your most influential teacher and why?"],
    },
    {
      question: "How have you spent your time since finishing your last qualification (or alongside current studies)?",
      whyGenerated: "Examines initiative, time utilization, and accountability during transition or preparation phases.",
      modelAnswer:
        "Since [Add graduation/current semester], I have structured my time around [Add primary focus: exam prep, job, internship, or family work]. Alongside that, I maintain [Add real skill-building, reading, or fitness habit]. My measurable progress so far includes [Add concrete milestone].",
      modelAnswerRationale: "Productive use of unstructured time is a strong indicator of self-discipline.",
      missingDetails: ["Exact timeline of your current occupation/gap", "Concrete milestones or skills built"],
      personalizationTips: ["Prepare honest specifics if you have a gap year.", "Highlight disciplined habits rather than generic claims."],
      reflectionQuestions: ["What new skill or habit have you built in the last 6 months?", "If you are not selected in this attempt, what is your backup plan?"],
      suggestedFollowUps: ["Why didn't you take up a full-time job during preparation?", "What is your realistic Plan B career path?"],
    },
  ],
  hobbies_interests: [
    {
      question: "What are your hobbies, how often do you practice them, and what practical depth have you built?",
      whyGenerated: "SSB officers frequently probe hobbies to distinguish genuine interests from resume fillers.",
      modelAnswer:
        "My main hobby is [Add genuine hobby from your life]. I practice it [Add real frequency, e.g. 4 times a week for 45 minutes]. Over time I have learned [Add 1–2 concrete technical or practical facts about it], and I enjoy it because [Add honest reason].",
      modelAnswerRationale: "Genuine hobbies show balanced personality and real curiosity beyond exam books.",
      missingDetails: ["Specific genuine hobbies", "Frequency and practical knowledge gained"],
      personalizationTips: ["Only list hobbies you actively practice and can answer factual questions about.", "Know basic terminology, rules, or gear related to your hobby."],
      reflectionQuestions: ["When was the last time you practiced your hobby?", "What specific challenge or technique are you currently learning in it?"],
      suggestedFollowUps: ["Who is a notable practitioner or benchmark in your hobby?", "How much time/budget do you allocate to it each month?"],
    },
    {
      question: "Which sports or physical fitness activities do you pursue regularly, and what has team play taught you?",
      whyGenerated: "Checks physical stamina, sportsmanship, and teamwork habits.",
      modelAnswer:
        "For physical fitness and sports, I do [Add actual sport or fitness routine such as running, football, bodyweight training]. I train [Add honest days/week]. Playing/training regularly has taught me [Add practical takeaway backed by a real match or training moment].",
      modelAnswerRationale: "Consistent fitness reflects discipline and readiness for academy training.",
      missingDetails: ["Actual sport/fitness routine", "Frequency and real example"],
      personalizationTips: ["Know basic rules, court/field dimensions, and current events of any sport you list.", "Be honest about your current fitness level."],
      reflectionQuestions: ["What are your current timings or benchmarks (e.g. running distance/push-ups)?", "Describe a tense match or workout moment you handled well."],
      suggestedFollowUps: ["What are two key rules or positions in your sport?", "How do you maintain fitness during busy exam weeks?"],
    },
    {
      question: "Tell me about an extra-curricular activity or skill you pursued outside compulsory academics.",
      whyGenerated: "Explores initiative, breadth of interest, and social engagement.",
      modelAnswer:
        "Outside academics, I got involved in [Add real activity: club, volunteering, event, coding, music, debate]. My specific role was [Add what you personally did]. The main challenge was [Add real obstacle] and we managed it by [Add concrete action].",
      modelAnswerRationale: "Voluntary participation shows self-starter attitude and willingness to contribute to a group.",
      missingDetails: ["Actual extra-curricular activity", "Your specific contribution"],
      personalizationTips: ["Use 'I' for your exact tasks and 'we' for team outcomes.", "Stay grounded and accurate."],
      reflectionQuestions: ["What skill from that activity still helps you today?", "Why did you pick that activity over others?"],
      suggestedFollowUps: ["How did you manage studies alongside this activity?", "What would you improve if you organized it again?"],
    },
  ],
  achievements_responsibilities: [
    {
      question: "What positions of responsibility have you held, and what concrete challenge did you handle in one of them?",
      whyGenerated: "Directly explores organizing ability, ownership, and practical leadership.",
      modelAnswer:
        "I held the role of [Add actual role in school, college, NCC, or home]. During [Add specific event or period], we faced [Add real problem]. I organized [Add 2–3 concrete actions you took], coordinated with [Add who you worked with], and achieved [Add real measurable outcome].",
      modelAnswerRationale: "Leadership in SSB is assessed through everyday problem-solving rather than big titles.",
      missingDetails: ["Actual position or informal responsibility", "One concrete challenge and your steps"],
      personalizationTips: ["If you held no formal title, talk honestly about an informal responsibility at home or college.", "Avoid exaggerating small duties."],
      reflectionQuestions: ["How were you chosen for that responsibility?", "What mistake did you make in that role and correct later?"],
      suggestedFollowUps: ["How did you handle a team member who wasn't contributing?", "What resources or budget did you have to manage?"],
    },
    {
      question: "What do you consider your most meaningful achievement so far, and why?",
      whyGenerated: "Highlights what the candidate values and how much sustained effort they can put in.",
      modelAnswer:
        "My most meaningful achievement is [Add a genuine achievement—academic, sporting, personal, or community]. What made it tough was [Add actual hurdle]. I worked toward it by [Add consistent effort over time]. Achieving it showed me [Add honest personal insight].",
      modelAnswerRationale: "Officers care about effort and growth behind an achievement, not just the trophy.",
      missingDetails: ["A genuine personal achievement", "Specific effort and obstacle overcome"],
      personalizationTips: ["Pick an achievement you genuinely earned and can describe step-by-step.", "Keep the tone humble and factual."],
      reflectionQuestions: ["Who supported you while working toward this goal?", "What goal are you working toward next?"],
      suggestedFollowUps: ["How did that achievement change your routine or confidence?", "Would you have achieved it without peer or mentor support?"],
    },
    {
      question: "Describe a situation where a group task was falling behind schedule and you stepped in.",
      whyGenerated: "Tests practical initiative, cooperation, and calm execution under time pressure.",
      modelAnswer:
        "During [Add real group project, college fest, or family task], we fell behind because [Add actual bottleneck]. I took initiative to [Add concrete plan: split tasks, clarify priorities, check progress], kept the tone supportive rather than blaming anyone, and we completed [Add honest outcome].",
      modelAnswerRationale: "Clear task prioritization and steady cooperation reflect officer-like functioning.",
      missingDetails: ["A real group situation", "Exact actions you personally took"],
      personalizationTips: ["Focus on concrete steps, timelines, and teamwork.", "Mention what you learned about coordinating different personalities."],
      reflectionQuestions: ["How did your teammates respond to your suggestions?", "What would you do earlier next time to prevent delays?"],
      suggestedFollowUps: ["Did anyone disagree with your plan?", "How do you decide who gets which task in a team?"],
    },
  ],
  friends_social: [
    {
      question: "Describe your closest friends—what qualities do you appreciate in them, and what do they appreciate in you?",
      whyGenerated: "Reveals peer adaptability, social values, and how the candidate functions in groups.",
      modelAnswer:
        "My closest friends are [Add general context, e.g. 2–3 friends from school/college/neighbourhood without unnecessary personal details]. What I appreciate most in them is [Add genuine qualities like honesty or reliability]. They generally rely on me for [Add honest role you play in the group].",
      modelAnswerRationale: "Your friendships and honest awareness of them reflect social adaptability and loyalty.",
      missingDetails: ["Real qualities you value in friends", "Your honest role among peers"],
      personalizationTips: ["Avoid overly idealized descriptions of friends or yourself.", "Be ready to name one quality you dislike in a friend too."],
      reflectionQuestions: ["What habit in people makes it hard for you to work with them?", "How quickly do you adjust when meeting a new group of people?"],
      suggestedFollowUps: ["Tell me about a time you stood by a friend during a tough phase.", "How do you handle a friend whose habits conflict with your goals?"],
    },
    {
      question: "How do you handle disagreements inside a peer group or when working with someone whose style differs from yours?",
      whyGenerated: "Assesses cooperation, empathy, and composure in team environments.",
      modelAnswer:
        "When my approach differs from a teammate's, I first listen to understand their objective rather than reacting immediately. In [Add a real college/sports/work example], we compared both options on [Add practical criterion like time or fairness] and agreed on [Add actual compromise/outcome].",
      modelAnswerRationale: "SSB looks closely at whether candidates can unite diverse peers around a common task.",
      missingDetails: ["A real peer disagreement example", "Practical compromise reached"],
      personalizationTips: ["Show firmness on the goal and flexibility on approach.", "Keep the example realistic and modest."],
      reflectionQuestions: ["When is it better to adapt versus stand firm on your point?", "How do you keep communication open after a disagreement?"],
      suggestedFollowUps: ["Have you ever had to say no to a close friend?", "What kind of people do you find easiest to lead?"],
    },
  ],
  defence_motivation: [
    {
      question: "Why do you want to join the Indian Armed Forces specifically, and which branch/arm interests you most?",
      whyGenerated: "Core motivation question for every SSB entry to check informed commitment versus surface attraction.",
      modelAnswer:
        "My motivation comes from [Add your honest personal reason—values, family influence, NCC exposure, or desire for purposeful service]. Specifically, I am drawn to [Add your target service/arm and entry] because [Add 1–2 factual reasons about its role and day-to-day responsibilities]. I also understand the demands of [Add realistic aspect like postings, discipline, or adaptability].",
      modelAnswerRationale: "Officers value genuine, well-informed motivation grounded in realistic awareness of military life.",
      missingDetails: ["Your honest personal reason for choosing Defence", "Your preferred service/arm/corps and why"],
      personalizationTips: ["Research the structure, ranks, recent modernization, and role of your chosen arm.", "Avoid memorized patriotic slogans; speak plainly and sincerely."],
      reflectionQuestions: ["What realistic hardship of Armed Forces life are you most prepared for?", "Which specific arm/branch suits your educational background best?"],
      suggestedFollowUps: ["Name two major operational roles or equipment of your preferred branch.", "What distinguishes Armed Forces leadership from corporate management?"],
    },
    {
      question: "How have you prepared for this entry, and what did you learn from any previous attempts (if applicable)?",
      whyGenerated: "Examines persistence, self-reflection, and disciplined preparation habits.",
      modelAnswer:
        "For this entry, I focused on [Add real preparation steps: academics, physical fitness, current affairs, communication]. [If repeater: From my previous SSB attempt(s), I reflected on specific gaps such as ____ and worked on ____.] My focus today is bringing honest, structured responses backed by real habits.",
      modelAnswerRationale: "Sincere reflection and steady self-improvement indicate trainability and resilience.",
      missingDetails: ["Exact preparation steps you took", "Previous SSB learnings if you are a repeater"],
      personalizationTips: ["Never blame previous SSB assessors or boards if you are a repeater.", "Keep notes on recent national/defence affairs."],
      reflectionQuestions: ["If this is your first attempt, how did you plan your preparation?", "What current defence news item caught your attention recently?"],
      suggestedFollowUps: ["Tell me about two recent geopolitical events affecting India's security.", "What is your honest Plan B if you do not get recommended?"],
    },
    {
      question: "What are your medium-term career goals if selected—and what is your practical alternative plan if not?",
      whyGenerated: "Tests pragmatic planning, ambition, and emotional steadiness.",
      modelAnswer:
        "If recommended, my focus will be completing academy training sincerely, building strong technical and field fundamentals in [Add preferred arm/branch], and earning the trust of the troops I lead. Alongside preparing seriously, my practical fallback plan is [Add real backup path based on your education/skills] so I stay productive and independent.",
      modelAnswerRationale: "Having a realistic backup plan does not reduce commitment—it proves clear judgment and maturity.",
      missingDetails: ["Your realistic career backup plan based on your degree/experience", "Specific arm/branch preference"],
      personalizationTips: ["Name a concrete, actionable fallback rather than 'I'll keep trying forever'.", "Align your fallback with skills you already possess."],
      reflectionQuestions: ["What step have you taken to keep your fallback career viable?", "How do you define success five years from now?"],
      suggestedFollowUps: ["Why would you still choose Defence over a higher-paying civilian role?", "What quality of a junior officer matters most in the first two years?"],
    },
  ],
};

function hasValue(val) {
  return typeof val === "string" && val.trim().length > 0;
}

function getCategorySupportLevel(categoryKey, flatPiq = {}) {
  const cat = CATEGORY_MAP.get(categoryKey);
  if (!cat) return { level: "none", populatedFields: [] };
  const populatedFields = cat.piqFields.filter((f) => hasValue(flatPiq[f]));
  if (populatedFields.length === 0) return { level: "none", populatedFields };
  if (populatedFields.length >= 2 || (categoryKey === "hobbies_interests" && populatedFields.length >= 1)) {
    return { level: "strong", populatedFields };
  }
  return { level: "partial", populatedFields };
}

function sanitizePiqSummaryForPrompt(flatPiq = {}) {
  const allowedKeys = [
    "selectionBoard",
    "entry",
    "name",
    "dob",
    "maxResidence",
    "presentResidence",
    "permanentResidence",
    "fatherOccupation",
    "fatherIncome",
    "motherOccupation",
    "motherIncome",
    "siblings",
    "education_10th",
    "education_12th",
    "education_graduation",
    "presentOccupation",
    "nccTraining",
    "sports",
    "hobbies",
    "extracurricular",
    "positionsOfResponsibility",
    "attempts",
    "previousSsbDetails",
  ];

  const summary = {};
  for (const key of allowedKeys) {
    const val = typeof flatPiq[key] === "string" ? flatPiq[key].trim() : "";
    if (val) summary[key] = val.slice(0, 500);
  }
  return summary;
}

const ANSWER_STUDIO_SYSTEM_PROMPT =
  "You are a veteran Indian Armed Forces SSB Interviewing Officer creating PIQ Answer Studio preparation guides. Return ONLY a single valid RFC 8259 JSON object matching the requested schema. Escape all double quotes inside strings, omit trailing commas, and never invent missing candidate facts.";

function parseBoundedTimeoutMs(envValue, fallback, min = 10000, max = 60000) {
  const parsed = Number.parseInt(String(envValue || ""), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function buildBatchPrompt(batchNumber, categoriesInBatch, piqSummary) {
  const categorySpec = categoriesInBatch
    .map((c) => `- "${c.key}": EXACTLY ${c.target}`)
    .join("\n");
  const totalInBatch = categoriesInBatch.reduce((acc, c) => acc + c.target, 0);

  return `Generate EXACTLY ${totalInBatch} realistic, non-repetitive SSB personal interview questions with concise preparation model answers for batch ${batchNumber}.

Category counts:
${categorySpec}

Supplied PIQ (only explicit facts exist; missing fields are unavailable):
${JSON.stringify(piqSummary)}

Honesty rules:
- answerSource="piq_based": ONLY when supplied PIQ facts directly support the answer; list them in piqDetailsUsed.
- answerSource="partially_personalized": Partial facts exist; use bracketed placeholders like [Add real example] for missing specifics.
- answerSource="illustrative": No relevant PIQ facts; NEVER fabricate family/friends/achievements/attempts/hobbies; leave piqDetailsUsed=[] and use bracketed placeholders.

Conciseness rules (keep every required item complete and valid JSON):
- modelAnswer: 2-4 plain spoken first-person sentences (no clichés, no corporate jargon).
- whyGenerated & modelAnswerRationale: 1 concise sentence each.
- missingDetails, personalizationTips, reflectionQuestions: 1-2 short items each.
- suggestedFollowUps: 2 realistic IO follow-up questions each.

Return ONLY valid JSON:
{"questions":[{"category":"category_key","question":"string","whyGenerated":"string","answerSource":"piq_based|partially_personalized|illustrative","modelAnswer":"string","modelAnswerRationale":"string","piqDetailsUsed":[],"missingDetails":[],"personalizationTips":[],"reflectionQuestions":[],"suggestedFollowUps":[]}]}`;
}

function buildBatchRepairPrompt(batchNumber, categoriesInBatch, piqSummary, errorReason) {
  const base = buildBatchPrompt(batchNumber, categoriesInBatch, piqSummary);
  return `${base}\n\nPREVIOUS OUTPUT ERROR: ${errorReason}\nRegenerate the complete valid JSON object for ALL requested categories. Keep each text field brief so the JSON completes cleanly without truncation. No markdown fences or extra text.`;
}

function enforceHonestClassification(item, flatPiq) {
  const support = getCategorySupportLevel(item.category, flatPiq);
  let answerSource = item.answerSource;
  let piqDetailsUsed = Array.isArray(item.piqDetailsUsed) ? item.piqDetailsUsed.slice(0, 6) : [];
  let missingDetails = Array.isArray(item.missingDetails) ? item.missingDetails.slice(0, 6) : [];
  let reflectionQuestions = Array.isArray(item.reflectionQuestions)
    ? item.reflectionQuestions.slice(0, 3)
    : [];

  if (support.level === "none") {
    answerSource = "illustrative";
    piqDetailsUsed = [];
    if (missingDetails.length === 0) {
      missingDetails = ["Relevant personal details were not provided in your PIQ for this section."];
    }
    if (reflectionQuestions.length === 0) {
      reflectionQuestions = [
        "What genuine experience from your daily life best answers this question?",
        "What concrete fact can you share if the Interviewing Officer asks a follow-up?",
      ];
    }
  } else if (support.level === "partial" && answerSource === "piq_based") {
    answerSource = "partially_personalized";
    if (missingDetails.length === 0) {
      missingDetails = ["Add one concrete real-life incident to support the facts listed in your PIQ."];
    }
  } else if (answerSource === "illustrative") {
    piqDetailsUsed = [];
    if (reflectionQuestions.length === 0) {
      reflectionQuestions = [
        "Which real example from your own experience fits this question best?",
      ];
    }
  } else if (answerSource === "piq_based" && piqDetailsUsed.length === 0) {
    answerSource = "partially_personalized";
  }

  return {
    category: item.category,
    question: String(item.question || "").trim(),
    whyGenerated: String(item.whyGenerated || "").trim(),
    answerSource,
    modelAnswer: String(item.modelAnswer || "").trim(),
    modelAnswerRationale: String(item.modelAnswerRationale || "").trim(),
    piqDetailsUsed,
    missingDetails,
    personalizationTips: Array.isArray(item.personalizationTips)
      ? item.personalizationTips.slice(0, 5)
      : [],
    reflectionQuestions,
    suggestedFollowUps: Array.isArray(item.suggestedFollowUps)
      ? item.suggestedFollowUps.slice(0, 4)
      : [],
  };
}

function assembleExactlyTwentyQuestions(rawItems, flatPiq) {
  const seenQuestions = new Set();
  const buckets = new Map(CATEGORIES.map((c) => [c.key, []]));
  const overflow = [];

  for (const item of rawItems) {
    if (!item || !CATEGORY_MAP.has(item.category)) continue;
    const normalizedQ = String(item.question || "").trim().toLowerCase();
    if (!normalizedQ || seenQuestions.has(normalizedQ)) continue;
    seenQuestions.add(normalizedQ);

    const sanitized = enforceHonestClassification(item, flatPiq);
    const cat = CATEGORY_MAP.get(item.category);
    const bucket = buckets.get(item.category);
    if (bucket.length < cat.target) {
      bucket.push(sanitized);
    } else {
      overflow.push(sanitized);
    }
  }

  // Ensure every category hits its target count without inventing fake candidate facts
  for (const cat of CATEGORIES) {
    const bucket = buckets.get(cat.key);
    const fallbacks = FALLBACK_TEMPLATES[cat.key] || [];
    let fallbackIdx = 0;

    while (bucket.length < cat.target && fallbackIdx < fallbacks.length) {
      const fb = fallbacks[fallbackIdx++];
      const key = fb.question.trim().toLowerCase();
      if (seenQuestions.has(key)) continue;
      seenQuestions.add(key);
      bucket.push({
        category: cat.key,
        question: fb.question,
        whyGenerated: fb.whyGenerated,
        answerSource: "illustrative",
        modelAnswer: fb.modelAnswer,
        modelAnswerRationale: fb.modelAnswerRationale,
        piqDetailsUsed: [],
        missingDetails: fb.missingDetails || [],
        personalizationTips: fb.personalizationTips || [],
        reflectionQuestions: fb.reflectionQuestions || [],
        suggestedFollowUps: fb.suggestedFollowUps || [],
      });
    }

    while (bucket.length < cat.target && overflow.length > 0) {
      const next = overflow.shift();
      bucket.push({
        ...next,
        category: cat.key,
      });
    }
  }

  // Order deterministically by category and assign q01..q20
  const ordered = [];
  for (const cat of CATEGORIES) {
    const bucket = buckets.get(cat.key) || [];
    for (const item of bucket) {
      if (ordered.length >= 20) break;
      const number = ordered.length + 1;
      ordered.push({
        questionId: `q${String(number).padStart(2, "0")}`,
        number,
        category: cat.key,
        categoryLabel: cat.label,
        question: item.question,
        whyGenerated: item.whyGenerated,
        answerSource: item.answerSource,
        modelAnswer: item.modelAnswer,
        modelAnswerRationale: item.modelAnswerRationale,
        piqDetailsUsed: item.piqDetailsUsed,
        missingDetails: item.missingDetails,
        personalizationTips: item.personalizationTips,
        reflectionQuestions: item.reflectionQuestions,
        suggestedFollowUps: item.suggestedFollowUps,
        candidateAnswer: {
          draftText: "",
          draftUpdatedAt: null,
          finalText: "",
          finalSavedAt: null,
          updatedAt: null,
        },
        latestReview: null,
        reviewCache: {},
        answerSpecificFollowUps: [],
        isCompleted: false,
      });
    }
  }

  return ordered;
}

async function generateBatchWithMetrics(batchNumber, categoriesInBatch, piqSummary, { userId, hashSuffix }) {
  const prompt = buildBatchPrompt(batchNumber, categoriesInBatch, piqSummary);
  const geminiTimeoutMs = parseBoundedTimeoutMs(process.env.ANSWER_STUDIO_GEMINI_TIMEOUT_MS, 40000);
  const groqTimeoutMs = parseBoundedTimeoutMs(process.env.ANSWER_STUDIO_GROQ_TIMEOUT_MS, 30000);
  const maxOutputTokens = parseBoundedTimeoutMs(
    process.env.ANSWER_STUDIO_MAX_OUTPUT_TOKENS,
    6144,
    2048,
    16384
  );

  const startedAt = Date.now();
  const result = await callWithFallback({
    label: `AnswerStudio-B${batchNumber}`,
    geminiCall: (signal) =>
      generateWithGemini(prompt, {
        signal,
        responseMimeType: "application/json",
        maxOutputTokens,
        temperature: 0.2,
        thinkingLevel: "minimal",
        systemInstruction: ANSWER_STUDIO_SYSTEM_PROMPT,
      }),
    prompt,
    timeoutMs: geminiTimeoutMs,
    groqTimeoutMs,
    groqOptions: {
      jsonMode: true,
      maxCompletionTokens: maxOutputTokens,
      temperature: 0.1,
      systemPrompt: ANSWER_STUDIO_SYSTEM_PROMPT,
    },
    repairPromptBuilder: (_invalidRaw, errReason) =>
      buildBatchRepairPrompt(batchNumber, categoriesInBatch, piqSummary, errReason),
    schema: answerStudioBatchSchema,
    returnMetadata: true,
    dedupeKey: userId ? `as-gen-b${batchNumber}:${userId}:${hashSuffix}` : null,
  });

  const elapsedMs = Date.now() - startedAt;
  const itemCount = result.data?.questions?.length || 0;
  console.info(
    `[Answer Studio Batch ${batchNumber}] provider=${result.provider || "unknown"} elapsedMs=${elapsedMs} items=${itemCount} retryUsed=${Boolean(result.retryUsed)}`
  );

  return result;
}

async function generateTwentyQuestions(flatPiq, { userId, piqHash } = {}) {
  const piqSummary = sanitizePiqSummaryForPrompt(flatPiq);
  const batch1Categories = CATEGORIES.filter((c) => c.batch === 1);
  const batch2Categories = CATEGORIES.filter((c) => c.batch === 2);

  const hashSuffix = piqHash
    ? piqHash.slice(0, 16)
    : crypto.createHash("sha256").update(JSON.stringify(piqSummary)).digest("hex").slice(0, 16);

  // Cost-optimized 2 balanced structured AI calls (11 + 9 questions)
  const [batch1Result, batch2Result] = await Promise.all([
    generateBatchWithMetrics(1, batch1Categories, piqSummary, { userId, hashSuffix }),
    generateBatchWithMetrics(2, batch2Categories, piqSummary, { userId, hashSuffix }),
  ]);

  const combinedRaw = [
    ...(batch1Result.data?.questions || []),
    ...(batch2Result.data?.questions || []),
  ];

  const questions = assembleExactlyTwentyQuestions(combinedRaw, flatPiq);
  if (questions.length !== 20) {
    const err = new Error("Unable to assemble exactly 20 preparation questions.");
    err.statusCode = 502;
    err.code = "ANSWER_STUDIO_GENERATION_FAILED";
    throw err;
  }

  const providers = new Set([batch1Result.provider, batch2Result.provider].filter(Boolean));
  const generationProvider = providers.size === 1 ? [...providers][0] : [...providers].join("+") || null;

  return {
    questions,
    generationProvider,
  };
}

module.exports = {
  CATEGORIES,
  CATEGORY_MAP,
  getCategorySupportLevel,
  sanitizePiqSummaryForPrompt,
  enforceHonestClassification,
  assembleExactlyTwentyQuestions,
  generateTwentyQuestions,
};
