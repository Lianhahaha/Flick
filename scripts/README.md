# Scripts

## `check.ps1`

Local, network-free checks:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check.ps1
```

It checks required files, Python syntax, Python tests, JavaScript syntax, JSON
files, relative Markdown links, and the bootstrap script's PowerShell syntax.

## `bootstrap.ps1`

Fetches the local voice tools for the older 2D demos.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/bootstrap.ps1
```

Options:

| Flag | Effect |
|---|---|
| `-WithToonflow` | Also clone Toonflow (reference only) |
| `-WithRig` | Install Bun, for the rig demo |

What it downloads:

- Piper Windows binary 2023.11.14-2
- Rhubarb Lip Sync 1.14.0 Windows binary
- `en_US-lessac-medium` Piper voice model

## `mouth_motion.mjs`

Turns Rhubarb's mouth cues into a jaw track for a rig-c character. See [rig-c](../docs/rig-c.md).
