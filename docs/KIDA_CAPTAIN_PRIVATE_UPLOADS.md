# Kida Captain application document-upload preview

Replaces inaccessible external "photo URL" input with native camera/gallery pickers in the existing internet-connected Android Captain app. Uses server-side application auth and PostgreSQL binary storage for the client review prototype. **Not suitable for large-scale production storage or long-term ID-document retention without a formal privacy policy and migration to encrypted private object storage.**

Required uploads: Captain portrait, driving-licence front and back, registration certificate, commercial permit, insurance. Optional when applicable: fitness and PUC certificates. JPG/PNG/WebP/PDF, 2.5 MB each (images compressed client-side). No public document URLs; only owner can upload, only authorised operations admins can retrieve for review; files are never served by public routes. Server checks file signatures, types and sizes.

Upload documents before submitting the application. Records are persisted individually so a transient connection failure does not require re-uploading successful files. Pending and approved applications cannot have their evidence overwritten directly; rejected/needs-changes applications can replace files and resubmit. The final submitted record still requires a human Kida Operations reviewer.

User has to verify each supplied ID and legal/commercial permit against authoritative documents and local rules; upload does not constitute verification. In a production rollout add malware scanning, retention schedule and deletion controls, encryption-at-rest/key management validation, image orientation and EXIF scrubbing, accessible review/download audit logs, object-storage quotas, rate limiting and explicit applicant consent.

Tests: TypeScript, backend migrations and Android debug builds. A real device upload and admin approval test are still mandatory to verify complete onboarding.
