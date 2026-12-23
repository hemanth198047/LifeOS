# Health and AI
The only AI feature is the coach, off by default (`aiOptIn`).

Sent: 7-day averages of sleep, active minutes, steps, water, mood, and the typed question (emails and phone numbers removed). Never sent: name, medicines, conditions, symptoms, readings, cycle, labs, records.
Before any model call, self-harm or abuse wording gets the fixed `SafetyPolicy` reply and emergency wording gets a fixed emergency reply. These are keyword checks and will miss things.
The system prompt forbids diagnosis, medicines and doses, calorie or weight targets. A prompt is not a guarantee; output is not filtered.
Not done: testing with a real provider, curated cited sources, clinical review, adversarial testing.
