param([switch]$Stop)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if($Stop){
  adb shell am force-stop kr.nyang.speed
  adb reverse --remove tcp:18792
  adb shell am start -n kr.nyang.speed/.MainActivity
  exit
}
if(-not (adb shell dumpsys package kr.nyang.speed | Select-String 'versionName=1\.0\.4$')){throw '1.0.4 설치 확인 필요'}
adb reverse tcp:18792 tcp:18792
adb shell am start -S -n kr.nyang.speed/.MainActivity
Start-Sleep -Seconds 4
for($i=0;$i -lt 5;$i++){
 $ui=adb exec-out uiautomator dump /dev/tty
 $raw=($ui -join '') -replace '(?s)^.*?<hierarchy','<hierarchy' -replace '</hierarchy>.*','</hierarchy>'
 if($raw -match '<hierarchy'){
  [xml]$doc=$raw
  $node=$doc.SelectSingleNode("//node[@package='kr.nyang.speed' and (starts-with(@text,'USB 촬영 비교') or starts-with(@content-desc,'USB 촬영 비교'))]")
  if($node -and $node.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){
   $x=[int](([int]$Matches[1]+[int]$Matches[3])/2)
   $y=[int](([int]$Matches[2]+[int]$Matches[4])/2)
   adb shell input tap $x $y
   Write-Output 'USB 비교 모드 선택'
   exit
  }
 }
 Start-Sleep -Seconds 2
}
throw 'USB 비교 버튼을 확인할 수 없습니다'
