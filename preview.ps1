$server = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,8000)
$server.Start()
Write-Host 'Open http://127.0.0.1:8000/index.html'
try {
 while ($true) {
  $connection = $server.AcceptTcpClient()
  try {
   $stream = $connection.GetStream()
   $stream.ReadTimeout = 2000
   $reader = [IO.StreamReader]::new($stream)
   $file = ($reader.ReadLine().Split(' ')[1] -split '\?')[0].TrimStart('/')
   while ($reader.ReadLine()) {}
   if (!$file) { $file = 'index.html' }
   if ($file -notin @('index.html','community.html','accounts.js','members.js','welcome.js','welcome.css','supabase-config.js','supabase.min.js','sunrise.svg')) { continue }
   $mime = @{'.html'='text/html';'.css'='text/css';'.js'='application/javascript';'.svg'='image/svg+xml'}[[IO.Path]::GetExtension($file)]
   $bytes = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $file))
   $head = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nContent-Type: $mime; charset=utf-8`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n")
   $stream.Write($head,0,$head.Length)
   $stream.Write($bytes,0,$bytes.Length)
  } catch { Write-Verbose $_ } finally { $connection.Close() }
 }
} finally { $server.Stop() }
