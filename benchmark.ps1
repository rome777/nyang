param([switch]$Run)
if (!$Run) {throw 'Pass -Run to make 5 paid OpenAI calls using generated test questions.'}
Set-Location $PSScriptRoot
Add-Type -AssemblyName System.Drawing
$cases=@(
'다음 중 소수가 아닌 수는?|17|19|21|23|3',
'HTTP 요청 성공을 나타내는 코드는?|200|404|401|500|1',
'초당 10번 검사한다면 한 번의 간격은?|1ms|10ms|50ms|100ms|4',
'분당 120회 처리하면 한 번에 몇 초가 걸리나?|1초|0.5초|2초|0.1초|2',
'다음 중 1바이트와 같은 크기는?|16비트|4비트|8비트|32비트|3')
$n=0
foreach ($item in $cases) {
 $n++
 $parts=$item.Split('|')
 $img=[Drawing.Bitmap]::new(1200,800)
 $g=[Drawing.Graphics]::FromImage($img)
 $g.Clear([Drawing.Color]::White)
 $font=[Drawing.Font]::new('Malgun Gothic',28)
 $y=34
 foreach($line in @(("문제 "+$n+" / 20                           58초"),$parts[0],("① "+$parts[1]),("② "+$parts[2]),("③ "+$parts[3]),("④ "+$parts[4]))) {
  $g.DrawString($line,$font,[Drawing.Brushes]::Black,64,$y)
  $y+=115
 }
 $memory=[IO.MemoryStream]::new()
 $img.Save($memory,[Drawing.Imaging.ImageFormat]::Jpeg)
 $body=@{image=[Convert]::ToBase64String($memory.ToArray())}|ConvertTo-Json -Compress
 $sw=[Diagnostics.Stopwatch]::StartNew()
 $result=Invoke-RestMethod 'http://127.0.0.1:8791/solve' -Headers @{'X-Nyang-App'='expo'} -Method Post -ContentType application/json -Body $body -ErrorAction Stop
 $sw.Stop()
 Write-Output "$n number=$($result.number) choice=$($result.choice) expected=$($parts[5]) $($sw.ElapsedMilliseconds)ms"
 $g.Dispose()
 $img.Dispose()
 $memory.Dispose()
 $font.Dispose()
}
