@echo off
cd /d "%~dp0"
echo Starting Solaris AI Sustainable Cafe 3D Simulation...
call npm.cmd run dev -- --open
