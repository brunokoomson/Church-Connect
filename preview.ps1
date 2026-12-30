param([switch]$OpenApp)
$ErrorActionPreference = 'Stop'
$url = 'http://127.0.0.1:8000/index.html'
$server = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,8000)
try {
  $server.Start()
} catch {
  if (!$OpenApp) { throw }
  # Only reuse a listener serving this copy of the Church Connect welcome page.
  try {
    $page = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 8 -MaximumRedirection 0
    $expected = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'index.html'))
    if ($page.Content -cne $expected) { throw 'Unexpected page' }
    Start-Process -FilePath $url
  } catch {
    Add-Type -AssemblyName System.Windows.Forms
    [void][Windows.Forms.MessageBox]::Show('Church Connect could not open on port 8000. Close any other server on that port and try again.', 'Church Connect')
  }
  return
}
Write-Host 'Open http://127.0.0.1:8000/index.html'
try {
 if ($OpenApp) { Start-Process -FilePath $url }
 while ($true) {
  $connection = $server.AcceptTcpClient()
  try {
   $stream = $connection.GetStream()
   $stream.ReadTimeout = 2000
   $reader = [IO.StreamReader]::new($stream)
   $file = ($reader.ReadLine().Split(' ')[1] -split '\?')[0].TrimStart('/')
   while ($reader.ReadLine()) {}
   if (!$file) { $file = 'index.html' }
   if ($file -notin @('index.html','community.html','accounts.js','members.js','welcome.js','welcome.css','supabase-config.js','supabase.min.js','sunrise.svg','admin.html','admin.js','admin.css','content.js','feed.js','manifest.webmanifest','pwa.js','sw.js','offline.html','church-connect-180.png','church-connect-192.png','church-connect-512.png')) { continue }
   $mime = @{'.html'='text/html';'.css'='text/css';'.js'='application/javascript';'.svg'='image/svg+xml';'.webmanifest'='application/manifest+json';'.png'='image/png'}[[IO.Path]::GetExtension($file)]
   $bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $file))
   $head = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nContent-Type: $mime; charset=utf-8`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n")
   $stream.Write($head,0,$head.Length)
   $stream.Write($bytes,0,$bytes.Length)
  } catch { Write-Verbose $_ } finally { $connection.Close() }
 }
} finally { $server.Stop() }
