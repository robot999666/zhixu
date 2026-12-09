param(
    [ValidateSet('local', 'release')][string]$Profile = 'local',
    [Parameter(Mandatory)][string]$ApiBaseUrl,
    [string]$AndroidSdk = $env:ANDROID_HOME,
    [string]$CMakeVersion = '3.31.6',
    [ValidatePattern('^(arm64-v8a|armeabi-v7a|x86|x86_64)(,(arm64-v8a|armeabi-v7a|x86|x86_64))*$')]
    [string]$Architectures = 'arm64-v8a',
    [ValidatePattern('^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.apk$')]
    [string]$OutputFile,
    [string]$SigningDirectory = $env:ZHIXU_SIGNING_DIR
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$mobile = (Resolve-Path (Join-Path $repo 'apps/mobile')).Path
if (!$AndroidSdk -or !$env:JAVA_HOME) {
    throw 'Configure ANDROID_HOME and JAVA_HOME before building.'
}
if (!$SigningDirectory) {
    throw 'Set ZHIXU_SIGNING_DIR to a local private signing directory.'
}
$apkSigner = Join-Path $AndroidSdk 'build-tools\36.0.0\apksigner.bat'
$cmakeHome = Join-Path $AndroidSdk "cmake\$CMakeVersion"
$env:ANDROID_HOME = $AndroidSdk
$env:ANDROID_USER_HOME = $env:ANDROID_USER_HOME ?? (Join-Path $env:LOCALAPPDATA 'Android')
$env:GRADLE_USER_HOME = $env:GRADLE_USER_HOME ?? (Join-Path $env:LOCALAPPDATA 'Gradle')
$env:EXPO_NO_TELEMETRY = '1'
$env:MOBILE_PROFILE = $Profile
$env:EXPO_PUBLIC_API_BASE_URL = $ApiBaseUrl

if (!(Test-Path -LiteralPath $apkSigner)) {
    throw 'Install Android build-tools 36.0.0 before building.'
}
if (!(Test-Path -LiteralPath (Join-Path $cmakeHome 'bin\ninja.exe'))) {
    throw "Install Android SDK CMake $CMakeVersion before building. Use Ninja 1.12 or later for Windows long paths."
}
if ($Profile -eq 'release' -and ([uri]$ApiBaseUrl).Scheme -ne 'https') {
    throw 'Release APKs require an HTTPS API origin.'
}

New-Item -ItemType Directory -Force -Path $SigningDirectory | Out-Null
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
icacls.exe $SigningDirectory /inheritance:r /grant:r "*$($sid):(OI)(CI)F" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Failed to restrict signing directory permissions.' }
$keystore = Join-Path $SigningDirectory "zhixu-$Profile.p12"
$passwordFile = Join-Path $SigningDirectory "zhixu-$Profile.password"
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'

if (!(Test-Path -LiteralPath $passwordFile) -and (Test-Path -LiteralPath $keystore)) {
    throw 'The signing password is missing for an existing key.'
}
if (!(Test-Path -LiteralPath $passwordFile)) {
    $random = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32)
    [Convert]::ToHexString($random) | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $passwordFile
}
$password = (Get-Content -Raw -LiteralPath $passwordFile).Trim() | ConvertTo-SecureString
$env:ZHIXU_SIGNING_PASS = [System.Net.NetworkCredential]::new('', $password).Password

try {
    if (!(Test-Path -LiteralPath $keystore)) {
        & $keytool -genkeypair -storetype PKCS12 -keystore $keystore -storepass:env ZHIXU_SIGNING_PASS `
            -alias zhixu -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Zhixu'
        if ($LASTEXITCODE -ne 0) { throw 'Failed to generate Android signing key.' }
    }

    Push-Location $mobile
    try {
        corepack pnpm exec expo prebuild --platform android --clean --no-install
        if ($LASTEXITCODE -ne 0) { throw 'Expo prebuild failed.' }
        Push-Location android
        try {
            # AGP uses this CMake for the app and native libraries in SDK 56.
            "cmake.dir=$($cmakeHome.Replace('\', '/'))" | Set-Content -Encoding utf8NoBOM -LiteralPath local.properties
            .\gradlew.bat --no-daemon --max-workers=3 "-PreactNativeArchitectures=$Architectures" :app:assembleRelease
            if ($LASTEXITCODE -ne 0) { throw 'Gradle assembleRelease failed.' }
        } finally { Pop-Location }
    } finally { Pop-Location }

    $unsigned = Join-Path $mobile 'android\app\build\outputs\apk\release\app-release.apk'
    $artifacts = Join-Path $repo 'artifacts'
    New-Item -ItemType Directory -Force -Path $artifacts | Out-Null
    $name = if ($OutputFile) { $OutputFile } else { "zhixu-$Profile.apk" }
    $output = Join-Path $artifacts $name
    & $apkSigner sign --ks $keystore --ks-key-alias zhixu --ks-pass env:ZHIXU_SIGNING_PASS --out $output $unsigned
    if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
    & $apkSigner verify --print-certs $output
    if ($LASTEXITCODE -ne 0) { throw 'APK signature verification failed.' }
    Get-FileHash -Algorithm SHA256 -LiteralPath $output
} finally {
    Remove-Item Env:ZHIXU_SIGNING_PASS -ErrorAction SilentlyContinue
}
