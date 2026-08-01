Pod::Spec.new do |s|
  s.name           = 'OnDeviceLlm'
  s.version        = '1.0.0'
  s.summary        = 'On-device LLM via Apple Foundation Models'
  s.description    = 'Expo local module exposing the iOS 26+ Foundation Models system LLM.'
  s.author         = 'remembering'
  s.homepage       = 'https://github.com/ReneBZ/remembering'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.license        = { :type => 'MIT' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = '**/*.{h,m,swift}'
end
