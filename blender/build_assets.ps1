$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
if (-not (Test-Path $blender)) {
    Write-Error "Blender 5.3 not found at $blender"
    exit 1
}
& $blender --background --python "$PSScriptRoot\generate_cafe_assets.py"
