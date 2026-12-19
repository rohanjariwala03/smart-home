Pod::Spec.new do |s|
  s.name           = 'Store'
  s.version        = '1.0.0'
  s.summary        = 'Kestrel Pro subscriptions with StoreKit 2.'
  s.author         = ''
  s.homepage       = 'https://github.com/expo/expo'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
