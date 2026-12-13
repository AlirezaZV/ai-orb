// Canned content for the fake Smart Meeting assistant. Swap this for a real model later.

/** What the "user" says when the mic button is used. */
export const SPOKEN_QUESTIONS = [
  'Summarize this morning’s product meeting.',
  'What are my action items from today?',
  'Schedule a sync with the design team tomorrow at ten.',
  'Who’s joining the 4:30 call?',
] as const

/** The scripted conversation played by the Demo button. */
export const DEMO_SCRIPT = [
  {
    you: 'Summarize this morning’s product meeting.',
    bot: 'Three decisions: the launch moves to May 12, onboarding gets a redesign, and Sara owns the pricing page.',
  },
  {
    you: 'Add the action items to my tasks.',
    bot: 'Done. Three action items are in your list, each due before Friday.',
  },
] as const

/** Lines spoken while "answering" is picked by hand. */
export const SAMPLE_LINES = [
  'Here’s a quick summary of the meeting.',
  'Two action items came out of that call. Want me to share them with the team?',
  'Your next meeting starts in twenty minutes, and everyone has accepted.',
] as const

const RULES: [RegExp, () => string][] = [
  [/\b(hi|hello|hey|salam|good (morning|evening))\b/i, () => 'Hi! I’m your meeting assistant. Ask me about your schedule, notes or action items.'],
  [/summar|recap|notes|minutes|what (did|was) (we|discussed)/i, () => 'In short: the team agreed on a May launch, onboarding gets a redesign, and pricing is still open.'],
  [/action item|to-?do|task|follow.?up/i, () => 'You have three action items: send the deck to Sara, review the onboarding flow, and confirm the launch date.'],
  [/schedule|book|invite|set ?up|arrange/i, () => 'Done. I’ve sent invites for tomorrow at 10:00 and attached the agenda.'],
  [/who.*(join|attend|coming)|attendees|participants/i, () => 'Five people accepted: Sara, Omid, Lena, Ravi and you.'],
  [/remind|reminder|alarm/i, () => 'Done. I’ll remind you ten minutes before it starts.'],
  [
    /\b(time|clock|date|day is it)\b/i,
    () => `It’s ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} right now.`,
  ],
  [/calendar|meeting|afternoon|today|tomorrow|next call/i, () => 'You have a design review at 2:00, then a call with the marketing team at 4:30.'],
  [/who are you|your name|what are you/i, () => 'I’m the Smart Meeting assistant. This is a UI preview, so my answers are canned for now.'],
  [/thank/i, () => 'Anytime. I’ll be here for the next meeting.'],
]

const FALLBACKS = [
  'Good question. I’d bring that to the next team sync and decide it there.',
  'I’ll add that to the agenda for your next meeting.',
  'I don’t have a real brain connected yet, but this is exactly where the answer would stream in.',
]

let fallback = 0

export function replyTo(question: string): string {
  for (const [pattern, answer] of RULES) if (pattern.test(question)) return answer()
  return FALLBACKS[fallback++ % FALLBACKS.length]
}
