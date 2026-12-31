# 建立 Windows 任务计划：每天跑 6 次（每 4 小时）。移除：Unregister-ScheduledTask -TaskName HCMC-Price-Check
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute $node -Argument 'check.js' -WorkingDirectory $PSScriptRoot
$triggers = '01:17', '05:17', '09:17', '13:17', '17:17', '21:17' | ForEach-Object { New-ScheduledTaskTrigger -Daily -At $_ }
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'HCMC-Price-Check' -Action $action -Trigger $triggers -Settings $settings -Force
