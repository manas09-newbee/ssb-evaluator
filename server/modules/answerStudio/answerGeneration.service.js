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
        "Sir/Ma'am, I am [Add your name] and I have spent most of my life in [Add your city/district], a place known for [Add one genuine factual detail, such as its main industry, geography, or culture]. I completed my schooling from [Add your school/board] and am currently [Add your actual study, work, or preparation status]. On a typical weekday, my day begins around [Add wake-up time] with [Add your morning habit or fitness routine]. I dedicate the core hours between [Add time block] to [Add classes, work, or focused study], take a short break in the evening for [Add genuine hobby or physical activity], and spend some time before sleep reviewing the next day's priorities. One practical area I have been consciously improving is [Add one honest habit, such as starting earlier on less-preferred tasks or cutting phone distractions], and keeping a simple daily plan has helped me stay steadier.",
      modelAnswerRationale: "A crisp, chronological introduction grounded in real habits lets the Interviewing Officer follow up smoothly and signals organized everyday living.",
      missingDetails: ["Your hometown name and one factual detail about it", "Your current study/work status", "Your actual weekday schedule and one habit you are improving"],
      personalizationTips: ["Aim to speak this naturally in about 60–75 seconds.", "Mention only facts about your city and routine that you can comfortably expand on if cross-questioned."],
      reflectionQuestions: ["What are two practical habits from your routine that you rarely skip?", "What civic or local issue in your hometown genuinely bothers you, and why?"],
      suggestedFollowUps: ["What two civic issues in your hometown need improvement?", "How do you spend your weekends differently from your weekdays?"],
    },
    {
      question: "What are your honest strengths and two areas you are actively working to improve?",
      whyGenerated: "SSB officers evaluate self-awareness, humility, and honesty about personal limitations.",
      modelAnswer:
        "When I look honestly at how I handle day-to-day commitments, one strength I rely on is [Add one specific, grounded strength, e.g. staying organized when several deadlines overlap]. I noticed this clearly during [Add a real academic, home, or workplace period], when [Add what happened and the specific step you took to keep things on track]. On the other hand, there are two areas I am actively working on. First, I sometimes [Add an honest weakness, e.g. take too long comparing options before making a routine decision]. To counter that, I now [Add a concrete corrective habit you actually practice]. Second, [Add a second realistic area, e.g. speaking up quickly in unfamiliar groups or keeping consistency during busy weeks], which I am addressing by [Add practical step]. I know these are ongoing habits rather than finished traits, and noticing them early has made me much steadier.",
      modelAnswerRationale: "Anchoring each strength to a real incident and each weakness to an active habit shows genuine self-reflection instead of rehearsed buzzwords.",
      missingDetails: ["One specific strength with a real incident backing it", "Two genuine weaknesses you actually recognize", "Practical steps you are currently taking to improve them"],
      personalizationTips: ["Skip cliché answers like 'I am a perfectionist' or 'I work too hard'.", "Choose weaknesses that are real yet clearly addressable through daily effort."],
      reflectionQuestions: ["Which situation recently tested your patience or adaptability?", "What honest feedback do close friends or mentors give you most often?"],
      suggestedFollowUps: ["Give me an example where that weakness actually caused a delay or mistake.", "How do you check whether you are genuinely improving on it?"],
    },
    {
      question: "Describe a recent personal setback and explain how you responded to it.",
      whyGenerated: "Evaluates emotional balance, personal accountability, and ability to learn from failure.",
      modelAnswer:
        "A setback that genuinely stayed with me happened during [Add timeframe, e.g. my third semester / last year's exam or selection attempt], when [Describe the real academic, sports, work, or personal disappointment plainly]. At first, I was frustrated because [Add an honest brief reaction without blaming anyone else]. After a couple of days, I sat down and looked closely at what was actually within my control. I realized two specific gaps: [Add concrete cause 1, e.g. inconsistent revision or ignoring basics] and [Add concrete cause 2, e.g. not seeking feedback early enough]. Instead of waiting for motivation to return, I changed my routine by [Add 2–3 exact corrective actions you took]. The outcome was [Add what actually happened—improvement, partial recovery, or ongoing effort]. More than the result itself, that experience taught me to separate disappointment from excuses and rebuild from fundamentals.",
      modelAnswerRationale: "Owning mistakes plainly and spending most of the answer on concrete recovery steps demonstrates emotional maturity and resilience.",
      missingDetails: ["A real setback from your own life", "Two concrete causes you were responsible for", "Specific changes you made and the honest outcome"],
      personalizationTips: ["Take ownership of your role rather than blaming teachers, teammates, or luck.", "It is completely fine if the recovery is still in progress—honesty carries more weight than a dramatic comeback."],
      reflectionQuestions: ["What decision would you handle differently if you faced that phase again?", "Who helped you keep perspective while you worked through it?"],
      suggestedFollowUps: ["What habit changed permanently after that experience?", "How do you keep your head clear right after a plan falls apart?"],
    },
  ],
  family_relationships: [
    {
      question: "Tell me about your family members, what they do, and how you contribute at home.",
      whyGenerated: "Family background forms a core rapid-fire segment in SSB personal interviews.",
      modelAnswer:
        "There are [Add exact number] members in my family: my father, [Add his actual occupation and a short factual detail], my mother, [Add her actual occupation or homemaking role], and [Add siblings' actual status, or note if you are an only child]. At home, I make sure I am not just a guest focusing on my own studies or work. I regularly handle [Add 2–3 real household responsibilities, e.g. grocery errands, utility bills, helping a younger sibling with studies, or managing maintenance tasks]. Growing up around [Add a real family dynamic or value you observed—without idealizing] taught me to stay practical about money, time, and mutual respect. Even when I am busy, checking in on my share of work at home keeps me grounded and mindful of the effort my parents put in every day.",
      modelAnswerRationale: "Knowing practical facts about your family's day-to-day life and naming concrete chores proves genuine involvement rather than surface-level answers.",
      missingDetails: ["Exact occupations and status of parents and siblings", "Real household tasks you consistently handle", "One genuine habit or value shaped by your family"],
      personalizationTips: ["Know basic factual details about your parents' work, daily schedule, and approximate income.", "Name practical chores you actually do rather than vague phrases like 'I support my parents emotionally'."],
      reflectionQuestions: ["Which specific household task would get delayed if you stopped doing it for a week?", "How are big financial or practical decisions usually discussed at home?"],
      suggestedFollowUps: ["Who manages family finances and monthly budgeting at your home?", "What is one difficult phase your parents handled that influenced how you view responsibility?"],
    },
    {
      question: "Whom do you approach first in your family during a difficult decision, and why?",
      whyGenerated: "Explores emotional openness, trust, and independent judgment within the family.",
      modelAnswer:
        "When I am facing a difficult decision, I usually speak first with [Add the actual family member you trust most] because [Add a genuine quality, e.g. they stay calm under pressure and ask practical questions instead of reacting emotionally]. Before I bring it to them, though, I try to think through the options on my own—what I am trying to achieve, what the risks are, and what I can realistically handle. For example, when I had to decide about [Add a brief real situation, such as choosing a stream, moving cities, or handling a career setback], I shared my rough plan with them. They pointed out [Add the useful perspective or concern they raised], which helped me adjust my approach and commit to [Add the decision and outcome]. I value their guidance deeply, while still remembering that the final accountability for the choice stays with me.",
      modelAnswerRationale: "Seeking grounded perspective from family while still doing your own thinking reflects healthy balance between respect and independence.",
      missingDetails: ["The actual family member you confide in", "A real decision example and the advice you received"],
      personalizationTips: ["Keep the tone respectful and realistic rather than overly sentimental.", "Avoid saying 'I ask nobody' or 'I do whatever they say'—show thoughtful dialogue."],
      reflectionQuestions: ["When did you last take a decision where you had to convince your family first?", "What different strengths do you admire in each parent?"],
      suggestedFollowUps: ["Have you ever proceeded with a decision against their initial advice?", "Who in your family usually comes to you when they need practical help?"],
    },
    {
      question: "Tell me about a time you disagreed with a family member and how you resolved it.",
      whyGenerated: "Tests composure, empathy, and conflict-resolution ability in close relationships.",
      modelAnswer:
        "A real disagreement at home came up when [Add a genuine, everyday topic—such as a career option, spending decision, study timeline, or household arrangement]. At the start, both sides had strong reasons: I felt [Add your honest reasoning plainly], while my [Add family member] was worried about [Add their concern fairly, without making them sound unreasonable]. Instead of continuing the argument right when voices could rise, we paused and revisited it with clearer facts. I laid out [Add what concrete plan, timeline, or comparison you shared] and also listened to what adjustment would give them confidence. We settled on [Add the actual resolution or middle ground]. Looking back, that conversation reminded me that disagreements at home usually come from different priorities rather than bad intentions, and staying patient makes it much easier to reach a workable answer.",
      modelAnswerRationale: "Fairly representing the other person's viewpoint and reaching a calm middle ground shows emotional poise and mature communication.",
      missingDetails: ["A genuine disagreement topic at home", "Your family member's real concern", "How the conversation actually ended"],
      personalizationTips: ["Never portray family members harshly or make yourself look purely right.", "Stick to an everyday, believable incident you remember clearly."],
      reflectionQuestions: ["What did you understand about their perspective only after the disagreement settled?", "How do you usually handle yourself when a conversation gets heated?"],
      suggestedFollowUps: ["Would you approach that same disagreement differently today?", "How do you balance your parents' expectations with your own long-term goals?"],
    },
  ],
  education_academics: [
    {
      question: "Walk me through your academic journey from Class 10 onwards and explain any variations in your marks.",
      whyGenerated: "SSB officers check consistency, self-awareness, and honest accountability for academic trends.",
      modelAnswer:
        "I completed Class 10 from [Add school/board and year] with [Add exact percentage], followed by Class 12 in [Add stream/board and year] with [Add exact percentage], and then [Add graduation/diploma degree, institution, year, and CGPA or percentage]. Looking at the trend honestly, [Explain any dip or rise—e.g. a dip in Class 12 during the jump in syllabus or a steady rise once I fixed my study habits]. The main reason for that variation was [Add candid personal cause without blaming teachers or papers]. To get back on track, I adjusted by [Add concrete study change such as weekly revision, focusing on core concepts, or limiting distractions]. Overall, my academic record reflects both phases where I worked consistently and phases where I had to learn better self-discipline—and I now keep much closer track of fundamentals.",
      modelAnswerRationale: "Accurate numbers paired with candid, excuse-free explanations keep your story consistent during rapid-fire questioning.",
      missingDetails: ["Exact Class 10, Class 12, and graduation marks, boards, and passing years", "Honest reason behind any dip or jump in scores"],
      personalizationTips: ["Double-check every percentage, year, and board name against your PIQ form.", "If your marks stayed steady, explain how you balanced academics with your other commitments."],
      reflectionQuestions: ["Which academic phase are you genuinely most satisfied with, and why?", "Was there a semester or subject where you had to rebuild your confidence from scratch?"],
      suggestedFollowUps: ["Which subjects did you enjoy the most and the least during graduation?", "Why did you choose your particular stream or degree after Class 12?"],
    },
    {
      question: "Which subject have you liked the most and which the least, and how did you handle the difficult one?",
      whyGenerated: "Tests intellectual curiosity and persistence when dealing with less-preferred work.",
      modelAnswer:
        "The subject I enjoyed most was [Add real subject] because [Add practical reason—how it connects to real problems or why it clicked for you]. For example, [Add one concept, assignment, or practical lab you genuinely remember]. On the other hand, my toughest subject was [Add real subject], mostly because [Add specific hurdle, e.g. heavy theory retention, fast pace, or weak basics from earlier]. Rather than leaving it for the last week, I changed how I approached it: I [Add 2 concrete steps—breaking chapters into smaller targets, practicing past questions, or clarifying doubts with a friend or faculty member]. As a result, I [Add honest outcome, such as clearing it comfortably or improving my internal scores]. That taught me that disliking a subject doesn't excuse neglecting it—a practical system usually beats waiting for interest to appear.",
      modelAnswerRationale: "Staying steady and systematic on work you do not naturally enjoy is directly relevant to everyday officer responsibilities.",
      missingDetails: ["Your actual favorite and least-favorite subjects", "One concept/project you enjoyed and the study tactic used on the tough subject"],
      personalizationTips: ["Brush up on core basics of your favorite subject—Interviewing Officers routinely ask simple applied questions from it.", "Keep the explanation of your weaker subject honest and matter-of-fact."],
      reflectionQuestions: ["Can you explain one basic concept from your favorite subject in plain everyday words?", "Who was one teacher whose method actually changed how you studied?"],
      suggestedFollowUps: ["Give me one practical real-world use of your favorite subject.", "How did you prepare differently for practical exams versus theory exams?"],
    },
    {
      question: "How have you spent your time since finishing your last qualification (or alongside current studies)?",
      whyGenerated: "Examines initiative, time utilization, and accountability during transition or preparation phases.",
      modelAnswer:
        "Since [Add graduation date or current semester], my primary focus has been [Add real commitment—exam preparation, job, internship, higher studies, or helping at home]. Because unstructured time can easily slip away, I keep a predictable framework: [Add how you divide your hours across main work, reading/current affairs, and physical fitness]. Alongside that primary focus, I have been working on [Add one real practical skill, project, or steady habit] so that I keep growing beyond a single exam outcome. The tangible progress I can point to so far is [Add honest milestone—completed syllabus, project, work responsibility, or fitness benchmark]. Even on days when results feel slow, staying accountable to a clear routine keeps me purposeful and ready for what comes next.",
      modelAnswerRationale: "Productive, honest use of unstructured time shows self-direction and guards against looking aimless during gap or transition periods.",
      missingDetails: ["Exact timeline since your last qualification", "Your actual daily focus and one tangible milestone achieved"],
      personalizationTips: ["If you have a gap period, address it plainly and factually—never feel defensive.", "Back claims of productivity with measurable habits or milestones."],
      reflectionQuestions: ["What specific skill or habit have you built over the past six months?", "What is your practical timeline if you are not selected in this attempt?"],
      suggestedFollowUps: ["Why did you choose this path instead of taking up a different job or course?", "What does your realistic Plan B look like over the next two years?"],
    },
  ],
  hobbies_interests: [
    {
      question: "What are your hobbies, how often do you practice them, and what practical depth have you built?",
      whyGenerated: "SSB officers frequently probe hobbies to distinguish genuine interests from casual fillers.",
      modelAnswer:
        "The hobby I genuinely spend time on is [Add your real hobby]. It started when [Add briefly how you got into it], and now I practice it roughly [Add honest frequency, e.g. 3–4 evenings a week or on weekends]. What keeps me interested is [Add a concrete aspect—technique, discipline, creativity, or curiosity], not just passing time. Over the last year or so, I have learned [Add 1–2 genuine factual or technical details about it, such as a method, rule, tool, or recent piece you finished]. Honestly, I am still improving on [Add one aspect you want to get better at], which is part of why I stick with it. Having something outside exams and work also helps me reset my focus and stay curious in a practical way.",
      modelAnswerRationale: "Demonstrating real frequency, basic technical knowledge, and honest limits proves your hobby is authentic rather than padded onto the form.",
      missingDetails: ["Your actual active hobby", "Realistic frequency and 1–2 specific facts or skills learned from it"],
      personalizationTips: ["Only claim hobbies you currently pursue and can answer basic factual questions about.", "Know common terminology, benchmarks, tools, or notable figures connected to your hobby."],
      reflectionQuestions: ["When was the exact last time you practiced this hobby?", "What concrete technique or piece of knowledge in it took you the longest to learn?"],
      suggestedFollowUps: ["Ask yourself: who is a respected practitioner or milestone in this field?", "Roughly how much time and budget do you put into it each month?"],
    },
    {
      question: "Which sports or physical fitness activities do you pursue regularly, and what has training taught you?",
      whyGenerated: "Checks physical stamina, consistency, sportsmanship, and teamwork habits.",
      modelAnswer:
        "To stay fit, I regularly [Add actual sport or fitness routine—e.g. play badminton, run, cycle, or do bodyweight workouts], usually about [Add honest number of days per week and session length]. Right now, my realistic level is [Add an honest current benchmark, e.g. 5 km run pace, match level, or workout consistency], and I am working gradually to improve [Add one clear physical target]. Beyond physical stamina, regular training taught me something simple during [Add a real match, rough training week, or comeback after a break]: staying consistent when you don't feel sharp matters far more than one intense session. On tough days, showing up and finishing the planned work has carried over directly into how I handle study or work pressure as well.",
      modelAnswerRationale: "Balanced honesty about current fitness plus a steady habit speaks louder than exaggerated athletic claims.",
      missingDetails: ["Your actual sport or fitness routine", "Honest frequency, current benchmark, and one real moment from training/play"],
      personalizationTips: ["Revise standard rules, field/court dimensions, and basic tournaments of any sport listed on your PIQ.", "Be completely truthful about injuries, breaks, or current fitness level."],
      reflectionQuestions: ["What happens to your fitness routine during heavy exam or work weeks?", "What did a close loss or difficult training day teach you about staying composed?"],
      suggestedFollowUps: ["Explain two key rules or tactical positions in your sport.", "How do you recover or stay motivated after missing a week of training?"],
    },
    {
      question: "Tell me about an extra-curricular activity or skill you pursued outside compulsory academics.",
      whyGenerated: "Explores self-starting initiative, breadth of interest, and practical teamwork.",
      modelAnswer:
        "Outside compulsory academics, I chose to get involved in [Add real activity—such as a college club, community volunteering, event organizing, coding project, debate, or music]. What drew me to it was [Add simple honest reason]. My specific contribution was [Add clearly what YOU personally handled—tasks, coordination, preparation, or troubleshooting] rather than speaking only in general terms. One real challenge we ran into was [Add practical obstacle, e.g. low turnout, tight deadline, or coordination slip], and I helped resolve it by [Add concrete step you took]. Even though it wasn't graded, staying reliable for the group taught me how to balance commitments alongside studies and follow through on promises when nobody is forcing me to.",
      modelAnswerRationale: "Distinguishing your exact personal role inside voluntary work highlights practical ownership and genuine initiative.",
      missingDetails: ["Your actual extra-curricular activity", "Your specific personal role and one obstacle you helped handle"],
      personalizationTips: ["Use 'I' strictly for your own tasks and 'we' for the team outcome.", "Stay modest and specific—small genuine contributions beat inflated titles."],
      reflectionQuestions: ["What practical habit from that activity still shows up in your routine today?", "If you had to do it again, what one step would you change early on?"],
      suggestedFollowUps: ["How did you prevent this activity from pulling down your academics?", "Did anyone disagree with how you handled your part of the task?"],
    },
  ],
  achievements_responsibilities: [
    {
      question: "What positions of responsibility have you held, and what concrete challenge did you handle in one of them?",
      whyGenerated: "Directly explores organizing ability, ownership, and practical leadership.",
      modelAnswer:
        "I held the responsibility of [Add actual formal title—or an honest informal role at home, college, or work]. While handling it during [Add specific period or event], one practical problem came up: [Add the real issue, e.g. mismatched schedules, uneven participation, shortage of resources, or delays]. Rather than doing everything myself or pointing fingers, I first [Add step 1—clarifying the priority or checking facts with everyone involved]. Then I [Add step 2—splitting tasks fairly, setting simple check-ins, or solving the bottleneck], while staying available for the harder parts myself. We managed to [Add honest outcome, including anything that stayed imperfect]. Looking back, I learned that handling responsibility is less about giving directions and more about removing friction early so people know what is expected.",
      modelAnswerRationale: "Leadership in an SSB interview is best demonstrated through calm, practical problem-solving rather than big titles or speeches.",
      missingDetails: ["Your actual formal or informal responsibility", "One concrete challenge, the steps you took, and the real outcome"],
      personalizationTips: ["If you held no formal title, talk candidly about an informal duty at home, in a project team, or in your neighborhood.", "Include one small mistake or adjustment you made—it makes the story much more believable."],
      reflectionQuestions: ["How were you given or chosen for that role?", "What did you learn about handling a teammate who wasn't pulling their weight?"],
      suggestedFollowUps: ["How did you deal with someone who disagreed with your plan?", "What resources, timing, or coordination limits did you have to work within?"],
    },
    {
      question: "What do you consider your most meaningful achievement so far, and why?",
      whyGenerated: "Highlights what the candidate values and the sustained effort behind their milestones.",
      modelAnswer:
        "The achievement that means the most to me personally is [Add a genuine achievement—academic, sporting, workplace, financial, or personal milestone]. It may not be the flashiest thing on paper, but it mattered to me because [Add why it felt hard or meaningful in your context]. Early on, I struggled with [Add real hurdle or early setback]. What eventually moved things forward was [Add consistent effort, habit change, or support you accepted and used well]. When it finally came together, the result was [Add actual factual outcome]. More than the recognition itself, it gave me quiet confidence that steady, unglamorous work over months can close gaps that look intimidating at the start—and I carry that same approach into bigger goals now.",
      modelAnswerRationale: "Focusing on sustained effort and personal meaning rather than bragging shows grounded confidence and realistic self-worth.",
      missingDetails: ["One genuine achievement you personally earned", "The real hurdle you faced and the sustained effort behind it"],
      personalizationTips: ["Choose an achievement you can walk through step-by-step without hesitation.", "Acknowledge anyone who helped or guided you along the way."],
      reflectionQuestions: ["What exact moment made you realize your approach was starting to work?", "Which goal are you putting that same quiet effort into right now?"],
      suggestedFollowUps: ["Would you have achieved it without support from peers or family?", "How did achieving that change your daily standards afterward?"],
    },
    {
      question: "Describe a situation where a group task was falling behind schedule and you stepped in.",
      whyGenerated: "Tests practical initiative, cooperation, and calm execution under time pressure.",
      modelAnswer:
        "During [Add real group project, college event, workplace task, or family effort], we fell behind our original timeline because [Add honest bottleneck—unclear task split, missing information, or competing deadlines]. Everyone was getting tense, which was slowing progress even further. I suggested pausing briefly to list only what had to finish first and what could wait. After checking what each person could realistically handle, I took up [Add your concrete share] and helped set simple progress checkpoints so nobody had to guess where things stood. When a small snag came up on [Add detail if applicable, or describe how you kept momentum], I stayed calm and focused on solving the task rather than assigning blame. We delivered [Add real outcome—completed on time, slightly trimmed, or learned what went wrong]. It reinforced how steady coordination helps a group regain control fast.",
      modelAnswerRationale: "Calm prioritization, fair task division, and zero blame directly reflect dependable teamwork under pressure.",
      missingDetails: ["A real group situation that slipped behind schedule", "The exact steps you personally took and how the group responded"],
      personalizationTips: ["Avoid sounding like the lone hero who rescued an incompetent team—stay respectful of teammates.", "Stick to measurable tasks and realistic outcomes."],
      reflectionQuestions: ["How did your teammates initially react when you suggested resetting the plan?", "What single change at the start would have prevented the delay altogether?"],
      suggestedFollowUps: ["Did anyone push back on the revised plan?", "How do you decide who gets which task when time is short?"],
    },
  ],
  friends_social: [
    {
      question: "Describe your closest friends—what qualities do you appreciate in them, and what do they appreciate in you?",
      whyGenerated: "Reveals peer adaptability, social values, and how the candidate functions in everyday groups.",
      modelAnswer:
        "My closest circle consists of a few friends from [Add general context, e.g. school, college, hostel, or neighborhood—no unnecessary full names]. What I genuinely appreciate in them is [Add 2 real qualities, e.g. being straightforward with feedback, keeping a sense of humor under stress, or showing up reliably when needed]. They aren't all similar to me—one is [Add brief honest contrast if applicable]—which keeps our conversations balanced. On the other hand, they usually turn to me when [Add your honest role in the group, e.g. organizing plans, listening calmly before reacting, or helping break down a practical task]. At the same time, they tease me honestly about [Add one mild real quirk or flaw], which keeps things grounded and reminds me not to take myself too seriously.",
      modelAnswerRationale: "Balanced, un-idealized descriptions of friendships reveal genuine social awareness and self-deprecation without fake perfection.",
      missingDetails: ["The real context of your closest friend circle", "What you genuinely value in them and your actual role in the group"],
      personalizationTips: ["Keep descriptions realistic—avoid calling friends 'perfect' or listing generic adjectives.", "Be prepared to mention one habit you dislike in a friend and how you handle it."],
      reflectionQuestions: ["What kind of behavior in a peer makes it difficult for you to collaborate with them?", "How quickly do you settle in when placed in an unfamiliar group?"],
      suggestedFollowUps: ["Tell me about a time you supported a friend through a difficult phase.", "How do you handle it when a close friend's habits start clashing with your own goals?"],
    },
    {
      question: "How do you handle disagreements inside a peer group or when working with someone whose style differs from yours?",
      whyGenerated: "Assesses cooperation, empathy, and composure in team environments.",
      modelAnswer:
        "When my way of doing something clashes with a teammate's, my first check is whether we actually disagree on the goal or just on the method. Usually it's the method. For instance, during [Add a real college, sports, or work example], I preferred [Add your approach plainly] while my teammate favored [Add their approach fairly]. Rather than turning it into a personal contest, we laid out both approaches against [Add practical factor—time left, effort needed, or end quality]. We ended up [Add honest resolution—blending both, testing one first, or agreeing to their point]. Even after stepping back on a point, I make sure I still contribute fully to the agreed plan. Working with different personalities has taught me that staying clear on the outcome matters more than winning the argument.",
      modelAnswerRationale: "Separating ego from the shared goal and committing to the final decision shows practical maturity in group settings.",
      missingDetails: ["A real disagreement with a peer or teammate", "What practical standard helped you reach a decision"],
      personalizationTips: ["Show firmness on shared standards and flexibility on personal preference.", "Use a modest everyday example rather than a dramatic story."],
      reflectionQuestions: ["When do you feel it is necessary to stand firm rather than compromise?", "How do you keep communication comfortable the day after a disagreement?"],
      suggestedFollowUps: ["Have you ever had to say no directly to a close friend?", "What kind of people do you find most challenging to work alongside?"],
    },
  ],
  defence_motivation: [
    {
      question: "Why do you want to join the Indian Armed Forces specifically, and which branch or arm interests you most?",
      whyGenerated: "Core motivation question for every SSB entry to check informed commitment versus surface attraction.",
      modelAnswer:
        "My interest in joining the Indian Armed Forces developed gradually from [Add your honest personal reason—e.g. exposure through family/NCC, respect for purposeful work, wanting responsibility beyond a desk routine, or a specific turning point]. What draws me specifically to [Add your target service, entry, and preferred arm/branch] is [Add 1–2 factual reasons linking its actual role with your background, education, or strengths]. I also try to look at the choice realistically rather than romantically: it brings frequent transfers, tough postings, strict accountability, and long stretches away from home. Knowing those demands upfront, I still find the combination of meaningful service, constant learning, and leading real teams under responsibility far more compelling than a purely commercial career. That is why I am preparing seriously for [Add entry name] rather than treating it as a casual option.",
      modelAnswerRationale: "Realistic awareness of military demands paired with personal, non-slogan motivation signals mature and informed commitment.",
      missingDetails: ["Your honest personal starting point for considering Defence", "Your preferred service/arm/corps and factual reasons linking it to your background"],
      personalizationTips: ["Revise the core role, rank structure, training academy, and recent updates of your chosen service and arm.", "Skip memorized patriotic slogans; speak plainly and sincerely about why this life suits you."],
      reflectionQuestions: ["Which realistic hardship of Armed Forces life have you thought about most honestly?", "How does your educational or personal background connect to your preferred branch?"],
      suggestedFollowUps: ["Name two key operational roles or equipment of your preferred branch.", "How is leadership in the Armed Forces different from leadership in a corporate team?"],
    },
    {
      question: "How have you prepared for this entry, and what did you learn from any previous attempts (if applicable)?",
      whyGenerated: "Examines persistence, self-reflection, and disciplined preparation habits.",
      modelAnswer:
        "To prepare seriously for [Add your target entry], I divided my preparation into three steady parts: building clarity on my own life and PIQ basics, staying updated on current national and defence developments, and keeping up a regular physical routine of [Add your actual workout or sport]. I also practiced expressing my thoughts clearly without memorizing scripted replies. [If you have attended an SSB before: From my earlier attempt at ____, I noticed specific areas to sharpen such as ____, and I adjusted my routine by ____ rather than blaming external factors. If this is your first attempt, remove this bracketed part and mention how you planned your first serious preparation.] My aim going into the board is simply to present myself honestly, stay attentive to the process, and learn from whatever feedback the experience brings.",
      modelAnswerRationale: "Consistent, grounded preparation and blame-free reflection on past attempts indicate trainability and steadiness.",
      missingDetails: ["Specific preparation habits you actually followed", "Previous SSB lessons honestly stated (if repeater)"],
      personalizationTips: ["Never blame previous assessors or board conditions if you are a repeater.", "Keep brief notes on recent national, neighbourhood, and defence current affairs."],
      reflectionQuestions: ["What single gap in your preparation did you fix most deliberately this time?", "Which recent national or defence news story made you think carefully?"],
      suggestedFollowUps: ["Tell me about two recent geopolitical developments affecting India's security.", "What did you change in your daily routine over the last three months?"],
    },
    {
      question: "What are your medium-term career goals if selected—and what is your practical alternative plan if not?",
      whyGenerated: "Tests pragmatic planning, grounded ambition, and emotional steadiness.",
      modelAnswer:
        "If recommended, my first goal is straightforward: complete academy training earnestly, build strong fundamentals in [Add preferred service/arm or technical role], and earn the trust of the people I work with through competence and consistency rather than rushing ahead. Over the next few years, I want to become an officer who stays calm under pressure and understands his responsibilities thoroughly from the ground up. At the same time, I stay realistic about selection being competitive. If I do not make it in this entry, my practical alternative plan is [Add a concrete, actionable Plan B linked to your actual degree, job skills, or exams], and I am keeping that path viable by [Add real step you take or plan]. Having a clear Plan B doesn't weaken my commitment—it keeps me steady, responsible, and independent.",
      modelAnswerRationale: "Balancing earnest military ambition with a concrete civilian fallback proves realistic judgment and emotional maturity.",
      missingDetails: ["Your preferred arm/branch focus during early service", "A specific, actionable Plan B aligned with your education or work experience"],
      personalizationTips: ["Avoid saying 'I have no Plan B' or 'I will keep trying endlessly'.", "Name a realistic career path you already have the qualifications to pursue."],
      reflectionQuestions: ["What step have you taken so far to keep your fallback career realistic?", "How do you define meaningful progress five years from now, in either path?"],
      suggestedFollowUps: ["If your Plan B offers higher pay or comfort, why would you still prefer Defence?", "What habit of a newly commissioned officer matters most in the first two years?"],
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

const PLACEHOLDER_PROMPT_REGEX =
  /\[[^\]]*(?:\badd\b|\binsert\b|\bdescribe\b|\byour\b|\bmention\b|\bname\b|\bspecify\b|\bexplain\b|\bgive\b|\bexample\b|\breal\b|\bexact\b|\bif you\b|\b____)[^\]]*\]/i;

function hasPlaceholderPrompt(text) {
  return typeof text === "string" && PLACEHOLDER_PROMPT_REGEX.test(text);
}

const ANSWER_STUDIO_SYSTEM_PROMPT =
  "You are a veteran Indian Armed Forces SSB Interviewing Officer and personal interview coach creating PIQ Answer Studio preparation guides. Write realistic, detailed, conversational first-person model answers that genuinely help candidates speak maturely in an actual SSB interview. Return ONLY a single valid RFC 8259 JSON object matching the requested schema. Escape all double quotes inside strings, omit trailing commas, and never invent missing candidate facts, achievements, incidents, certificates, or activities.";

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

  return `Generate EXACTLY ${totalInBatch} realistic, non-repetitive SSB personal interview questions with genuinely useful, detailed preparation model answers for batch ${batchNumber}.

Category counts:
${categorySpec}

Supplied PIQ (ONLY these explicit facts exist; missing fields are unavailable):
${JSON.stringify(piqSummary)}

A. MODEL ANSWER DEPTH (120-200 words target):
- Target roughly 120-200 words per modelAnswer calibrated by question complexity.
- Simple factual/routine questions may be ~95-135 words so they stay crisp and natural.
- Questions on failures/setbacks, leadership, responsibilities, disagreements, motivation, or personal turning points MUST receive fuller ~150-200 word treatment with substance and reflection.
- Never pad with repetitive or filler sentences.

B. PERSONALIZATION & CROSS-SECTION SYNTHESIS:
- Use supplied PIQ details as the primary source and connect relevant sections naturally (e.g., education + present occupation + hobbies + sports + positionsOfResponsibility + residence + family context + entry/attempts).
- Explain what the candidate actually did or plans, what happened, what they learned, and how it shaped their approach.
- Make each answer sound like something a real, mature candidate would naturally say aloud to an Interviewing Officer.

C. AUTHENTICITY & ANTI-FABRICATION (STRICT):
- NEVER invent personal experiences, incidents, awards, certificates, scores, ranks, timings, hostel stays, NCC camps, volunteering, clubs, or responsibilities not explicitly present in the PIQ.
- NEVER assume an activity just because it is common among SSB aspirants.
- answerSource="piq_based": ONLY when explicit supplied PIQ facts fully support the answer with NO bracketed placeholders; list exact facts in piqDetailsUsed.
- answerSource="partially_personalized": When real PIQ facts apply but specific incidents/lessons/reflections are missing. Use the supplied PIQ facts AND insert clear bracketed prompts like [Add one specific incident where ...] so the candidate fills in truth instead of fiction.
- answerSource="illustrative": When relevant PIQ facts are missing. Leave piqDetailsUsed=[], NEVER pretend an illustrative example is the candidate's real life, use bracketed prompts clearly, and list specific details to fill in inside missingDetails.

D. NATURAL SPOKEN STRUCTURE (use organically, never force on every question):
Where appropriate, flow naturally through:
1. Direct response to the question
2. Relevant PIQ-grounded situation or personal example prompt
3. What the candidate did, adjusted, or learned
4. Balanced reflection connecting back to the question

E. SSB INTERVIEW QUALITY:
- Conversational, calm, confident, mature first-person voice.
- NO memorized textbook or coaching-academy clichés.
- NO excessive OLQ jargon (avoid stuffing terms like "effective intelligence", "social adaptability", "organizing ability", "dynamism" into spoken answers).
- NO generic unbacked claims like "I am hardworking, disciplined, and honest" or "I am a perfectionist".
- Include balanced self-reflection, honest limitations/weaknesses, and realistic lessons—avoid artificially perfect answers.

F. METADATA (concise so JSON completes cleanly):
- whyGenerated: 1 crisp sentence explaining what the IO evaluates.
- modelAnswerRationale: 1-2 concise sentences explaining why this structure and tone work in an SSB interview.
- piqDetailsUsed: exact supplied PIQ facts referenced ([] if illustrative).
- missingDetails: 2-3 specific personal details the candidate should add.
- personalizationTips: 2 practical, non-generic tips.
- reflectionQuestions: 2 short prompts to help the candidate recall genuine memories.
- suggestedFollowUps: 2 realistic IO follow-up questions.

Return ONLY valid JSON:
{"questions":[{"category":"category_key","question":"string","whyGenerated":"string","answerSource":"piq_based|partially_personalized|illustrative","modelAnswer":"string","modelAnswerRationale":"string","piqDetailsUsed":[],"missingDetails":[],"personalizationTips":[],"reflectionQuestions":[],"suggestedFollowUps":[]}]}`;
}

function buildBatchRepairPrompt(batchNumber, categoriesInBatch, piqSummary, errorReason) {
  const base = buildBatchPrompt(batchNumber, categoriesInBatch, piqSummary);
  return `${base}\n\nPREVIOUS OUTPUT ERROR: ${errorReason}\nRegenerate the complete valid JSON object for ALL requested categories. Keep modelAnswer rich and realistic (~110-165 words, never fabricating facts), while keeping each metadata array to 1-2 crisp items so the JSON finishes completely without truncation. No markdown fences or extra text.`;
}

function enforceHonestClassification(item, flatPiq) {
  const support = getCategorySupportLevel(item.category, flatPiq);
  const modelAnswer = String(item.modelAnswer || "").trim();
  const containsPlaceholders = hasPlaceholderPrompt(modelAnswer);

  let answerSource = item.answerSource;
  let piqDetailsUsed = Array.isArray(item.piqDetailsUsed)
    ? item.piqDetailsUsed.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 6)
    : [];
  let missingDetails = Array.isArray(item.missingDetails)
    ? item.missingDetails.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 6)
    : [];
  let reflectionQuestions = Array.isArray(item.reflectionQuestions)
    ? item.reflectionQuestions.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 3)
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
  } else if (answerSource === "piq_based" && containsPlaceholders) {
    // An answer containing bracketed prompts still needs candidate specifics and cannot be claimed fully PIQ-based
    answerSource = "partially_personalized";
    if (missingDetails.length === 0) {
      missingDetails = ["Fill in the bracketed prompts in the model answer using your real experiences."];
    }
  } else if (answerSource === "illustrative") {
    piqDetailsUsed = [];
    if (missingDetails.length === 0) {
      missingDetails = ["Add your own real experiences to replace the illustrative framing."];
    }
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
    modelAnswer,
    modelAnswerRationale: String(item.modelAnswerRationale || "").trim(),
    piqDetailsUsed,
    missingDetails,
    personalizationTips: Array.isArray(item.personalizationTips)
      ? item.personalizationTips.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 5)
      : [],
    reflectionQuestions,
    suggestedFollowUps: Array.isArray(item.suggestedFollowUps)
      ? item.suggestedFollowUps.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 4)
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
  const geminiTimeoutMs = parseBoundedTimeoutMs(process.env.ANSWER_STUDIO_GEMINI_TIMEOUT_MS, 45000);
  const groqTimeoutMs = parseBoundedTimeoutMs(process.env.ANSWER_STUDIO_GROQ_TIMEOUT_MS, 40000);
  const maxOutputTokens = parseBoundedTimeoutMs(
    process.env.ANSWER_STUDIO_MAX_OUTPUT_TOKENS,
    8192,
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
        temperature: 0.25,
        thinkingLevel: "minimal",
        systemInstruction: ANSWER_STUDIO_SYSTEM_PROMPT,
      }),
    prompt,
    timeoutMs: geminiTimeoutMs,
    groqTimeoutMs,
    groqOptions: {
      jsonMode: true,
      maxCompletionTokens: maxOutputTokens,
      temperature: 0.15,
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
  FALLBACK_TEMPLATES,
  hasPlaceholderPrompt,
  buildBatchPrompt,
  buildBatchRepairPrompt,
  getCategorySupportLevel,
  sanitizePiqSummaryForPrompt,
  enforceHonestClassification,
  assembleExactlyTwentyQuestions,
  generateTwentyQuestions,
};
