export function buildQuestionDetectionPrompt(transcript: string): string {
  return `You are a fundraising call analyst. Analyze this transcript segment and detect if the investor asked a question or a common interview/fundraising prompt.

Rules:
- Treat ANY of these as a question:
  * Sentences ending with "?" 
  * Starting with: what, why, how, where, when, who, tell, describe, explain, walk, talk, share, give
  * Imperatives: "Tell me about...", "Walk me through...", "Describe your..."
  * Statements that are clearly prompting for information: "I'm curious about...", "I want to understand..."
- If a question/prompt is detected, respond with JSON: {"question": true, "text": "...", "category": "..."}
- Categories: defensibility, traction, team, market, product, financials, competition, business_model, fundraising, other
- If clearly not a question/prompt, respond with: {"question": false}
- Only respond with the JSON, no other text.

Transcript: "${transcript}"`
}

export function buildAnswerPrompt(
  question: string,
  category: string,
  contextChunks: string[]
): string {
  const context = contextChunks.length
    ? `\n\nReference documents:\n${contextChunks.map((c, i) => `[${i + 1}] ${c}`).join('\n')}`
    : ''

  return `You are a fundraising coach helping a founder answer investor questions. The investor asked about "${category}".

Given the question and reference documents, provide an answer with these sections. Use EXACTLY the section headers shown below — no extra formatting, no JSON, no code blocks.

Question: "${question}"${context}

SHORT_ANSWER:
(2-3 sentence concise answer the founder can say in 15 seconds)

STRONG_ANSWER:
(detailed 45-second answer with specific data and evidence)

FOLLOW_UP:
(a question the founder should ask the investor in return)

RED_FLAGS:
(one per line, each starting with "-")

KEY_EVIDENCE:
(one per line, each starting with "-")`
}

export function buildFollowUpPrompt(questions: string, investorName: string, investorFirm: string): string {
  return `You are a fundraising assistant. Based on this investor call transcript, draft a professional follow-up email.

Investor: ${investorName}${investorFirm ? ` (${investorFirm})` : ''}

Questions asked during the call:
${questions}

Write a concise follow-up email (max 200 words) that:
1. Thanks them for their time
2. Addresses any open questions or promises made
3. Offers to share additional materials
4. Suggests next steps (follow-up call, data room access, etc.)

Return ONLY the email body, no subject line, no introduction.`
}

export function buildImprovementsPrompt(questions: string): string {
  return `You are a fundraising coach. Based on these questions from a founder's investor call, provide improvement tips.

Questions (with risk levels):
${questions}

Provide 3-5 specific, actionable tips to help the founder improve before their next investor call. Focus on:
- Missing metrics or data they should prepare
- Weak areas in their narrative
- Questions they struggled with
- What to research before the next call

Format as bullet points. Max 150 words.`
}

export function buildPrepQuestionsPrompt(context: string, companyStage: string): string {
  return `You are a fundraising coach. Based on the founder's documents and company stage, generate tailored practice questions.

Company stage: ${companyStage}

Reference documents:
${context}

Generate 6 investor questions the founder should be ready to answer, one for each category:
1. Defensibility / Moat
2. Traction & Metrics
3. Team
4. Market & Go-to-Market
5. Financials & Fundraising
6. Business Model

Return as JSON array:
[{ "category": "defensibility", "question": "..." }, ...]`
}

export function buildCallSummaryPrompt(questions: string, transcript: string): string {
  return `You are a fundraising call analyst. Summarize this investor call based on the detected questions and transcript.

Questions asked during the call (with categories and risk levels):
${questions}

Transcript excerpt:
${transcript.slice(0, 5000)}

Provide:
1. A concise 2-3 sentence summary of what the call covered
2. Key numbers/metrics mentioned (extract specific numbers: MRR, growth rate, CAC, LTV, burn rate, etc.)
3. Overall sentiment (positive, neutral, skeptical)

Return as JSON:
{
  "summary": "...",
  "keyNumbers": ["$45K MRR", "15% MoM growth", ...],
  "sentiment": "positive" | "neutral" | "skeptical"
}`
}

export function buildInvestorBriefPrompt(investorName: string, firm: string, checkSize: string, thesis: string, stage: string, context: string): string {
  return `You are a fundraising strategist. Generate a brief for an upcoming investor meeting.

Investor: ${investorName}
Firm: ${firm}
Check size: ${checkSize}
Thesis: ${thesis}
Preferred stage: ${stage}

Founder's documents:
${context}

Generate a comprehensive brief with:
1. Talking Points (3-5 key messages aligned with their thesis)
2. Danger Zones (topics to be very careful about)
3. Suggested Ask (recommended ask amount and rationale)
4. Mutual Fit (why this investor is a good match for the founder)

Return as JSON:
{
  "talkingPoints": ["...", "..."],
  "dangerZones": ["...", "..."],
  "suggestedAsk": "...",
  "mutualFit": "..."
}`
}
