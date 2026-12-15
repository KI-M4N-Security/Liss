import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groundRecapStory } from './salesMethod.ts'

const CALL = [
  'Fran: Hola, soy Fran. He visto que vuestra web no deja reservar desde el móvil. ¿Os llegan muchas reservas por teléfono?',
  'Cliente: Sí, casi todas. Y en temporada no damos abasto, perdemos mesas porque nadie coge el teléfono durante el servicio.',
  'Cliente: Los turistas ingleses preguntan mucho y la carta solo está en español. Me gustaría que pudieran reservar solos.',
  'Fran: ¿Te viene bien que lo veamos el jueves a las 11?',
  'Cliente: Vale, el jueves a las 11 me va bien.',
].join('\n')

test('recap story comes from the client, not from Fran or the research', () => {
  const g = groundRecapStory(
    {
      // Fran's line / TwinShot's hook, not the client's words
      situationA: 'Tu web no deja reservar desde el móvil y la carta está en un PDF solo en español',
      situationB: 'Me gustaría que pudieran reservar solos',
      objections: ['No menciona si ya tiene presupuesto asignado', 'No ha hablado de coste', 'Falta saber quién decide', 'Le parece caro el mantenimiento'],
    },
    CALL,
  )
  assert.match(g.situationA, /no damos abasto/)
  assert.equal(g.situationB, 'Me gustaría que pudieran reservar solos')
  assert.deepEqual(g.objections, ['Le parece caro el mantenimiento'])
})
