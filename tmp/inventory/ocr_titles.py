# -*- coding: utf-8 -*-
"""OCR title band of every scheme2 page with Windows.Media.Ocr (zh-Hans).
Writes tmp/inventory/titles.tsv: page<TAB>title-lines
"""
import subprocess, sys, io, os
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
root = r'C:\code\test\school_exploration'
inv = os.path.join(root, 'tmp', 'inventory')

PS = r'''
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $m = $asTaskGeneric.MakeGenericMethod($type); $t = $m.Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.StorageFile,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$dir = '__DIR__'
$outPath = '__OUT__'
$all = @()
$files = Get-ChildItem $dir -Filter 'pg*.png' | Sort-Object Name
foreach ($f in $files) {
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($f.FullName)) ([Windows.Storage.StorageFile])
  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  $lines = @()
  foreach ($l in $result.Lines) {
    $y = $l.Words[0].BoundingRect.Y
    if ($y -lt 320) { $lines += ("[T]" + $l.Text) }
    elseif ($y -gt ($bitmap.PixelHeight - 230)) { $lines += ("[F]" + $l.Text) }
  }
  $all += ("{0}`t{1}" -f $f.Name, ($lines -join ' | '))
  $stream.Dispose()
}
[System.IO.File]::WriteAllLines($outPath, $all, (New-Object System.Text.UTF8Encoding $false))
Write-Output ("DONE " + $all.Count)
'''
ps = PS.replace('__DIR__', inv).replace('__OUT__', os.path.join(inv, 'titles.tsv'))
psfile = os.path.join(inv, 'ocr_titles.ps1')
with open(psfile, 'w', encoding='utf-8-sig') as fh:
    fh.write(ps)
r = subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psfile],
                   capture_output=True)
print(r.stdout.decode('utf-8', 'replace')[:400])
print(r.stderr.decode('utf-8', 'replace')[:800])
