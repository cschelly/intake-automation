export const DEMO_QUESTIONS = [
  { question: 'Do you bring cleaning supplies?', answer: 'Yes, cleaning supplies are included. You can leave the supplies and the scrubbing to us.' },
  { question: 'What cleaning services do you offer?', answer: 'We offer standard, deep, and move-out residential cleaning. The owner confirms your service area and availability.' },
  { question: 'How much does a cleaning cost?', answer: 'Pricing depends on your home size and cleaning needs. In a live version, the owner would prepare a personal quote before you book.' },
  { question: 'Can I book a cleaning here?', answer: 'This is a portfolio demo, so no real bookings are made. Try the sample inquiry form to see how a follow-up enters the owner’s approval queue.' }
];
export function demoAnswer(question) {
  const exact = DEMO_QUESTIONS.find(item => item.question.toLowerCase() === question.trim().toLowerCase());
  if (exact) return exact.answer;
  if (/suppl|product|equipment/i.test(question)) return DEMO_QUESTIONS[0].answer;
  if (/cost|price|quote|pricing/i.test(question)) return DEMO_QUESTIONS[2].answer;
  if (/book|appointment|schedule|available|availability/i.test(question)) return DEMO_QUESTIONS[3].answer;
  if (/service|deep|move|standard|cleaning/i.test(question)) return DEMO_QUESTIONS[1].answer;
  return 'I’m a simulated cleaning assistant with a few sample responses. Try asking about supplies, services, pricing, or booking. In a live version, an AI assistant would answer from the business’s approved information.';
}
