# Scope: app-agnostic browser client only

**This repository must never know what application is behind the connection.**

1. Treat every upstream application as opaque. Do not inspect, interpret, rewrite, or specialize for any upstream UI, media type, route, or business behavior.
2. Keep all app-specific pages, code, offline experiences, media, settings, endpoints, and assets in that application's own repository or deployment. Never add them here, even temporarily.
3. GitHub Pages for this repository publishes only the generic browser client and its application-independent transport surfaces. It is not hosting for any upstream app.
4. Test generic behavior with neutral fixtures and fake destinations only. Before committing or publishing, check the staged diff and the Pages output for app names, real destinations, samples, and app-specific behavior; remove any you find.
5. If an app feature appears to require a change here, stop and re-evaluate the boundary. Propose an app-owned solution first; do not publish app-specific code in this repo as a workaround.

