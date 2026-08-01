# Remembering

Memoria personal por voz, local-first: grabas recuerdos hablando, y luego le preguntas a la app y te responde usando tus propios recuerdos (RAG local sobre SQLite).

## Arquitectura (fase 1)

```
Voz ──► STT nativo del SO (expo-speech-recognition, on-device)
              │ transcript
              ▼
        Embeddings ONNX on-device (onnxruntime-react-native + MiniLM)
              │ vector (Float32, normalizado)
              ▼
        SQLite (expo-sqlite)
          ├─ memories        (texto + metadata)
          ├─ embeddings      (BLOB, respaldo para fallback JS)
          ├─ vec_memories    (sqlite-vec: KNN nativo)
          └─ memories_fts    (FTS5: búsqueda léxica, unicode61 sin diacríticos)

Pregunta ──► STT ──► embedding ──► búsqueda híbrida (KNN + BM25, fusión RRF)
                                        │ top-K recuerdos
                                        ▼
                              LLM conectable (src/services/llm.ts)
                                ├─ LocalTemplateLLM (default, sin red)
                                └─ AnthropicLLM (opcional, con API key)
                                        │ respuesta
                                        ▼
                              Texto + voz (expo-speech TTS)
```

### Decisiones de diseño

- **STT**: se usa el reconocedor del sistema operativo (SpeechAnalyzer en iOS 26+, SpeechRecognizer en Android) en lugar de empaquetar Whisper. Cero peso extra en el binario, transcripción en vivo, privacidad on-device. Idioma en `src/config.ts` (`es-MX` por defecto).
- **Embeddings**: `all-MiniLM-L6-v2` cuantizado (~23 MB), descargado y cacheado en el primer uso; tokenizador WordPiece implementado en `src/services/tokenizer.ts`. Es un modelo con sesgo al inglés: la mitad léxica (FTS5) de la búsqueda híbrida compensa en español. Migrar a un modelo multilingüe es un cambio de `EMBEDDING_CONFIG`.
- **Búsqueda**: `sqlite-vec` (empaquetado en expo-sqlite SDK 54+, habilitado vía config plugin en `app.json`) para KNN, más FTS5 para lo léxico, fusionados con Reciprocal Rank Fusion. Si la extensión no está disponible (p. ej. Expo Go), hay fallback a escaneo de cosenos en JS sobre los BLOBs.
- **LLM**: interfaz `LLMService`. Por defecto, un formateador local sin red (privacidad total). Opcionalmente, la API de Anthropic (`claude-opus-5`, con fallback server-side ante rechazos de clasificadores habilitado). El objetivo de fase 2 es un backend on-device (Apple Foundation Models / Gemini Nano) vía módulo nativo.

> ⚠️ La app requiere **dev build** (`expo run:ios` / `expo run:android`), no Expo Go: expo-speech-recognition, onnxruntime y sqlite-vec son módulos nativos.

> ⚠️ Si tenías datos del esquema anterior (vectores JSON), reinstala la app: el esquema cambió y no hay migración.

### API key de Anthropic (opcional)

`LLM_CONFIG.anthropicApiKey` en `src/config.ts`. Solo para builds personales — para distribuir, la llamada debe pasar por un backend propio, nunca con la key embebida en el binario.

## Fase 2 (pendiente)

- LLM on-device vía módulo nativo (Apple Foundation Models en iOS 26+, Gemini Nano/ML Kit en Android).
- Enriquecimiento de metadata al guardar (entidades, fechas, resumen de una línea) usando el LLM.
- Modelo de embeddings multilingüe (requiere tokenizador SentencePiece o modelo WordPiece multilingüe).
- Guardar el audio original del recuerdo (`recordingOptions.persist` de expo-speech-recognition).
- Migración de datos del esquema v1.
