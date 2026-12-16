import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SOLUTIONS, upgradeSolutions, type Solution } from './solutions.ts'
import { DEFAULT_BUSINESS_PROFILE, upgradeBusinessProfile } from './businessProfile.ts'

test('restaurant catalog: Suite first at the approved price, Web as fallback', () => {
  const [suite, web] = DEFAULT_SOLUTIONS
  assert.equal(suite.id, 'suite-sala')
  assert.equal(suite.price, '690 € de puesta en marcha + 89 €/mes')
  assert.ok(suite.avoid.some((a) => /datos de ejemplo/.test(a)), 'preview bookings are sample data')
  assert.equal(web.id, 'web-local')
  assert.equal(web.price, '450 € de puesta en marcha + 49 €/mes')
  assert.match(web.notFor, /nunca la Web/)
})

test('a saved catalog gains the Suite, refreshes untouched built-ins and keeps edits', () => {
  const oldWeb: Solution = { ...DEFAULT_SOLUTIONS[1], name: 'Web + mantenimiento para negocio local' }
  const edited: Solution = { ...DEFAULT_SOLUTIONS[2], price: '129 €/mes' }
  const mine: Solution = { ...DEFAULT_SOLUTIONS[2], id: 'sol-abc', name: 'Lo mío' }
  const previous = [oldWeb]
  const out = upgradeSolutions([oldWeb, edited, mine], DEFAULT_SOLUTIONS, previous)
  assert.deepEqual(out.map((x) => x.id), ['suite-sala', 'paradax-pro', 'paradax-bespoke', 'web-local', 'paradax-essential', 'sol-abc'])
  assert.equal(out.find((x) => x.id === 'web-local')!.name, DEFAULT_SOLUTIONS[1].name, 'untouched built-in refreshed')
  assert.equal(out.find((x) => x.id === 'paradax-essential')!.price, '129 €/mes', 'edit kept')
  assert.equal(out.find((x) => x.id === 'sol-abc')!.name, 'Lo mío')
  // edited old web stays as Fran left it
  const editedWeb = { ...oldWeb, price: '400 €' }
  assert.equal(upgradeSolutions([editedWeb], DEFAULT_SOLUTIONS, previous).find((x) => x.id === 'web-local')!.price, '400 €')
})

test('a saved profile with the old built-in pricing gets the Suite; an edited one is kept', () => {
  const old = upgradeBusinessProfile({ pricing: '€450 de setup inicial + €49/mes de retainer (restaurantes). Paradax: precio por agencia, configurable.' })
  assert.equal(old.pricing, DEFAULT_BUSINESS_PROFILE.pricing)
  assert.match(old.pricing, /Suite 690 € .* \+ 89 €\/mes/)
  assert.equal(upgradeBusinessProfile({ pricing: 'Lo que yo diga' }).pricing, 'Lo que yo diga')
})
