@echo off
rem Starts RL Career Hub with Career Story in it. Use this instead of the Hub's own shortcut.
title RL Career Story
echo Loading RL Career Story...
rem One line: an update can replace this file while it runs.
(call "%~dp0launcher\run.cmd" %* || pause) & exit /b
