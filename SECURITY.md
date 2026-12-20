# Security

Report a weakness through GitHub's private vulnerability reporting on this repository, not in a public issue.

What the server holds: a flight id, a SHA-256 hash of a random key joined to that id, two timestamps and answers picked from fixed lists. Names, booking references, contacts and fares are never sent to it. A device can remove its own report, and every report is deleted 30 days after its last change.
