// Simulated assistant logic. Nothing here calls a real AI model: schedules come from
// simple ordering rules, and research and chat answers from generic pre-written text.
import { addDays, format, isWeekend, startOfDay } from "date-fns";

import type { Priority, ResearchResult, ScheduleBlock, ScheduleGroup, Task } from "./types";

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const DURATION_MIN: Record<Priority, number> = { high: 90, medium: 60, low: 30 };
const DAY_START = 9 * 60;
const DAY_END = 17 * 60 + 30;
const LUNCH_FROM = 12 * 60;
const MAX_TASKS_PER_DAY = 4;

export function parseDeadline(value: string): Date | null {
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function formatDeadline(value: string): string {
  const date = parseDeadline(value);
  return date ? format(date, "d MMM yyyy") : "No deadline";
}

/** High before medium before low; within a priority, the earliest deadline first. */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (byPriority !== 0) return byPriority;
    const da = parseDeadline(a.deadline)?.getTime() ?? Number.POSITIVE_INFINITY;
    const db = parseDeadline(b.deadline)?.getTime() ?? Number.POSITIVE_INFINITY;
    if (da !== db) return da - db;
    return a.createdAt - b.createdAt;
  });
}

function clock(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/** Gives each task a time slot from 09:00, keeping an hour free for lunch. */
function layoutDay(
  tasks: Task[],
  groupId: string,
): { scheduled: ScheduleBlock[]; overflow: Task[] } {
  let cursor = DAY_START;
  let lunchTaken = false;
  const scheduled: ScheduleBlock[] = [];
  const overflow: Task[] = [];
  for (const task of tasks) {
    if (!lunchTaken && cursor >= LUNCH_FROM) {
      cursor += 60;
      lunchTaken = true;
    }
    const end = cursor + DURATION_MIN[task.priority];
    if (end > DAY_END) {
      overflow.push(task);
      continue;
    }
    scheduled.push({
      id: `${groupId}:${task.id}`,
      time: `${clock(cursor)} – ${clock(end)}`,
      title: task.title,
      priority: task.priority,
    });
    cursor = end;
  }
  return { scheduled, overflow };
}

export function generateDailySchedule(tasks: Task[]): ScheduleGroup[] {
  const pending = sortTasks(tasks.filter((t) => !t.completed));
  const { scheduled, overflow } = layoutDay(pending, "daily");
  const groups: ScheduleGroup[] = [];
  for (const priority of ["high", "medium", "low"] as const) {
    const blocks = scheduled.filter((b) => b.priority === priority);
    if (blocks.length > 0) {
      groups.push({
        id: `daily-${priority}`,
        heading: `${PRIORITY_LABEL[priority]} priority`,
        blocks,
      });
    }
  }
  if (overflow.length > 0) {
    groups.push({
      id: "daily-overflow",
      heading: "Carry over to tomorrow",
      blocks: overflow.map((task) => ({
        id: `daily-overflow:${task.id}`,
        time: "Unscheduled",
        title: task.title,
        priority: task.priority,
      })),
    });
  }
  return groups;
}

function nextWorkingDays(from: Date, count: number): Date[] {
  const days: Date[] = [];
  let day = startOfDay(from);
  while (days.length < count) {
    if (!isWeekend(day)) days.push(day);
    day = addDays(day, 1);
  }
  return days;
}

export function generateWeeklySchedule(tasks: Task[], today: Date): ScheduleGroup[] {
  const days = nextWorkingDays(today, 5);
  const buckets: Task[][] = days.map(() => []);
  const hasRoom = (i: number) => (buckets[i]?.length ?? 0) < MAX_TASKS_PER_DAY;

  for (const task of sortTasks(tasks.filter((t) => !t.completed))) {
    const deadline = parseDeadline(task.deadline);
    let target = -1;
    if (deadline) {
      // The last working day in the plan that is on or before the deadline.
      days.forEach((day, i) => {
        if (day.getTime() <= deadline.getTime()) target = i;
      });
      if (target === -1) target = 0; // already overdue: do it first
    }
    let chosen = -1;
    if (target >= 0) {
      for (let i = target; i >= 0 && chosen === -1; i--) if (hasRoom(i)) chosen = i;
      for (let i = target + 1; i < days.length && chosen === -1; i++) if (hasRoom(i)) chosen = i;
      if (chosen === -1) chosen = target;
    } else {
      // No deadline: the lightest day, earliest first.
      chosen = 0;
      buckets.forEach((bucket, i) => {
        if (bucket.length < (buckets[chosen]?.length ?? 0)) chosen = i;
      });
    }
    buckets[chosen]?.push(task);
  }

  return days.map((day, i) => {
    const id = `week-${format(day, "yyyy-MM-dd")}`;
    const { scheduled, overflow } = layoutDay(sortTasks(buckets[i] ?? []), id);
    const extra = overflow.map((task) => ({
      id: `${id}:${task.id}`,
      time: "If time allows",
      title: task.title,
      priority: task.priority,
    }));
    return { id, heading: format(day, "EEEE d MMM"), blocks: [...scheduled, ...extra] };
  });
}

// ---------- Research assistant ----------

const STOP_WORDS = new Set(
  "the a an and or but of to in on for with at by from is are was were be been being it its this that these those as has have had will would can could should may might not no we you they he she i our your their than then so if into about over more most such also which who what when where how there here all any each other some them his her us do does did up out new one two".split(
    " ",
  ),
);

function topKeywords(text: string, limit: number): string[] {
  const counts = new Map<string, number>();
  for (const word of text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []) {
    if (!STOP_WORDS.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}

export function generateResearch(input: string): ResearchResult {
  const text = input.trim().replace(/\s+/g, " ");
  const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);
  const wordCount = text.split(" ").length;
  const isArticle = sentences.length >= 3 && wordCount >= 40;

  if (!isArticle) {
    const topic = text.replace(/[.!?]+$/, "");
    return {
      summary: `"${topic}" is a topic that affects how teams plan, communicate and deliver their work. In general terms, organisations that approach it deliberately — with clear goals, defined ownership and regular review — tend to see more consistent results than those that treat it as a one-off initiative. The points below give a general starting position rather than a detailed analysis.`,
      insights: [
        `• Clarity matters: teams benefit when "${topic}" is defined in plain language and linked to measurable outcomes.`,
        "• Adoption depends on people: training, communication and visible leadership support usually matter more than tools.",
        "• Small pilots reduce risk: testing on a limited scale shows practical obstacles before a wider rollout.",
        "• Evidence should guide decisions: track a few simple indicators and review them on a fixed schedule.",
      ].join("\n"),
      recommendations: [
        `1. Write a one-page brief on "${topic}" covering the goal, scope and who is responsible.`,
        "2. Collect two or three reliable sources and compare their conclusions before acting.",
        "3. Discuss the findings with the people affected and note their concerns.",
        "4. Agree a small first step, a review date and how success will be measured.",
      ].join("\n"),
    };
  }

  const keywords = topKeywords(text, 5);
  const scored = sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    const score = keywords.reduce((sum, k) => sum + (lower.includes(k) ? 1 : 0), 0);
    return { sentence, index, score };
  });
  const ranked = [...scored].sort((a, b) => b.score - a.score || a.index - b.index);
  const summaryParts = ranked
    .slice(0, 3)
    .sort((a, b) => a.index - b.index)
    .map((s) => s.sentence);
  const insightParts = ranked.slice(3, 6).sort((a, b) => a.index - b.index);
  const themes = keywords.slice(0, 3).join(", ");

  return {
    summary: summaryParts.join(" "),
    insights: [
      `• Main themes in the text: ${keywords.join(", ")}.`,
      ...insightParts.map((s) => `• ${s.sentence}`),
      `• The text is about ${wordCount} words long across ${sentences.length} main sentences.`,
    ].join("\n"),
    recommendations: [
      `1. Check the central claims about ${themes || "the topic"} against a second, independent source.`,
      "2. Note which points apply directly to your team and which are background.",
      "3. Share a short summary with colleagues and ask what is missing or disputed.",
      "4. Turn the most relevant point into one concrete action with an owner and a date.",
    ].join("\n"),
  };
}

// ---------- Workplace chatbot ----------

interface CannedReply {
  match: RegExp;
  reply: string;
}

const REPLIES: CannedReply[] = [
  {
    match: /\b(hi|hello|hey|good (morning|afternoon|evening))\b/i,
    reply:
      "Hello! I can help with general workplace topics such as planning your day, drafting emails, preparing for meetings and working through problems with colleagues. What would you like to work on?",
  },
  {
    match: /e-?mail|write to|reply to|message to|follow[- ]?up/i,
    reply:
      'Here is a general structure for a professional email:\n\n1. Subject line: state the purpose in a few words.\n2. Opening: one sentence of context.\n3. Main point: what you need, or what you are sharing.\n4. Next step: a clear request and a date.\n5. Close: a short, polite sign-off.\n\nExample:\n"Hi [Name], following our discussion on [topic], I wanted to confirm [point]. Could you let me know by [date] whether this works for you? Thank you, [Your name]"\n\nKeep it under 150 words where you can, and read it once aloud before sending.',
  },
  {
    match: /meeting|agenda|minutes|stand-?up|workshop/i,
    reply:
      "For a productive meeting:\n\n• Before: share a short agenda with the goal, the topics and a time for each.\n• Invite only the people who need to decide or contribute.\n• During: start with the goal, keep a visible list of decisions and actions, and park side topics.\n• After: send a summary within a day listing each action, its owner and its due date.\n\nIf the goal can be met with a short written update, consider cancelling the meeting altogether.",
  },
  {
    match:
      /conflict|disagree|difficult|colleague|coworker|co-worker|manager|problem|issue|tension/i,
    reply:
      "A general approach to a workplace problem:\n\n1. Describe the issue in one neutral sentence, focusing on facts rather than people.\n2. List what you know, what you assume and what you still need to find out.\n3. Speak to the person involved privately and ask for their view first.\n4. Agree one or two practical changes and when you will check in again.\n5. If it continues, write down what happened and involve your manager or HR.\n\nStaying calm and specific usually moves things forward faster than debating who was right.",
  },
  {
    match: /productiv|focus|procrastinat|time management|prioriti|overwhelm|busy|workload|plan my/i,
    reply:
      "Some widely used productivity habits:\n\n• Choose your three most important tasks before you open your inbox.\n• Work in focused blocks of 45–90 minutes and take a short break between them.\n• Group small tasks such as email and admin into one or two fixed slots.\n• Do the hardest task when your energy is highest.\n• End the day by writing down tomorrow's first task.\n\nThe Task Planner in this app can turn your task list into a daily or weekly schedule ordered by priority.",
  },
  {
    match: /feedback|review|appraisal|performance/i,
    reply:
      "When giving feedback, a simple structure helps:\n\n• Situation: when and where it happened.\n• Behaviour: what you observed, without judgement.\n• Impact: the effect it had on the work or the team.\n• Next step: what you would like to see, agreed together.\n\nGive it soon after the event, in private, and balance it with what is going well.",
  },
  {
    match: /present|slides|pitch|public speaking/i,
    reply:
      "For a clear presentation:\n\n1. Decide the one message your audience should remember.\n2. Use three supporting points, each with one example or figure.\n3. Keep slides simple: one idea per slide and very little text.\n4. Rehearse aloud at least twice and time yourself.\n5. Finish with a clear request or next step.",
  },
  {
    match: /stress|burn-?out|tired|anxious|pressure|work-?life/i,
    reply:
      "Sustained pressure is common at work, and it helps to act early:\n\n• Write down everything on your plate and mark what is truly urgent.\n• Raise your workload with your manager and suggest what could move or wait.\n• Protect breaks, a proper lunch and a clear end to the working day.\n• Talk to someone you trust, or use your organisation's wellbeing support.\n\nIf stress is affecting your health, please speak to a qualified professional.",
  },
];

const FALLBACK_REPLIES = [
  "That is a useful question. As a general approach: define the outcome you want, list the options available, weigh each one for effort and impact, then choose a small first step you can take this week. If you tell me more about the situation, I can suggest a more specific structure.",
  "In general, it helps to break this down into three parts: what the goal is, what is currently in the way, and who needs to be involved. Write a short note on each, then agree a next step and a date with the people concerned.",
  "A practical way to handle this is to start small: clarify what success looks like, pick the one action with the biggest effect, and review the result after a week. I can also help with emails, meeting plans, productivity habits or workplace problems.",
];

export function generateChatReply(prompt: string): string {
  const hit = REPLIES.find((entry) => entry.match.test(prompt));
  if (hit) return hit.reply;
  const index = prompt.trim().length % FALLBACK_REPLIES.length;
  return FALLBACK_REPLIES[index] ?? FALLBACK_REPLIES[0] ?? "";
}

export const SUGGESTED_PROMPTS: { category: string; prompts: string[] }[] = [
  {
    category: "Productivity",
    prompts: ["How can I stay focused during a busy day?", "Help me prioritise a heavy workload"],
  },
  {
    category: "Emails",
    prompts: ["Draft a polite follow-up email", "How do I write a clear email to my manager?"],
  },
  {
    category: "Meetings",
    prompts: [
      "How do I run a shorter, better meeting?",
      "Give me an agenda for a project kick-off",
    ],
  },
  {
    category: "Problem-solving",
    prompts: [
      "How should I handle a disagreement with a colleague?",
      "How do I give constructive feedback?",
    ],
  },
];
