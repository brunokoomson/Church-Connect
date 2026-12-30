Add-Type -AssemblyName System.Drawing
foreach($size in 180,192,512){
 $bmp=[Drawing.Bitmap]::new($size,$size)
 $g=[Drawing.Graphics]::FromImage($bmp)
 $g.SmoothingMode='AntiAlias'
 $g.ScaleTransform(($size/512.0),($size/512.0))
 $g.Clear([Drawing.ColorTranslator]::FromHtml('#152b46'))
 $gold=[Drawing.ColorTranslator]::FromHtml('#ffcf78')
 $pen=[Drawing.Pen]::new($gold,26)
 $g.DrawLine($pen,256,79,256,306)
 $g.DrawLine($pen,176,155,336,155)
 $page=[Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#fff9e9'),21)
 $page.StartCap='Round'
 $page.EndCap='Round'
 $pen.Width=14
 foreach($sign in -1,1){
   $g.DrawBezier($page,256,352,(256+53*$sign),295,(256+116*$sign),271,(256+177*$sign),270)
   $g.DrawBezier($pen,256,410,(256+56*$sign),358,(256+115*$sign),333,(256+165*$sign),330)
 }
 $bmp.Save((Join-Path $PSScriptRoot "church-connect-$size.png"),[Drawing.Imaging.ImageFormat]::Png)
 $g.Dispose();$bmp.Dispose();$pen.Dispose();$page.Dispose()
}
