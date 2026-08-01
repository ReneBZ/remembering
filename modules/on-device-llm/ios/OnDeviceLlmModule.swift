import ExpoModulesCore
#if canImport(FoundationModels)
import FoundationModels
#endif

final class ModelUnavailableException: Exception {
    override var reason: String {
        "The on-device language model is not available on this device"
    }
}

public class OnDeviceLlmModule: Module {
    public func definition() -> ModuleDefinition {
        Name("OnDeviceLlm")

        AsyncFunction("isAvailable") { () async -> Bool in
            #if canImport(FoundationModels)
            if #available(iOS 26.0, *) {
                if case .available = SystemLanguageModel.default.availability {
                    return true
                }
            }
            #endif
            return false
        }

        AsyncFunction("generate") { (instructions: String, prompt: String) async throws -> String in
            #if canImport(FoundationModels)
            if #available(iOS 26.0, *) {
                guard case .available = SystemLanguageModel.default.availability else {
                    throw ModelUnavailableException()
                }
                let session = LanguageModelSession(instructions: instructions)
                let response = try await session.respond(to: prompt)
                return response.content
            }
            #endif
            throw ModelUnavailableException()
        }
    }
}
