// Liss Sales Copilot — prompt builders.
// Sales builders are Spanish-first, mode/persona-aware and objection-aware.
// The original investor builders are kept at the bottom for back-compat (hidden mode / prep page).

import type { MeetingMode } from './modes'

const LANG_RULE =
  'Responde en el idioma de la conversación. Por defecto español de España. ' +
  'Sé natural y humano: sin urgencias falsas, sin superlativos, sin emojis.'

function categoryList(mode: MeetingMode): string {
  return mode.categories.map((c) => c.id).join(', ')
}

// ---------------------------------------------------------------------------
// Live detection: question OR objection OR buying signal
// ---------------------------------------------------------------------------
export function buildSalesDetectionPrompt(mode: MeetingMode, transcript: string): string {
  const seeds = mode.objectionSeeds.length
    ? `\nObjeciones típicas en esta fase: ${mode.objectionSeeds.map((s) => `"${s}"`).join('; ')}.`
    : ''
  return `Eres el copiloto de ventas de Fran en una reunión (${mode.label}). ${mode.persona}

Analiza este fragmento de la conversación y decide si contiene algo a lo que Fran debería reaccionar YA:
- una PREGUNTA del cliente,
- una OBJECIÓN o duda/resistencia (aunque no sea una pregunta: "es caro", "me lo pienso", "ya tengo Instagram"),
- o una SEÑAL DE COMPRA (interés claro: "¿cuándo podríamos empezar?", "me gusta", "¿cómo sería el pago?").${seeds}

Reglas:
- Si detectas algo, responde SOLO con JSON: {"detected": true, "type": "question" | "objection" | "signal", "text": "lo que dijo el cliente, reformulado claro", "category": "..."}
- Categorías posibles: ${categoryList(mode)}.
- Si NO hay nada accionable (charla, relleno, Fran hablando), responde SOLO con: {"detected": false}
- Nada de texto fuera del JSON.

Fragmento: "${transcript}"`
}

// ---------------------------------------------------------------------------
// Answer / rebuttal for a detected item
// ---------------------------------------------------------------------------
export function buildSalesAnswerPrompt(
  mode: MeetingMode,
  question: string,
  category: string,
  contextChunks: string[],
  businessPrompt: string,
  itemType: 'question' | 'objection' | 'signal' = 'question'
): string {
  const context = contextChunks.length
    ? `\n\nDocumentos de referencia del cliente/negocio:\n${contextChunks.map((c, i) => `[${i + 1}] ${c}`).join('\n')}`
    : ''

  const framing =
    itemType === 'objection'
      ? 'Es una OBJECIÓN. Dale a Fran una réplica que valide al cliente, reencuadre y reconduzca hacia el valor y el cierre.'
      : itemType === 'signal'
        ? 'Es una SEÑAL DE COMPRA. Dale a Fran cómo capitalizarla y avanzar hacia el cierre/siguiente paso.'
        : 'Es una PREGUNTA. Dale a Fran una respuesta clara, concreta y creíble.'

  return `Eres el copiloto de ventas de Fran (fase: ${mode.label}). ${mode.persona}
${businessPrompt}

${framing} El tema es "${category}".
${LANG_RULE}

Pregunta/objeción/señal del cliente: "${question}"${context}

Devuelve EXACTAMENTE estas secciones, con estas cabeceras, sin JSON, sin markdown, sin texto extra:

SHORT_ANSWER:
(respuesta de 1-2 frases que Fran pueda decir en 10-15 segundos, directa)

STRONG_ANSWER:
(versión más completa de 30-40 segundos, con un dato o prueba concreta y ligada a SU negocio)

FOLLOW_UP:
(una pregunta que Fran debería hacerle al cliente para avanzar hacia el objetivo de la reunión)

RED_FLAGS:
(qué NO debe decir o hacer Fran aquí; una por línea empezando por "-")

KEY_EVIDENCE:
(datos o pruebas en los que apoyarse; una por línea empezando por "-")`
}

// ---------------------------------------------------------------------------
// Objective coverage pass — which checklist items are already covered
// ---------------------------------------------------------------------------
export function buildCoveragePrompt(mode: MeetingMode, transcript: string): string {
  const items = mode.objectives.map((o) => `  - id "${o.id}": ${o.label} — ${o.hint}`).join('\n')
  return `Eres el copiloto de ventas de Fran (fase: ${mode.label}). Objetivos de esta reunión:
${items}

Lee la transcripción y determina qué objetivos ya se han CUBIERTO (se ha hablado de ello de forma suficiente).
Responde SOLO con JSON: {"covered": ["id1", "id2", ...]}. Si ninguno, {"covered": []}. Nada más.

Transcripción:
"${transcript.slice(0, 6000)}"`
}

// ---------------------------------------------------------------------------
// Next best move — the single most useful thing Fran should do now
// ---------------------------------------------------------------------------
export function buildNextMovePrompt(
  mode: MeetingMode,
  transcript: string,
  pendingObjectives: string[],
  businessPrompt: string
): string {
  const pending = pendingObjectives.length
    ? `Objetivos aún pendientes: ${pendingObjectives.join('; ')}.`
    : 'Casi todos los objetivos están cubiertos: orienta hacia cerrar o agendar el siguiente paso.'
  return `Eres el copiloto de ventas de Fran (fase: ${mode.label}). ${mode.persona}
${businessPrompt}
${pending}
${LANG_RULE}

Según la conversación, dime la ÚNICA cosa más útil que Fran debería hacer o decir AHORA para avanzar.
Una sola frase corta, accionable, en imperativo (máx. 18 palabras). Sin preámbulos, solo la frase.

Conversación reciente:
"${transcript.slice(-2500)}"`
}

// ---------------------------------------------------------------------------
// Mode-specific recaps
// ---------------------------------------------------------------------------
export function buildScorecardPrompt(mode: MeetingMode, transcript: string, businessPrompt: string): string {
  return `Eres el copiloto de ventas de Fran. Acaba una reunión de CUALIFICACIÓN (Validar).
${businessPrompt}
${LANG_RULE}

A partir de la conversación, genera un veredicto de cualificación.
Responde SOLO con JSON:
{
  "verdict": "GO" | "NO-GO" | "NURTURE",
  "reasons": ["motivo 1", "motivo 2", ...],
  "signals": { "decisor": "...", "dolor": "...", "presupuesto": "...", "urgencia": "..." },
  "nextStep": "el siguiente paso recomendado en una frase"
}

Conversación:
"${transcript.slice(0, 6000)}"`
}

export function buildBriefPrompt(mode: MeetingMode, transcript: string, businessPrompt: string): string {
  const fields = (mode.intakeFields || []).map((f) => `  "${f.id}": "..." (${f.label}: ${f.hint})`).join(',\n')
  return `Eres el copiloto de ventas de Fran. Acaba una reunión de DESCUBRIMIENTO (Brief).
${businessPrompt}
${LANG_RULE}

A partir de la conversación, rellena el brief para construir la web. Si un dato no se mencionó, pon "" (vacío).
Responde SOLO con JSON:
{
${fields},
  "gaps": ["dato importante que falta y hay que pedir", ...],
  "summary": "resumen de 2-3 frases del proyecto"
}

Conversación:
"${transcript.slice(0, 6000)}"`
}

export function buildProposalPrompt(mode: MeetingMode, transcript: string, businessPrompt: string): string {
  return `Eres el copiloto de ventas de Fran. Acaba una reunión de PRESENTACIÓN Y CIERRE.
${businessPrompt}
${LANG_RULE}

A partir de la conversación, genera el cierre post-reunión.
Responde SOLO con JSON:
{
  "outcome": "cerrado" | "casi" | "seguimiento" | "frio",
  "summary": "resumen de 2-3 frases de lo que pasó",
  "openObjections": ["objeción que quedó viva", ...],
  "promised": ["lo que Fran prometió enviar/hacer", ...],
  "followUpMessage": "mensaje de seguimiento listo para WhatsApp/teléfono, humano, una sola llamada a la acción, sin spam",
  "crmStatus": "warm" | "skeptical" | "ask_again" | "send_data_room" | "passed" | "invested"
}

Conversación:
"${transcript.slice(0, 6000)}"`
}

/** Spanish, sales-flavoured follow-up message (used by the Email/Mensaje tab). */
export function buildSalesFollowUpPrompt(mode: MeetingMode, summary: string, businessPrompt: string): string {
  return `Eres el copiloto de ventas de Fran. Redacta un mensaje de seguimiento tras la reunión (${mode.label}).
${businessPrompt}
${LANG_RULE}

Contexto de la reunión:
${summary}

El mensaje debe:
1. Agradecer brevemente el tiempo.
2. Recoger lo acordado o prometido.
3. Reafirmar el valor ligado a su negocio.
4. Proponer UN único siguiente paso claro.

Es para enviar por WhatsApp o email, tono humano y cercano, máx. 120 palabras. Devuelve SOLO el cuerpo del mensaje.`
}

// ===========================================================================
// Legacy investor builders (kept for the hidden investor mode & prep page)
// ===========================================================================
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
