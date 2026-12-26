# Menghentikan dan menghapus tugas worker dari Windows Task Scheduler.
Stop-ScheduledTask -TaskName "SAAS Worker" -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName "SAAS Worker" -Confirm:$false
Write-Host "Tugas 'SAAS Worker' dihapus."
