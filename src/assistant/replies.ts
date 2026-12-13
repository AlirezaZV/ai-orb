// Canned content for the fake assistant. Swap this for a real model later.

/** What the "user" says when the mic button is used. */
export const SPOKEN_QUESTIONS = [
  'What does my afternoon look like?',
  'What’s the weather like tonight?',
  'Remind me to call Sara at five.',
  'Who are you, exactly?',
] as const

/** The scripted conversation played by the Demo button. */
export const DEMO_SCRIPT = [
  {
    you: 'What does my afternoon look like?',
    bot: 'You have a design review at 2:00, then a call with the marketing team at 4:30.',
  },
  {
    you: 'Remind me ten minutes before each.',
    bot: 'Done. I’ll nudge you at 1:50 and again at 4:20.',
  },
] as const

/** Lines spoken while "speaking" is picked by hand. */
export const SAMPLE_LINES = [
  'Sure — here’s a quick summary of what I found.',
  'I can help with that. Give me one second to put it together.',
  'Your next meeting starts in twenty minutes, and the room is booked.',
] as const

const RULES: [RegExp, () => string][] = [
  [/\b(hi|hello|hey|salam|good (morning|evening))\b/i, () => 'Hi! I’m here. Ask me anything, or tap the mic to talk.'],
  [/weather|rain|sunny|temperature|cold|hot/i, () => 'It looks clear tonight, around 18 degrees, with a light breeze after sunset.'],
  [
    /\b(time|clock|date|day is it)\b/i,
    () => `It’s ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} right now.`,
  ],
  [/calendar|meeting|afternoon|schedule|today|tomorrow/i, () => 'You have a design review at 2:00, then a call with the marketing team at 4:30.'],
  [/remind|reminder|alarm|timer/i, () => 'Done. I’ll remind you right on time.'],
  [/who are you|your name|what are you/i, () => 'I’m a preview of a voice assistant. My answers are canned for now, but my animations are real.'],
  [/thank/i, () => 'Anytime. I’ll be right here.'],
]

const FALLBACKS = [
  'Good question. In short: start small, ship it, then improve it with real feedback.',
  'Here’s what I’d suggest: break it into three steps and tackle the riskiest one first.',
  'I don’t have a real brain connected yet, but this is exactly where the answer would stream in.',
]

let fallback = 0

export function replyTo(question: string): string {
  for (const [pattern, answer] of RULES) if (pattern.test(question)) return answer()
  return FALLBACKS[fallback++ % FALLBACKS.length]
}
