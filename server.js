// Keep the entry point stable for launchd and resolve relative data paths from the project root.
process.chdir(import.meta.dirname)
await import('./src/server/index.js')
