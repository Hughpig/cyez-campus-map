
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $m = $asTaskGeneric.MakeGenericMethod($type); $t = $m.Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.StorageFile,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$dir = 'C:\code\test\school_exploration\tmp\scheme2_svg\_ocr600'
$outdir = 'C:\code\test\school_exploration\tmp\scheme2_svg\_ocr600\out'
$files = Get-ChildItem $dir -Filter 'pg*.png' | Sort-Object Name
foreach ($f in $files) {
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($f.FullName)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $words = New-Object System.Collections.ArrayList
  $lines = New-Object System.Collections.ArrayList
  foreach ($l in $result.Lines) {
    $r0 = $l.Words[0].BoundingRect
    [void]$lines.Add(("{0},{1}`t{2}" -f [int]$r0.X, [int]$r0.Y, $l.Text))
    foreach ($w in $l.Words) {
      $r = $w.BoundingRect
      [void]$words.Add(("{0}`t{1}`t{2}`t{3}`t{4}" -f [int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height, $w.Text))
    }
  }
  $base = [System.IO.Path]::GetFileNameWithoutExtension($f.Name)
  [System.IO.File]::WriteAllLines((Join-Path $outdir ($base + '.tsv')), $words, (New-Object System.Text.UTF8Encoding $false))
  [System.IO.File]::WriteAllLines((Join-Path $outdir ($base + '.txt')), $lines, (New-Object System.Text.UTF8Encoding $false))
  $stream.Dispose()
  Write-Output $base
}
