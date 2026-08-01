# Remembering

Memoria personal por voz, local-first: grabas recuerdos hablando, y luego le preguntas a la app y te responde usando tus propios recuerdos (RAG local sobre SQLite).

## Arquitectura

```
Voz ──► STT nativo del SO (expo-speech-recognition, on-device, en vivo)
              │ transcript (+ audio original persistido)
              ▼
        Enriquecimiento LLM al guardar (resumen, entidades, temas)
              │
              ▼
        Embeddings ONNX on-device (onnxruntime-react-native, multilingüe)
              │ vector (Float32, normalizado)
              ▼
        SQLite (expo-sqlite)
          ├─ memories        (texto + metadata JSON: audioUri, summary, entities, topics)
          ├─ embeddings      (BLOB, respaldo para fallback JS)
          ├─ vec_memories    (sqlite-vec: KNN nativo)
          ├─ memories_fts    (FTS5: texto + resumen + entidades, unicode61 sin diacríticos)
          └─ meta            (modelo de embeddings activo → re-indexado automático)

Pregunta ──► STT ──► embedding ──► búsqueda híbrida (KNN + BM25, fusión RRF)
                                        │ top-K recuerdos
                                        ▼
                        LLM (cadena de backends, src/services/llm.ts)
                          1. On-device: Apple Foundation Models (iOS 26+) /
                             Gemini Nano vía ML Kit Prompt API (Android)
                          2. Anthropic API (opcional, con API key)
                          3. LocalTemplateLLM (formateador sin red)
                                        │ respuesta
                                        ▼
                        Texto + voz (expo-speech TTS)
```

### Componentes

- **STT** (`src/hooks/useSpeechCapture.ts`): reconocedor del sistema con transcripción en vivo; guarda además el audio original (`recordingOptions.persist`, iOS y Android 13+) que se puede reproducir desde la lista (expo-audio). Idioma en `src/config.ts` (`es-MX`).
- **Embeddings** (`src/services/embeddings.ts`): `paraphrase-multilingual-MiniLM-L12-v2` cuantizado (~118 MB, descarga única cacheada), con tokenizador **Unigram/SentencePiece implementado en TS** (`unigramTokenizer.ts`) — verificado token-exacto contra la librería `tokenizers` de HuggingFace en frases en español e inglés. Alternativa ligera en inglés (`all-MiniLM-L6-v2`, WordPiece, ~23 MB) disponible en `config.ts`.
- **Búsqueda** (`src/db/index.ts`): `sqlite-vec` (empaquetado en expo-sqlite SDK 54+, config plugin en `app.json`) + FTS5, fusionados con Reciprocal Rank Fusion. El documento FTS incluye el resumen y las entidades extraídas, no solo la transcripción. Fallback a escaneo de cosenos en JS si la extensión no está (Expo Go).
- **LLM on-device** (`modules/on-device-llm/`): módulo local de Expo con Swift (FoundationModels, iOS 26+) y Kotlin (ML Kit GenAI Prompt API `com.google.mlkit:genai-prompt`, Gemini Nano). `isAvailable()` decide en runtime; si no hay modelo del sistema se cae a Anthropic (si hay key) o al formateador local.
- **Enriquecimiento** (`storeMemory` en `src/services/memory.ts`): al guardar, el LLM extrae resumen/entidades/temas (best-effort, nunca bloquea el guardado) y se indexan en FTS.
- **Migración/re-indexado** (`ensureIndexUpToDate`): la tabla `meta` guarda el id del modelo de embeddings; si cambia (o vienes del esquema v1, cuyos vectores JSON se descartan), se re-embebe todo en segundo plano al arrancar.

### Requisitos y advertencias

- Requiere **dev build** (`expo run:ios` / `expo run:android`), no Expo Go: speech recognition, onnxruntime, sqlite-vec y el módulo LLM son nativos.
- El **Prompt API de ML Kit está en alpha** (`genai-prompt:1.0.0-beta2`) y solo corre en dispositivos recientes (Pixel 9/10, Galaxy S24+...); en el resto `checkStatus()` reporta no disponible y la app usa el siguiente backend. Si al compilar Android cambian nombres de clases del artefacto beta, ajustar `OnDeviceLlmModule.kt`.
- **API key de Anthropic** (`LLM_CONFIG` en `src/config.ts`): solo para builds personales. Para distribuir, proxy en backend propio; nunca la key embebida en el binario. Con key configurada se usa `claude-opus-5` con fallback server-side ante rechazos de clasificadores.
- El tokenizador Unigram usa NFKC como aproximación del charsmap precompilado de SentencePiece; para texto natural es equivalente (verificado en los casos de prueba).

## Verificación

- `npm run typecheck` — el proyecto compila estricto contra los tipos reales de todas las librerías.
- Tokenizador Unigram validado contra HuggingFace `tokenizers` (5/5 frases token-exactas, incluyendo acentos, ñ, ü, números).
- El código nativo (Swift/Kotlin) no se puede compilar fuera de un build de Expo; validar en el primer `expo run:*`.
