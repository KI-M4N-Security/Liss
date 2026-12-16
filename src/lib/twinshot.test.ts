// npm test — Node's own runner, no extra dependencies.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  TWINSHOT_DEFAULT_API,
  agreedMeeting,
  buildCallReport,
  dossierToClient,
  dossierToPrep,
  mapOutcome,
  parseDossier,
  parseNextDate,
  twinshotBase,
  twinshotPromptLines,
  SEGMENT_LABEL,
  catalogIdFor,
  offerPlan,
} from './twinshot.ts'
import { DEFAULT_SOLUTIONS } from './solutions.ts'

const RAW = {
  lead: { id: 42, name: 'Ca Pepa Teresa', city: 'Dénia', vertical: 'restaurant', website: 'https://capepa.es', phone: '+34 600 000 000', email: 'hola@capepa.es' },
  segment: 'weak',
  tier: 'A',
  shot: 7.5,
  channel: 'call',
  d3: { dolor: 6, dinero: 7, deseo: 6.5, why: { dolor: ['Sin reserva online'], dinero: ['Ticket medio 35 €'], deseo: ['Responde reseñas a diario'] } },
  hook: 'Tu web no deja reservar desde el móvil',
  gaps: ['Sin reserva online', 'Carta en PDF'],
  strengths: ['4,6 en Google'],
  langs: ['es', 'en'],
  offer: { entry: { slug: 'web_restaurante', name: 'Web del restaurante con su marca', price: '450 € + 49 €/mes' }, real: { slug: 'pedidos_reservas_wa', name: 'Reservas y pedidos por WhatsApp', price: '+290 €' } },
  preview: { key: 'capepa', url: 'https://twinshot.netlify.app/capepa/', live: true },
  history: [{ at: '2026-12-10T10:00:00Z', kind: 'email', detail: 'sent' }],
  twinshot_url: 'http://127.0.0.1:7777/',
}

// Tuesday 15 Dec 2026
const BASE = new Date(2026, 11, 15, 12, 0)

test('base URL: param, then env, then default; only http(s)', () => {
  assert.equal(twinshotBase('http://10.0.0.5:7777/', 'http://env:1'), 'http://10.0.0.5:7777')
  assert.equal(twinshotBase(null, 'http://env:1/'), 'http://env:1')
  assert.equal(twinshotBase('javascript:alert(1)', undefined), TWINSHOT_DEFAULT_API)
  assert.equal(twinshotBase('', ''), TWINSHOT_DEFAULT_API)
})

test('parseDossier rejects junk and keeps the shape', () => {
  assert.equal(parseDossier(null), null)
  assert.equal(parseDossier({ lead: { name: 'x' } }), null)
  const d = parseDossier(RAW)!
  assert.equal(d.lead.id, 42)
  assert.equal(d.offer.entry?.slug, 'web_restaurante')
  assert.equal(d.preview?.live, true)
  assert.equal(d.twinshotUrl, 'http://127.0.0.1:7777/')
  const noPreview = parseDossier({ ...RAW, preview: null, offer: { entry: null, real: null } })!
  assert.equal(noPreview.preview, null)
  assert.equal(noPreview.offer.entry, null)
})

test('dossier → new client', () => {
  const d = parseDossier(RAW)!
  const c = dossierToClient(d, 'http://127.0.0.1:7777', null, BASE)
  assert.equal(c.twinshotId, 42)
  assert.equal(c.name, 'Ca Pepa Teresa')
  assert.equal(c.sector, 'Restaurante')
  assert.equal(c.location, 'Dénia')
  assert.equal(c.web, 'https://capepa.es')
  assert.equal(c.stage, 'nuevo')
  assert.match(c.source!, /TwinShot · tier A · shot 7.5 · canal call/)
  assert.equal(c.twinshot?.api, 'http://127.0.0.1:7777')
  assert.equal(c.twinshot?.phone, '+34 600 000 000')
  assert.equal(c.twinshot?.hook, 'Tu web no deja reservar desde el móvil')
})

test('dossier → existing client keeps what Fran wrote, refreshes the TwinShot block', () => {
  const d = parseDossier(RAW)!
  const lastReport = { callId: 'c1', ok: true, at: 'x', outcome: 'callback' as const }
  const existing = { name: 'Ca Pepa (Teresa)', sector: '', location: 'Dénia centro', stage: 'propuesta' as const, twinshot: { lastReport } as never }
  const c = dossierToClient(d, 'http://x', existing, BASE)
  assert.equal(c.name, undefined, 'name not overwritten')
  assert.equal(c.location, undefined, 'location not overwritten')
  assert.equal(c.sector, 'Restaurante', 'empty field filled')
  assert.equal(c.stage, undefined, 'stage untouched')
  assert.equal(c.twinshot?.api, 'http://x')
  assert.deepEqual(c.twinshot?.lastReport, lastReport, 'report status survives a re-import')
})

// the real built-in catalog, so prices in these tests are the ones Liss sells at
const CATALOG = DEFAULT_SOLUTIONS

test('offer ids: TwinShot slugs map to the catalog, names and prices from Liss', () => {
  assert.equal(catalogIdFor('web_restaurante'), 'web-local')
  assert.equal(catalogIdFor('pedidos_reservas_wa'), 'suite-sala')
  assert.equal(catalogIdFor('suite-sala'), 'suite-sala', 'catalog ids pass through')
  // the real dossier of lead 1487 (Restaurante Timon), segment none
  const real = { entry: { slug: 'web_restaurante', name: 'Web del restaurante con su marca', price: '450 € + 49 €/mes' }, real: { slug: 'pedidos_reservas_wa', name: 'Reservas y pedidos por WhatsApp', price: '+290 €' } }
  const plan = offerPlan(real, 'none', CATALOG)
  assert.deepEqual(plan.steps.map((x) => [x.label, x.id, x.price]), [
    ['Propón', 'suite-sala', '690 € de puesta en marcha + 89 €/mes'],
    ['Si es demasiado', 'web-local', '450 € de puesta en marcha + 49 €/mes'],
  ])
  assert.equal(plan.note, '')
})

test('offer plan: Suite leads for any restaurant offer; a strong site never gets the Web', () => {
  const onlyWeb = { entry: { slug: 'web_restaurante', name: 'Web', price: '' }, real: null }
  assert.deepEqual(offerPlan(onlyWeb, 'weak', CATALOG).steps.map((x) => x.id), ['suite-sala', 'web-local'])
  const strong = offerPlan(onlyWeb, 'strong', CATALOG)
  assert.deepEqual(strong.steps.map((x) => x.id), ['suite-sala'])
  assert.match(strong.note, /control de su sala/)
  // Suite switched off in the playbook → plain ladder with the Web
  const noSuite = CATALOG.map((c) => (c.id === 'suite-sala' ? { ...c, active: false } : c))
  assert.deepEqual(offerPlan(onlyWeb, 'weak', noSuite).steps.map((x) => [x.label, x.id]), [['Entrada', 'web-local']])
  // not a restaurant offer → TwinShot's own ladder, unmatched offers keep TwinShot's name and no fake id
  const other = { entry: { slug: 'ficha-5-idiomas', name: 'Ficha en 5 idiomas', price: 'gratis' }, real: { slug: 'paradax-pro', name: 'x', price: 'y' } }
  assert.deepEqual(offerPlan(other, 'weak', CATALOG).steps.map((x) => [x.label, x.id, x.name]), [
    ['Entrada', '', 'Ficha en 5 idiomas'],
    ['Después', 'paradax-pro', 'Paradax Pro (precio fundador)'],
  ])
})

test('dossier → prep: hook opens, Suite first, preview as proof', () => {
  const d = parseDossier(RAW)!
  const p = dossierToPrep(d, CATALOG, BASE)
  assert.equal(p.opener, 'Tu web no deja reservar desde el móvil')
  assert.equal(p.fitSolutionId, 'suite-sala')
  assert.match(p.fitWhy, /^Propón: Suite.*\(690 € .*\) → Si es demasiado: Web .*\(450 € /)
  assert.match(p.hypothesis.dolor, /^6\/10 · Sin reserva online/)
  assert.match(p.valueProof, /twinshot\.netlify\.app\/capepa/)
  assert.equal(p.source, 'twinshot')
  assert.deepEqual(p.questions, [])
  assert.equal(dossierToPrep(d, [], BASE).fitSolutionId, '', 'empty catalog → no fake fit')
})

test('prompt lines say it is research, not the client, and what to propose', () => {
  const c = dossierToClient(parseDossier(RAW)!, 'http://x', null, BASE)
  const lines = twinshotPromptLines(c.twinshot, CATALOG).join('\n')
  assert.match(lines, /NO palabras del cliente/)
  assert.match(lines, /Qué proponer: Propón: Suite/)
})

test('dates', () => {
  assert.equal(parseNextDate('el viernes por la tarde', BASE), '2026-12-18')
  assert.equal(parseNextDate('mañana a las 10', BASE), '2026-12-16')
  assert.equal(parseNextDate('pasado mañana', BASE), '2026-12-17')
  assert.equal(parseNextDate('el martes', BASE), '2026-12-22', 'same weekday = next week')
  assert.equal(parseNextDate('el 20 de enero', BASE), '2027-01-20')
  assert.equal(parseNextDate('el 3', BASE), '2027-01-03')
  assert.equal(parseNextDate('por la mañana mejor', BASE), null, '"por la mañana" is not tomorrow')
  assert.equal(parseNextDate('la semana que viene', BASE), null)
})

const MEETING = [
  'Fran: ¿Te viene bien que lo veamos el viernes con tu marido?',
  'Cliente: Sí, el viernes por la tarde nos va bien.',
].join('\n')

test('meeting only when Fran proposes a date and the client says yes right after', () => {
  assert.deepEqual(agreedMeeting(MEETING, BASE), { agreed: true, date: '2026-12-18' })
  assert.equal(agreedMeeting('Fran: ¿Lo vemos el viernes?\nCliente: Uf, no sé, ya te diré.', BASE).agreed, false)
  assert.equal(agreedMeeting('Fran: ¿Te viene bien?\nCliente: Sí.', BASE).agreed, false, 'no date → no meeting')
  assert.equal(agreedMeeting('Cliente: el viernes nos vemos', BASE).agreed, false, 'client alone ≠ agreement')
})

test('outcome mapping', () => {
  const threed = (verdict: string) => ({ type: 'threed', data: { verdict } })
  assert.equal(mapOutcome(null, '', BASE), 'no_answer')
  assert.equal(mapOutcome(null, 'Fran: Hola, ¿Teresa?\nFran: Te dejo un mensaje.', BASE), 'no_answer')
  assert.equal(mapOutcome(threed('NUTRIR'), MEETING, BASE), 'meeting')
  assert.equal(mapOutcome(threed('PROPUESTA'), 'Fran: ¿Qué tal?\nCliente: Me interesa mucho.', BASE), 'interested')
  assert.equal(mapOutcome(threed('DESCARTAR'), 'Fran: ¿Qué tal?\nCliente: Bien.', BASE), 'no')
  assert.equal(mapOutcome(threed('NUTRIR'), 'Fran: ¿Qué tal?\nCliente: No me interesa, gracias.', BASE), 'no')
  assert.equal(mapOutcome(threed('NUTRIR'), 'Fran: ¿Qué tal?\nCliente: Ahora no, mejor más adelante.', BASE), 'not_now')
  assert.equal(mapOutcome(threed('NUTRIR'), 'Fran: ¿Qué tal?\nCliente: Tengo que pensarlo.', BASE), 'callback', 'unsure → callback')
  assert.equal(mapOutcome({ type: 'proposal', data: { outcome: 'cerrado' } }, 'Fran: ¿Cerramos?\nCliente: Venga.', BASE), 'interested')
  assert.equal(mapOutcome({ type: 'proposal', data: { outcome: 'frio' } }, 'Fran: ¿Y bien?\nCliente: Mmm.', BASE), 'not_now')
  // the model saying "meeting" in its summary is never enough
  assert.equal(mapOutcome({ type: 'threed', data: { verdict: 'PROPUESTA', nextStep: 'Reunión el viernes' } }, 'Fran: ¿Qué tal?\nCliente: Bien.', BASE), 'interested')
})

test('call report body', () => {
  const recap = {
    type: 'threed',
    data: {
      verdict: 'NUTRIR',
      situationA: 'Pierde 10-15 reservas a la semana',
      situationB: 'Reservas directas en inglés',
      threeD: { dolor: { level: 2, evidence: 'se me escapan 10 o 15 reservas' }, dinero: { level: 1, evidence: '' }, deseo: { level: 2, evidence: 'le doy un 8' } },
      objections: ['caro el mantenimiento'],
      decisores: 'Teresa y su marido',
      nextStep: 'Enviar propuesta el jueves',
      promised: ['propuesta', 'carta en inglés'],
    },
  }
  const r = buildCallReport({ recap, conversation: MEETING, callId: 'call-1', base: BASE })
  assert.equal(r.outcome, 'meeting')
  assert.equal(r.next_date, '2026-12-18')
  assert.equal(r.summary, 'Hoy: Pierde 10-15 reservas a la semana · Quiere: Reservas directas en inglés')
  assert.equal(r.threed?.dolor, '2/3 · «se me escapan 10 o 15 reservas»')
  assert.equal(r.threed?.dinero, '1/3')
  assert.equal(r.decider, 'Teresa y su marido')
  assert.equal(r.promised, 'propuesta; carta en inglés')
  assert.equal(r.call_id, 'call-1')
  assert.equal(r.source, 'liss')

  const quick = buildCallReport({ recap: null, conversation: '', callId: 'call-2', base: BASE, outcome: 'no_answer' })
  assert.equal(quick.outcome, 'no_answer')
  assert.equal(quick.summary, 'No contestó')
  assert.equal(quick.threed, null)
  assert.equal(quick.next_date, null)
})

test('web segment reads in Spanish, unknown shows nothing', () => {
  assert.equal(SEGMENT_LABEL.none, 'sin web')
  assert.equal(SEGMENT_LABEL.unknown, undefined)
})
