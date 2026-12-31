param(
    [switch] $DebugBuild,
    [switch] $ReusePacks,
    [switch] $NativeOnly
)
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA KotonohaShoin
$tools = Join-Path $root toolchain
if (-not $env:JAVA_HOME -or (Test-Path "$tools\jdk\bin\javac.exe")) {
    $env:JAVA_HOME = "$tools\jdk"
}
if (-not $env:ANDROID_HOME -or (Test-Path "$tools\sdk\platforms\android-34\android.jar")) {
    $env:ANDROID_HOME = "$tools\sdk"
}
$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\build-tools\34.0.0;" + $env:PATH
$flavor = if ($DebugBuild) { 'test' } else { 'release' }
$sign = Join-Path $root signing
New-Item -Force -ItemType Directory -Path $sign | Out-Null
$key = Join-Path $sign "$flavor.p12"
$secret = Join-Path $sign "$flavor.dpapi"
$opts = @()
if ($DebugBuild) { $opts += '--debug' }
if ($NativeOnly) { $opts += '--native-only' }
if ($ReusePacks) { $opts += '--reuse-packs' }

Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    if (!$NativeOnly) {
        if (Test-Path -LiteralPath $secret) {
            $saved = Get-Content -Raw -LiteralPath $secret
            $secure = ConvertTo-SecureString -String $saved.Trim()
            $env:KOTO_SIGN = [Net.NetworkCredential]::new('', $secure).Password
        } elseif (Test-Path -LiteralPath $key) {
            throw 'Signing credentials are missing. Restore the matching DPAPI secret before building.'
        } else {
            $secretBytes = [byte[]]::new(36)
            $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
            try { $rng.GetBytes($secretBytes) } finally { $rng.Dispose() }
            $env:KOTO_SIGN = [Convert]::ToBase64String($secretBytes)
            $secure = ConvertTo-SecureString -String $env:KOTO_SIGN -AsPlainText -Force
            ConvertFrom-SecureString -SecureString $secure | Set-Content -LiteralPath $secret -Encoding ASCII
        }
        if (!(Test-Path -LiteralPath $key)) {
            & keytool.exe '-J-Duser.language=en' -genkeypair -alias shoin -dname 'CN=Kotonoha Shoin' -keystore $key -storetype PKCS12 -keyalg RSA -keysize 3072 -validity 20000 -storepass:env KOTO_SIGN -keypass:env KOTO_SIGN
            if ($LASTEXITCODE) { throw 'Could not create signing key.' }
        }
        $env:KOTO_KEY = $key
    }
    python -X utf8 -u android/build.py @opts
    if ($LASTEXITCODE) { throw 'Android build failed.' }
} finally {
    Remove-Item Env:KOTO_SIGN, Env:KOTO_KEY -ErrorAction SilentlyContinue
    Pop-Location
}
