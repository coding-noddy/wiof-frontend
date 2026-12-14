/**
 * Planet Passport v1 backfill: when did an existing member earn each stamp?
 * (decision D3, docs/PLANET_PASSPORT_V1_PROPOSAL.md §3.7).
 *
 * Replays the member's accepted activity_log events in time order, building
 * the same state the evaluator reads, and records the moment each stamp was
 * first earned. That moment is a real, server-stamped event time.
 *
 * Where history can't prove a date, the stamp is dateKnown: false and the
 * booklet shows "Earned before launch":
 * - the streak stamps (only the longest streak is stored, not when);
 * - Earthrise when the date the member chose their elements is unknown
 *   (no onboarding.welcomeDoneAt).
 *
 * Only stamps the member's current trusted state also earns are returned, so
 * the backfill can never award more than the live trigger would.
 *
 * Pure apart from getBlog (a blog's element for per-element reads).
 */
const { CATALOGUE } = require('./passport-catalogue');
const { ISSUING_STAMP, emptyLadder, evaluate, ladderAfter } = require('./passport');
const { elementOfBlog } = require('./user-metrics');

const toMillis = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : (t ? new Date(t).getTime() : NaN));
const ELEMENTS = new Set(['air', 'energy', 'water', 'earth', 'spirit']);
const STREAK_RULE = 'visit_streak';

function emptyState() {
  return {
    reads: new Set(), qualityReadsByElement: {}, videos: new Set(), conversations: new Set(), polls: new Set(), lastEqScore: null,
    totalActionsCompleted: 0, actions: new Set(), actionsByElement: {}, elementVisits: {}, ladder: emptyLadder()
  };
}

function metricsOf(s) {
  return {
    qualityReads: s.reads.size, qualityReadsByElement: s.qualityReadsByElement, videosCompleted: s.videos.size,
    conversationsWatched: s.conversations.size,
    pollsVoted: s.polls.size, lastEqScore: s.lastEqScore, totalActionsCompleted: s.totalActionsCompleted,
    uniqueActionsCompleted: s.actions.size, actionsByElement: s.actionsByElement, elementVisits: s.elementVisits, ladder: s.ladder
  };
}

async function applyEvent(s, data, getBlog, isConversationVideo) {
  switch (data.activityType) {
    case 'blog_read_complete': {
      const blog = await getBlog(data.contentId);
      const key = blog && blog.id ? blog.id : data.contentId;
      if (!s.reads.has(key)) {
        const element = elementOfBlog(blog);
        if (element) s.qualityReadsByElement[element] = (s.qualityReadsByElement[element] || 0) + 1;
        s.reads.add(key);
      }
      return true;
    }
    case 'video_watch_complete':
      s.videos.add(data.contentId);
      if (isConversationVideo && await isConversationVideo(data.contentId)) s.conversations.add(data.contentId);
      return true;
    case 'poll_vote': s.polls.add(data.contentId); return true;
    case 'eq_completion': s.lastEqScore = data.score !== undefined ? data.score : null; return true;
    case 'element_visit':
      if (!ELEMENTS.has(data.element)) return false;
      s.elementVisits[data.element] = 1;
      return true;
    case 'action_completed': {
      const elements = Array.isArray(data.elementIds) ? data.elementIds : [];
      s.totalActionsCompleted += 1;
      s.actions.add(data.contentId);
      new Set(elements).forEach((e) => { if (ELEMENTS.has(e)) s.actionsByElement[e] = (s.actionsByElement[e] || 0) + 1; });
      s.ladder = ladderAfter(s.ladder, { actionId: data.contentId, elements, timestamp: data.timestamp });
      return true;
    }
    default:
      return false;
  }
}

/**
 * @param {{id: string, data: object}[]} events the member's activity_log docs (any order)
 * @param {object} profile the member's users doc (preferredElements, longestStreak, onboarding, buddy)
 * @param {object} currentMetrics the member's user_metrics now (after a recompute)
 * @param {(id: string) => Promise<object|null>} getBlog
 * @param {object[]} [catalogue]
 * @param {(videoId: string) => Promise<boolean>} [isConversationVideo] Coffee Conversation videos
 * @returns {Promise<Map<string, {earnedAtMs: number|null, dateKnown: boolean, evidence: object}>>}
 */
async function replayEarnedDates(events, profile, currentMetrics, getBlog, catalogue = CATALOGUE, isConversationVideo = null) {
  const p = profile || {};
  const hasBuddy = !!(p.buddy && p.buddy.slug);
  const buddyElement = hasBuddy ? p.buddy.element || null : null;
  const replayProfile = { preferredElements: p.preferredElements || [], longestStreak: 0, hasBuddy, buddyElement };
  const byId = new Map(catalogue.map((s) => [s.id, s]));
  const earned = new Map();
  const state = emptyState();

  const accepted = (events || [])
    .filter(({ data }) => data && data.validation && data.validation.status === 'accepted' && Number.isFinite(toMillis(data.timestamp)))
    .sort((a, b) => toMillis(a.data.timestamp) - toMillis(b.data.timestamp));

  for (const { data } of accepted) {
    if (!(await applyEvent(state, data, getBlog, isConversationVideo))) continue;
    for (const r of evaluate({ metrics: metricsOf(state), profile: replayProfile }, catalogue)) {
      // Streaks have no date in history; the buddy stamp is dated by the reveal (below).
      if (r.earned && !earned.has(r.id) && byId.get(r.id).rule.type !== STREAK_RULE && byId.get(r.id).rule.type !== 'buddy_met') {
        earned.set(r.id, { earnedAtMs: toMillis(data.timestamp), dateKnown: true });
      }
    }
  }

  // Earthrise also needs the elements chosen: the later of the two, if we know when they were chosen.
  if (earned.has(ISSUING_STAMP)) {
    const chosenAt = toMillis(p.onboarding && p.onboarding.welcomeDoneAt);
    const e = earned.get(ISSUING_STAMP);
    earned.set(ISSUING_STAMP, Number.isFinite(chosenAt)
      ? { earnedAtMs: Math.max(e.earnedAtMs, chosenAt), dateKnown: true }
      : { earnedAtMs: null, dateKnown: false });
  }

  // Only what the member's trusted state earns now; streaks without a known date.
  const now = evaluate({ metrics: currentMetrics || {}, profile: { preferredElements: p.preferredElements || [], longestStreak: p.longestStreak || 0, hasBuddy, buddyElement, buddyDaysVisited: (p.buddyDays && p.buddyDays.count) || 0, hasBuddyStory: !!(p.buddyStory && p.buddyStory.publishedAt) } }, catalogue);
  // The buddy stamp's date is when the buddy was given (users.buddy.assignedAt).
  const buddyAt = hasBuddy ? toMillis(p.buddy.assignedAt) : NaN;
  const result = new Map();
  for (const r of now.filter((x) => x.earned)) {
    const evidence = { rule: byId.get(r.id).rule.type, target: r.target, value: r.value };
    if (evidence.rule === 'buddy_met' && Number.isFinite(buddyAt)) earned.set(r.id, { earnedAtMs: buddyAt, dateKnown: true });
    // Buddy's Day: the first visit on the buddy's day (users.buddyDays.firstAt).
    const dayAt = p.buddyDays ? toMillis(p.buddyDays.firstAt) : NaN;
    if (evidence.rule === 'buddy_day_visit' && Number.isFinite(dayAt)) earned.set(r.id, { earnedAtMs: dayAt, dateKnown: true });
    // Buddy Story: when WIOF first published the member's story (users.buddyStory.publishedAt).
    const storyAt = p.buddyStory ? toMillis(p.buddyStory.publishedAt) : NaN;
    if (evidence.rule === 'buddy_story_published' && Number.isFinite(storyAt)) earned.set(r.id, { earnedAtMs: storyAt, dateKnown: true });
    // Buddy Keeper can't be earned before there was a buddy: the later of the third day and the reveal.
    if (evidence.rule === 'buddy_element_action_days' && earned.has(r.id)) {
      const e = earned.get(r.id);
      earned.set(r.id, Number.isFinite(buddyAt) ? { earnedAtMs: Math.max(e.earnedAtMs, buddyAt), dateKnown: true } : { earnedAtMs: null, dateKnown: false });
    }
    const found = earned.get(r.id);
    result.set(r.id, found ? { ...found, evidence } : { earnedAtMs: null, dateKnown: false, evidence });
  }
  return result;
}

module.exports = { replayEarnedDates };
