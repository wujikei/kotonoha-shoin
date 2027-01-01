param(
    [ValidatePattern('^[akstnhmrx]+$')][string]$Groups = 'nrmatkxsh',
    [string]$Python = './env/Scripts/python.exe'
)

$ErrorActionPreference = 'Stop'
$env:PYTHONUTF8 = '1'

function Record-Step([string]$Line) {
    if (Test-Path -LiteralPath 'shelf.stop') { exit 3 }
    $parts = $Line.Split(' ', [StringSplitOptions]::RemoveEmptyEntries)
    "$(Get-Date -Format s) $Line" | Add-Content -Encoding utf8 -LiteralPath $log
    & $Python -u @parts *>> $log
    if ($LASTEXITCODE -ne 0) { Get-Content $log -Tail 12; exit 1 }
}

$rounds = @(
    @('words',  'shelf', '20', '0.76', '--out encore-@ --threshold 0.57 --variant kata'),
    @('encore', 'uta',   '19', '0.77', '--out mirror-@ --threshold 0.88 --variant context'),
    @('mirror', 'aki',   '20', '0.83', '--out final-@ --threshold 1.55 --variant head'),
    @('final',  'mai',   '20', '0.74', '')
)
$dimensions = @{
    '0.6B' = @{ short = @(40,5,176); phrase = @(26,4,224); long = @(16,2,316) }
    '1.7B' = @{ short = @(8,4,202); phrase = @(6,3,272); long = @(5,2,364) }
}
foreach ($vol in $Groups.ToCharArray()) {
    $log = "shelf-$vol.log"
    $takes = @()
    foreach ($round in $rounds) {
        $inputSet, $outputSet, $lead, $temperature, $proof = $round
        $folder = "$outputSet$vol"
        $takes += $folder
        $model = if ($inputSet -eq 'final') { '1.7B' } else { '0.6B' }
        foreach ($size in 'short','phrase','long') {
            if ($vol -eq 'x' -and $size -eq 'long' -and $inputSet -eq 'words') { continue }
            $batch, $decode, $capacity = $dimensions[$model][$size]
            $data = "reference/$inputSet-$vol-$size.json"
            Record-Step "speak.py $data $folder --ref opener/$lead --speaker HachiMic/presets/基米-miao --size $model --offline --batch $batch --decode $decode --temp $temperature --capacity $capacity"
        }
        Record-Step "listen.py --dictionary reference/items.json --speaker --batch 20 $folder"
        Record-Step "proof.py $vol $takes --speaker $($proof.Replace('@', [string]$vol))"
    }
    "complete $vol $(Get-Date -Format s)" | Tee-Object -Append -FilePath $log
}
