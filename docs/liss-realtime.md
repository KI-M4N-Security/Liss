# Liss en directo de verdad — diseño

**Objetivo:** que Liss vaya con la conversación, no detrás. Cuando el cliente termina una frase, Fran debe ver su texto
en ~1 s y la siguiente pregunta o la respuesta empezando a escribirse en 2–3 s. Hoy son 20–50 s.

Todas las cifras de este documento están medidas en la máquina de Fran (14–15 dic 2026): i7‑9700K (8 núcleos),
GTX 1660 SUPER 6 GB, 16 GB RAM, Ollama 0.40, Nemotron 3 Nano 4B Q4 cargado entero en VRAM.

## 1. Dónde se va el tiempo hoy

| Tramo | Hoy | Por qué |
| --- | --- | --- |
| Voz del cliente → texto | 6–9 s | Trozos fijos de 6 s + Whisper en la nube (OpenRouter, ~0,8 s solo de ida y vuelta) |
| Espera al coach | 0–20 s | El coach se lanza cada 20 s, no cuando el cliente acaba de hablar |
| Coach leyendo el prompt | **12,3 s** | 2.721 tokens a 221 tokens/s (Nemotron lee muy despacio) |
| Coach escribiendo | **9,4–12 s** | Un JSON de 600–770 tokens a 64 tokens/s (fases, checks, 3D, 3 preguntas, espejo, solución, alerta, jugada…) |
| **Total** | **~20–50 s** | |

Dos hallazgos que deciden el diseño:

1. **Lo que tarda no es el modelo pensando, es el tamaño.** Un prompt pequeño con una respuesta pequeña en Nemotron:
   siguiente pregunta (310 tokens de entrada, 25 de salida) = **2,3 s**; respuesta al cliente en streaming = primera
   palabra en **1,4 s** (0,09 s si el prefijo ya está en caché), completa en 0,3–1,8 s.
2. **Nemotron casi no reaprovecha la caché cuando la conversación crece.** Es híbrido (Mamba + Transformer): al añadir
   una línea al final vuelve a leer ~1.000 tokens (**4,6 s**); solo un prompt idéntico sale gratis (0,06 s). Un modelo
   Transformer puro conserva toda la caché hasta la línea nueva y solo lee lo nuevo (decenas de ms).

Transcripción local (Whisper *small*, ya descargado, CPU int8): 8,5 s de audio en español → **2,1 s**, texto perfecto
("guiris", "10 o 15 reservas"). Es decir, ~0,25 s por segundo de voz, en la CPU, sin tocar la GPU del modelo.

## 2. La arquitectura: tres velocidades

Cada cosa que ve Fran va a la velocidad que necesita, y nada espera a lo más lento.

```text
 voz cliente ──VAD──► Whisper local (CPU) ──► frase final ─┐
 voz Fran ──Web Speech (ya en tiempo real) ───────────────┤
                                                          ▼
                     ┌──────────── INSTANTÁNEO (0 ms, navegador, sin IA) ───────────┐
                     │ fase y checklist · síes (detectGates) · señales 3D · % habla │
                     │ pregunta repetida · ¿ha preguntado algo el cliente?          │
                     │ siguiente paso del método con las palabras de Fran           │
                     └──────────────────────────────────────────────────────────────┘
                                │ dispara por evento (fin de frase), la última gana
                     ┌──────────── RÁPIDO (0,3–2 s, IA en micro-tareas, streaming) ─┐
                     │ · respuesta a su pregunta (se escribe en pantalla)           │
                     │ · la siguiente pregunta precisa (≤ 30 tokens)                │
                     └──────────────────────────────────────────────────────────────┘
                     ┌──────────── PROFUNDO (5–15 s, en segundo plano) ─────────────┐
                     │ 3D con citas · solución que encaja · alerta de método        │
                     │ cada ~45 s o al cambiar de fase; nunca bloquea lo anterior   │
                     └──────────────────────────────────────────────────────────────┘
                     Después de la llamada: recap 3D (ya va en ~10 s, se queda igual)
```

### 2.1 Instantáneo — el método vive en el código, no en el modelo
Ya tenemos casi todo escrito y probado (`salesMethod.ts`): `detectGates`, `GATE_MOVES`, señales 3D, filtro de
repetidas. Hoy solo se usan *después* de que el modelo conteste. El cambio es ejecutarlo en el navegador con cada
frase: el raíl de fases, los síes, el % de habla y "la jugada" se actualizan en el mismo instante en que aparece el
texto. El modelo pasa de decidir el método a solo **redactar** con las palabras del cliente.

### 2.2 Rápido — micro-tareas por evento
- **Disparo:** fin de frase del cliente (VAD), no un reloj. Cada petición nueva cancela la anterior (`AbortController`):
  nunca se acumula retraso.
- **Prompt con prefijo fijo:** primero lo que no cambia en toda la llamada (método, ficha, catálogo, instrucciones),
  después las últimas 6–8 frases. Con un modelo Transformer puro, el prefijo se queda en caché y cada llamada solo
  lee lo nuevo.
- **Salidas mínimas:** `{"q","why"}` para la pregunta, texto plano en streaming para la respuesta. Nada de JSON de 700
  tokens en directo.
- **Precalentar:** al empezar la llamada se manda el prefijo una vez (`num_predict: 0`), así la primera sugerencia no
  paga la lectura entera.

### 2.3 Profundo — el análisis rico, sin prisa
El coach actual, recortado (sin preguntas ni jugada, que ya son rápidas), se lanza en segundo plano cada ~45 s o
cuando cambia la fase. Rellena las 3D con citas, la solución y la alerta. Si tarda 10 s no se nota: nada lo espera.

### 2.4 Audio — escuchar por frases, no por trozos de 6 s
- Cortar cuando el cliente **calla ~0,5 s** (VAD) en vez de cada 6 s.
- **Whisper local** (servicio pequeño en Python con `faster-whisper`, ya instalado, modelo *small* ya en caché) en la
  CPU: gratis, privado y deja la GPU libre para el modelo. Una frase típica de 3–4 s → ~1 s. Whisper en la nube se
  queda como respaldo.
- Opcional después: Whisper en GPU (~0,3 s, necesita instalar cuBLAS/cuDNN, ~1 GB) y subtítulos parciales
  mientras el cliente aún habla.

### 2.5 Listo para llamar — lo de Perfor-MAX, aplicado a Liss
Misma filosofía que Perfor-MAX (*medir, explicar, y luego actuar*): antes de empezar, un chequeo de 3 s que mide RAM
libre, modelo cargado y caliente, Whisper listo, micrófono y audio de la pestaña. Si WSL/Docker se está comiendo
4 GB, lo dice antes de la llamada y no a mitad. Durante la llamada, un indicador discreto de frescura ("al día · 1,2 s")
para que Fran sepa que lo que ve es de ahora.

## 3. El modelo para el directo

| Opción | A favor | En contra |
| --- | --- | --- |
| **Nemotron 3 Nano 4B** (actual) | Ya instalado, buen recap | Lee a 221 tok/s, casi sin caché incremental, español flojo en frases cortas ("Te lo tienes en dos semanas") |
| **Qwen3‑4B‑Instruct‑2507** (recomendado probar) | Transformer puro (caché completa), sin modo "pensar", muy buen español, ~2,5 GB | Hay que descargarlo |
| Llama 3.2 3B | Pequeño y rápido | Su descarga en W: está incompleta; español peor que Qwen |
| Nube rápida (OpenRouter → Groq/Cerebras) | 0,3–0,8 s, 500+ tok/s | Requiere clave y pago; la conversación sale del equipo |

Propuesta: **un solo modelo en la GPU durante la llamada** (dos no caben bien en 6 GB), Qwen3‑4B si gana en la prueba;
Nemotron queda para el recap y la preparación si sale mejor allí. La nube, como interruptor "turbo" opcional, nunca
por defecto.

## 4. Lo que va a sentir Fran

| Momento | Hoy | Con este diseño |
| --- | --- | --- |
| El cliente acaba la frase → la ve escrita | 6–9 s | ~1 s |
| Raíl de fases, síes, 3D por señales, jugada | 20–50 s | instantáneo con el texto |
| El cliente pregunta → respuesta empieza a aparecer | 20–50 s | 1–2 s (Nemotron) / <1 s (Transformer) |
| Siguiente pregunta precisa | 20–50 s | ~2 s (Nemotron) / ~1 s (Transformer) |
| 3D con citas, solución | 20–50 s | 5–15 s en segundo plano |

## 5. Plan por entregas (cada una se puede probar sola)

1. **Instantáneo + eventos** (sin cambiar modelo ni audio): método en el navegador, coach por fin de frase con
   cancelación, coach profundo recortado. *Ya elimina la mayor parte del retraso.*
2. **Micro-tareas rápidas** con prefijo fijo, streaming y precalentado.
3. **Audio por frases + Whisper local** (servicio `stt-local` en Python, respaldo en la nube).
4. **Chequeo "listo para llamar"** + indicador de frescura.
5. **Prueba de modelo**: Nemotron vs Qwen3‑4B‑Instruct con las mismas llamadas de prueba (latencia y calidad), y se
   queda el que gane.

Cómo se mide cada entrega: el mismo guion de Ca Pepa Teresa escrito y en voz (TTS en español), cronometrando
*fin de frase → texto*, *→ jugada*, *→ primera palabra de la respuesta*, *→ 3D*.

## 6. Resultado (15 dic 2026) — construido y medido

Las cinco entregas están hechas. Modelo en directo: **Qwen3‑4B‑Instruct‑2507 Q4_K_M** (Ollama, W:).

Medido en la app (`/dashboard/call`, modo manual, Ca Pepa Teresa, Cualificación), tras el precalentado:

| Momento | Antes | Ahora |
| --- | --- | --- |
| Frase de Fran → panel al día | 20–50 s | ~0,15 s (solo capa instantánea) |
| Frase del cliente → siguiente pregunta en pantalla | 20–50 s | **1,0–1,3 s** |
| Pregunta/objeción del cliente → primera palabra de la réplica | 20–50 s | **~0,4 s** (completa en 0,9–1,4 s) |
| 3D con citas + solución | 20–50 s | ~10 s en segundo plano, solo en pausas |
| Precalentado (al elegir cliente, antes de la llamada) | — | ~14 s en frío, 0,5 s si ya está |

Piezas:
- `lib/liveMethod.ts` — capa instantánea: fase, checkpoints, jugada, alertas, 3D por señales, detección de
  pregunta/objeción, y **verificación de cifras** (`ungroundedFigures`): cualquier número de una réplica que no
  esté en el catálogo, la ficha o la conversación se marca en la tarjeta («Comprueba antes de decirlo…»).
- `lib/livePrompt.ts` — prompt con prefijo fijo (método + checklist + tareas + negocio/catálogo/cliente),
  conversación solo añadida al final y una etiqueta mínima (`TAREA P` / `TAREA R | «frase»` / `TAREA D`).
- `app/api/live` — `warm`, `next_q`, `reply` (streaming de texto), `deep`; GET = estado para «Listo para llamar».
- `hooks/useLiveCopilot.ts` — motor: prioridad réplica → pregunta → profundo, cancelación al llegar otra frase.
- `components/call/ReadyCheck.tsx`, `LiveReplyCard`, `LivePulseBadge` (en `LiveCoach.tsx`).
- Audio: `startUtteranceRecorder` (VAD en AudioWorklet, corte a ~0,6 s de silencio, máx 15 s) con orden
  garantizado (`inOrder`); si el navegador no tiene AudioWorklet, vuelve a ventanas de 6 s.
- STT: `/api/stt` prueba **Whisper local** (`npm run stt`, `STT_LOCAL_URL`) → Deepgram → Whisper en la nube.
  Whisper recibe los nombres del negocio/cliente/catálogo como pista para escribirlos bien.

Pendiente / límites conocidos:
- El Whisper local necesita ~1 GB de memoria comprometida libre. Con Docker, el NVIDIA Overlay (7,7 GB, fuga
  conocida) y varios servidores de desarrollo abiertos, Windows no tenía memoria y no arrancó; la app sigue con
  Deepgram sin cortes y «Listo para llamar» lo avisa.
- La captura por frases con micrófono/pestaña real no se ha probado aún con voz (solo el flujo escrito).
