import type { Platform } from '@/types/post';

export interface PostTemplate {
  id: string;
  emoji: string;
  title: string;
  category: string;
  /** Channels this format works best on. */
  platforms: Platform[];
  /** Text with [placeholders] to replace. */
  body: string;
}

export const TEMPLATE_CATEGORIES = [
  'Introduce yourself',
  'Behind the scenes',
  'Share what you know',
  'Promote',
  'Engage your audience',
  'Celebrate',
] as const;

export const TEMPLATES: PostTemplate[] = [
  {
    id: 'intro-hello',
    emoji: '👋',
    title: 'Say hello to new followers',
    category: 'Introduce yourself',
    platforms: ['instagram', 'facebook', 'tiktok'],
    body: "Hi, I'm [name] 👋\n\nI [what you do] for [who you help].\n\nHere you'll find [type of content] every [frequency].\n\nNew here? Tell me where you're following from 👇",
  },
  {
    id: 'intro-why',
    emoji: '💡',
    title: 'Explain why you started',
    category: 'Introduce yourself',
    platforms: ['instagram', 'facebook'],
    body: "[Number] years ago I [moment that started it all].\n\nThat's when I decided to start [business/project].\n\nToday, the goal is still the same: [mission in one sentence].",
  },
  {
    id: 'intro-facts',
    emoji: '🎲',
    title: '3 facts about you',
    category: 'Introduce yourself',
    platforms: ['instagram', 'tiktok', 'facebook'],
    body: '3 things you probably don’t know about me:\n\n1. [fact]\n2. [fact]\n3. [fact]\n\nYour turn: share one fun fact about yourself 👇',
  },
  {
    id: 'bts-workspace',
    emoji: '🛠️',
    title: 'Show your workspace',
    category: 'Behind the scenes',
    platforms: ['instagram', 'tiktok'],
    body: 'This is where [your product/content] comes to life ✨\n\nMy must-haves: [item], [item] and [item].\n\nWhat does your setup look like?',
  },
  {
    id: 'bts-process',
    emoji: '🎬',
    title: 'From idea to finished product',
    category: 'Behind the scenes',
    platforms: ['tiktok', 'instagram'],
    body: 'How [product] is made, start to finish:\n\n→ [step 1]\n→ [step 2]\n→ [step 3]\n\nWhich step surprised you the most?',
  },
  {
    id: 'bts-day',
    emoji: '☀️',
    title: 'A day in your life',
    category: 'Behind the scenes',
    platforms: ['tiktok', 'instagram'],
    body: 'A typical [weekday] at [business]:\n\n[time] – [activity]\n[time] – [activity]\n[time] – [activity]\n\nWhat would you like to see more of?',
  },
  {
    id: 'know-tips',
    emoji: '📌',
    title: 'Quick tips list',
    category: 'Share what you know',
    platforms: ['instagram', 'facebook', 'tiktok'],
    body: '[Number] tips to [achieve result] (save this for later 📌)\n\n1. [tip]\n2. [tip]\n3. [tip]\n\nWhich one will you try first?',
  },
  {
    id: 'know-myth',
    emoji: '🚫',
    title: 'Bust a common myth',
    category: 'Share what you know',
    platforms: ['instagram', 'tiktok', 'facebook'],
    body: 'Myth: [common belief]\n\nReality: [what actually happens]\n\nWhy it matters: [short explanation].\n\nHad you heard this one before?',
  },
  {
    id: 'know-mistake',
    emoji: '😅',
    title: 'A mistake you learned from',
    category: 'Share what you know',
    platforms: ['facebook', 'instagram'],
    body: 'The biggest mistake I made when [starting out / doing X]: [mistake].\n\nWhat it cost me: [consequence].\nWhat I do now instead: [lesson].\n\nHope it saves you some time 🙏',
  },
  {
    id: 'promo-launch',
    emoji: '🚀',
    title: 'Announce a launch',
    category: 'Promote',
    platforms: ['instagram', 'facebook', 'tiktok'],
    body: "It's here! 🚀 [Product name] is now available.\n\n✅ [benefit]\n✅ [benefit]\n✅ [benefit]\n\n[Call to action: link in bio / visit us / order now].",
  },
  {
    id: 'promo-offer',
    emoji: '🏷️',
    title: 'Limited-time offer',
    category: 'Promote',
    platforms: ['instagram', 'facebook'],
    body: '[Discount]% off [product/service] until [date] ⏳\n\nUse code [CODE] at checkout.\n\nWho are you getting it for?',
  },
  {
    id: 'promo-testimonial',
    emoji: '⭐',
    title: 'Share a customer review',
    category: 'Promote',
    platforms: ['instagram', 'facebook'],
    body: '“[customer quote]” – [customer name]\n\nThank you for trusting us with [what you did for them] 💛\n\nWant the same result? [call to action].',
  },
  {
    id: 'engage-this-or-that',
    emoji: '🤔',
    title: 'This or that?',
    category: 'Engage your audience',
    platforms: ['instagram', 'facebook', 'tiktok'],
    body: 'Quick question: [option A] or [option B]? 🤔\n\nComment A or B 👇',
  },
  {
    id: 'engage-question',
    emoji: '💬',
    title: 'Ask for advice',
    category: 'Engage your audience',
    platforms: ['facebook', 'instagram'],
    body: "We're thinking about [new idea / change] and we'd love your input.\n\nWould you rather [option] or [option]? Why?",
  },
  {
    id: 'engage-caption',
    emoji: '✍️',
    title: 'Caption this',
    category: 'Engage your audience',
    platforms: ['instagram', 'facebook'],
    body: 'Caption this photo 👇\n\nThe funniest answer gets [small reward] 🎁',
  },
  {
    id: 'celebrate-milestone',
    emoji: '🎉',
    title: 'Celebrate a milestone',
    category: 'Celebrate',
    platforms: ['instagram', 'facebook', 'tiktok'],
    body: 'We just hit [milestone] 🎉\n\nNone of this happens without you. Thank you for [what the community did].\n\nTo celebrate: [giveaway / special offer / thank-you].',
  },
  {
    id: 'celebrate-team',
    emoji: '🙌',
    title: 'Shout out a team member',
    category: 'Celebrate',
    platforms: ['facebook', 'instagram'],
    body: 'Meet [name], our [role] 🙌\n\n[Name] has been with us for [time] and is the reason [something great].\n\nDrop a 👏 to say thanks!',
  },
  {
    id: 'celebrate-anniversary',
    emoji: '🎂',
    title: 'Business anniversary',
    category: 'Celebrate',
    platforms: ['instagram', 'facebook'],
    body: '[Number] years of [business name] today 🎂\n\nFrom [where you started] to [where you are now].\n\nWhat has been your favorite [product/moment] so far?',
  },
];
