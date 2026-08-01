package com.remembering.ondevicellm

import com.google.mlkit.genai.prompt.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ModelUnavailableException :
    CodedException("The on-device language model is not available on this device")

class OnDeviceLlmModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("OnDeviceLlm")

        AsyncFunction("isAvailable") Coroutine { ->
            try {
                Generation.getClient().checkStatus() == FeatureStatus.AVAILABLE
            } catch (e: Throwable) {
                false
            }
        }

        AsyncFunction("generate") Coroutine { instructions: String, prompt: String ->
            val model = Generation.getClient()
            val status = try {
                model.checkStatus()
            } catch (e: Throwable) {
                throw ModelUnavailableException()
            }
            if (status != FeatureStatus.AVAILABLE) {
                throw ModelUnavailableException()
            }
            // The Prompt API takes a single prompt string; fold the system
            // instructions into it.
            val response = model.generateContent(
                generateContentRequest(
                    TextPart("$instructions\n\n$prompt"),
                ) {
                    temperature = 0.2f
                    candidateCount = 1
                },
            )
            response.candidates.firstOrNull()?.text
                ?: throw CodedException("Empty response from on-device model")
        }
    }
}
